/**
 * Server startup hook: seeds tables with bots so games are already
 * running when the first user visits. Clears stale bot seats from prior
 * runs, then round-robins bots across poker tables (minPlayers each) and
 * assigns one bot per slots machine. Blackjack is skipped (no scheduler).
 */
import type { Handle } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';
import { tables, players, rooms } from '../drizzle/schema.js';
import { eq } from 'drizzle-orm';
import { casino } from '$lib/server/casino/casino.js';

await (async () => {
  const bots = await db.select().from(players).where(eq(players.isBot, true));
  if (bots.length === 0) return;

  const botIds = bots.map((b) => b.id);
  const botIdSet = new Set(botIds);

  // Fetch all tables with their room to check gameType.
  const allTables = await db
    .select({ table: tables, room: rooms })
    .from(tables)
    .innerJoin(rooms, eq(tables.roomId, rooms.id));

  // Clear stale bot seats from all tables.
  for (const { table } of allTables) {
    const seats: string[] = JSON.parse(table.seatPlayerIds ?? '[]');
    const cleaned = seats.filter((id) => !botIdSet.has(id));
    if (cleaned.length !== seats.length) {
      await db
        .update(tables)
        .set({ seatPlayerIds: JSON.stringify(cleaned) })
        .where(eq(tables.id, table.id));
    }
  }

  const pokerTables = allTables.filter(({ room }) => room.gameType === 'poker');
  const slotsTables = allTables.filter(({ room }) => room.gameType === 'slots');

  // Track which bots are assigned globally — each bot sits at one table only.
  const assignedGlobal = new Set<string>();
  const availableBot = (): string | null => {
    for (const id of botIds) {
      if (!assignedGlobal.has(id)) return id;
    }
    return null;
  };

  // Spread bots across game types: fill one poker table, then slots, then more poker.
  const pending = [...pokerTables];
  const filledPoker = new Set<string>();

  // Phase 1: one poker table gets minPlayers bots.
  if (pending.length > 0) {
    const { table } = pending.shift()!;
    let seated = 0;
    while (seated < table.minPlayers) {
      const botId = availableBot();
      if (!botId) break;
      assignedGlobal.add(botId);
      const result = await casino.joinTable(table.id, botId);
      if (result.ok) seated++;
    }
    filledPoker.add(table.id);
  }

  // Phase 2: remaining bots go to slots machines (one per machine).
  for (const { table } of slotsTables) {
    const botId = availableBot();
    if (!botId) break;
    assignedGlobal.add(botId);
    await casino.joinTable(table.id, botId).catch(console.error);
  }

  // Phase 3: any leftover bots fill remaining poker tables.
  for (const { table } of pending) {
    if (filledPoker.has(table.id)) continue;
    let seated = 0;
    while (seated < table.minPlayers) {
      const botId = availableBot();
      if (!botId) break;
      assignedGlobal.add(botId);
      const result = await casino.joinTable(table.id, botId);
      if (result.ok) seated++;
    }
  }
})().catch(console.error);

export const handle: Handle = ({ event, resolve }) => resolve(event);
