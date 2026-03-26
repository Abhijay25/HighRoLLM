/**
 * Bot trait evolution — called after every ~20 hands.
 * Uses LLM to evaluate recent performance and nudge traits.
 * Trait changes are clamped to ±0.05 per cycle to prevent wild swings.
 */
import { llm } from '../llm/manager.js';
import { db } from '../db.js';
import { botProfiles } from '../../../../drizzle/schema.js';
import { eq } from 'drizzle-orm';
import { invalidatePersonalityCache } from './personality.js';
import { getRecentMemories } from './memory.js';

const EVOLUTION_INTERVAL = 20; // hands between evolution cycles
const MAX_TRAIT_DELTA = 0.05;
const TRAIT_MIN = 0.05;
const TRAIT_MAX = 0.95;

interface TraitDeltas {
  daring?: number;
  patience?: number;
  bluffing?: number;
  sociable?: number;
  superstitious?: number;
}

/** Check if bot is due for evolution and run it if so. */
export async function maybeEvolve(botId: string, handsPlayedTotal: number): Promise<void> {
  if (handsPlayedTotal % EVOLUTION_INTERVAL !== 0) return;
  await runEvolution(botId);
}

async function runEvolution(botId: string): Promise<void> {
  const profile = await db.query.botProfiles.findFirst({ where: eq(botProfiles.id, botId) });
  if (!profile) return;

  const memories = await getRecentMemories(botId, 10);
  if (memories.length < 3) return; // not enough data yet

  const currentTraits = {
    daring: profile.traitDaring,
    patience: profile.traitPatience,
    bluffing: profile.traitBluffing,
    sociable: profile.traitSociable,
    superstitious: profile.traitSuperstitious,
  };

  const prompt = `You are a personality evolution engine for a casino bot named "${botId}".

Current traits (0.0-1.0): ${JSON.stringify(currentTraits)}
Recent game experiences:
${memories.map((m, i) => `${i + 1}. ${m}`).join('\n')}

Based on these experiences, suggest small trait adjustments (max ±0.05 each).
A bot on a losing streak might become more cautious (lower daring) or more desperate (higher bluffing).
A bot winning consistently might become more confident (higher daring) or more patient.

Respond ONLY with valid JSON — no markdown, no explanation:
{"daring":NUMBER,"patience":NUMBER,"bluffing":NUMBER,"sociable":NUMBER,"superstitious":NUMBER}
All values must be in range [${TRAIT_MIN}, ${TRAIT_MAX}].`;

  try {
    const raw = await llm.generate(
      [{ role: 'user', content: prompt }],
      { temperature: 0.4, maxTokens: 128 },
    );

    const cleaned = raw.replace(/```(?:json)?/g, '').trim();
    const proposed = JSON.parse(cleaned) as Record<string, number>;

    // Clamp each trait change to MAX_TRAIT_DELTA
    const updates: Partial<typeof botProfiles.$inferInsert> = {};
    const traitMap: Record<string, keyof typeof currentTraits> = {
      daring: 'daring', patience: 'patience', bluffing: 'bluffing',
      sociable: 'sociable', superstitious: 'superstitious',
    };
    const dbMap: Record<string, string> = {
      daring: 'traitDaring', patience: 'traitPatience', bluffing: 'traitBluffing',
      sociable: 'traitSociable', superstitious: 'traitSuperstitious',
    };

    let changed = false;
    for (const [key, dbKey] of Object.entries(dbMap)) {
      const current = currentTraits[traitMap[key]!];
      const proposed_val = typeof proposed[key] === 'number' ? proposed[key] : current;
      const delta = Math.max(-MAX_TRAIT_DELTA, Math.min(MAX_TRAIT_DELTA, proposed_val - current));
      const newVal = Math.max(TRAIT_MIN, Math.min(TRAIT_MAX, current + delta));

      if (Math.abs(newVal - current) > 0.001) {
        (updates as Record<string, number>)[dbKey] = newVal;
        changed = true;
      }
    }

    if (!changed) return;

    // Log the evolution
    const logEntry = { timestamp: new Date().toISOString(), before: currentTraits, deltas: updates };
    const existing = JSON.parse(profile.evolutionLog) as unknown[];
    const newLog = [...existing.slice(-9), logEntry]; // keep last 10

    await db.update(botProfiles)
      .set({ ...updates, evolutionLog: JSON.stringify(newLog) })
      .where(eq(botProfiles.id, botId));

    invalidatePersonalityCache(botId);
    console.log(`[Evolution] ${botId} traits updated:`, updates);
  } catch (err) {
    console.error(`[Evolution] Failed for ${botId}:`, err);
  }
}

/** Update bot mood based on recent win/loss ratio. */
export async function updateMoodFromResults(
  botId: string,
  recentResults: Array<'win' | 'loss' | 'push'>,
): Promise<void> {
  const wins = recentResults.filter((r) => r === 'win').length;
  const losses = recentResults.filter((r) => r === 'loss').length;
  const total = recentResults.length;
  if (total === 0) return;

  const winRate = wins / total;
  let mood: string;

  if (winRate >= 0.7) mood = 'excited';
  else if (winRate >= 0.5) mood = 'happy';
  else if (winRate >= 0.4) mood = 'focused';
  else if (winRate >= 0.3) mood = 'neutral';
  else if (losses >= 3 && total >= 3) mood = 'frustrated';
  else mood = 'nervous';

  await db.update(botProfiles).set({ mood }).where(eq(botProfiles.id, botId));
  invalidatePersonalityCache(botId);
}
