// Records and retrieves bot game memories from the DB.
import { db } from '../db.js';
import { botMemories } from '../../../../drizzle/schema.js';
import { eq, desc } from 'drizzle-orm';

export interface MemoryEntry {
  summary: string;
  outcome: 'win' | 'loss' | 'neutral';
  gameType: string;
  chipsWon: number;
}

/** Store a new memory for a bot. Keeps only the latest 50. */
export async function recordMemory(botId: string, entry: MemoryEntry): Promise<void> {
  await db.insert(botMemories).values({
    botId,
    summary: entry.summary,
    outcome: entry.outcome,
    gameType: entry.gameType,
    chipsWon: entry.chipsWon,
  });

  // Prune oldest beyond 50
  const all = await db.query.botMemories.findMany({
    where: eq(botMemories.botId, botId),
    orderBy: [desc(botMemories.id)],
  });
  if (all.length > 50) {
    const toDelete = all.slice(50).map((m) => m.id);
    for (const id of toDelete) {
      await db.delete(botMemories).where(eq(botMemories.id, id));
    }
  }
}

/** Fetch latest N memory summaries for prompt context. */
export async function getRecentMemories(botId: string, limit = 5): Promise<string[]> {
  const rows = await db.query.botMemories.findMany({
    where: eq(botMemories.botId, botId),
    orderBy: [desc(botMemories.id)],
    limit,
  });
  return rows.map((r) => `[${r.outcome}] ${r.summary} (${r.chipsWon >= 0 ? '+' : ''}${r.chipsWon} chips)`);
}
