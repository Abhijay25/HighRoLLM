// Loads and caches bot personality data from the DB.
// Used by BotBrain to build prompts.
import { db } from '../db.js';
import { botProfiles, players } from '../../../../drizzle/schema.js';
import { eq } from 'drizzle-orm';
import type { BotPersonality } from '../llm/prompt-builder.js';

// In-memory cache keyed by botId
const cache = new Map<string, BotPersonality>();

export async function loadPersonality(botId: string): Promise<BotPersonality | null> {
  if (cache.has(botId)) return cache.get(botId)!;

  const profile = await db.query.botProfiles.findFirst({ where: eq(botProfiles.id, botId) });
  const player = await db.query.players.findFirst({ where: eq(players.id, botId) });

  if (!profile || !player) return null;

  const personality: BotPersonality = {
    name: player.name,
    badge: profile.personalityBadge,
    backstory: profile.backstory,
    speechStyle: profile.speechStyle,
    catchphrases: JSON.parse(profile.catchphrases) as string[],
    traits: {
      daring: profile.traitDaring,
      patience: profile.traitPatience,
      bluffing: profile.traitBluffing,
      sociable: profile.traitSociable,
      superstitious: profile.traitSuperstitious,
    },
    mood: profile.mood,
    memories: [], // populated separately by memory.ts
  };

  cache.set(botId, personality);
  return personality;
}

export function invalidatePersonalityCache(botId: string): void {
  cache.delete(botId);
}

/** Update mood in DB and cache */
export async function updateMood(botId: string, mood: string): Promise<void> {
  await db.update(botProfiles).set({ mood }).where(eq(botProfiles.id, botId));
  const cached = cache.get(botId);
  if (cached) cached.mood = mood;
}
