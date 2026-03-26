/**
 * Server startup hook: bots autonomously choose which table to join based
 * on their personality traits and past game performance. Clears stale seats
 * from prior runs, then lets each bot pick its preferred table.
 */
import type { Handle } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';
import { tables, players, rooms, botProfiles, botStats } from '../drizzle/schema.js';
import { eq } from 'drizzle-orm';
import { casino } from '$lib/server/casino/casino.js';

interface TableSlot {
  tableId: string;
  gameType: string;
  maxSeats: number;
  minPlayers: number;
  seated: number;
}

interface BotPrefs {
  id: string;
  traitDaring: number;
  traitPatience: number;
  traitBluffing: number;
  traitSociable: number;
  traitSuperstitious: number;
  winRates: Map<string, number>; // gameType → win rate (0-1)
}

/**
 * Score how much a bot wants to sit at a given table.
 * Both game types are normalized to a 0–5 range so personality decides,
 * not formula bias. Each trait is scored as an affinity (positive) or
 * aversion (negative) so bots genuinely diverge.
 */
function scoreTable(bot: BotPrefs, slot: TableSlot): number {
  let score = 0;

  switch (slot.gameType) {
    case 'poker':
      // Poker rewards: bluffing, patience, social (multiplayer)
      // Poker penalizes: superstitious (irrational), impatience
      score += bot.traitBluffing * 2;
      score += bot.traitPatience * 1.5;
      score += bot.traitSociable * 1;
      score -= bot.traitSuperstitious * 1;
      score -= (1 - bot.traitPatience) * 0.5;
      break;
    case 'slots':
      // Slots rewards: superstitious, impatient, daring (risk-loving)
      // Slots penalizes: sociable (alone), patient (bored by instant games)
      score += bot.traitSuperstitious * 2;
      score += (1 - bot.traitPatience) * 1.5;
      score += bot.traitDaring * 1;
      score -= bot.traitSociable * 1;
      score -= bot.traitPatience * 0.5;
      break;
    default:
      score = 0;
  }

  // Bonus for game types where this bot has won before
  const wr = bot.winRates.get(slot.gameType);
  if (wr !== undefined) {
    score += wr * 2;
  }

  // Random factor so assignments aren't identical every restart
  score += Math.random() * 1.5;

  return score;
}

await (async () => {
  const allBots = await db.select().from(players).where(eq(players.isBot, true));
  if (allBots.length === 0) return;

  const botIdSet = new Set(allBots.map((b) => b.id));

  // Load personality profiles and stats for preference scoring.
  const profiles = await db.select().from(botProfiles);
  const stats = await db.select().from(botStats);

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const statsMap = new Map<string, Map<string, number>>();
  for (const s of stats) {
    if (!statsMap.has(s.botId)) statsMap.set(s.botId, new Map());
    const wr = s.handsPlayed > 0 ? s.handsWon / s.handsPlayed : 0;
    statsMap.get(s.botId)!.set(s.gameType, wr);
  }

  const botPrefs: BotPrefs[] = allBots.map((b) => {
    const p = profileMap.get(b.id);
    return {
      id: b.id,
      traitDaring: p?.traitDaring ?? 0.5,
      traitPatience: p?.traitPatience ?? 0.5,
      traitBluffing: p?.traitBluffing ?? 0.5,
      traitSociable: p?.traitSociable ?? 0.5,
      traitSuperstitious: p?.traitSuperstitious ?? 0.5,
      winRates: statsMap.get(b.id) ?? new Map(),
    };
  });

  // Fetch all tables with their room.
  const allTables = await db
    .select({ table: tables, room: rooms })
    .from(tables)
    .innerJoin(rooms, eq(tables.roomId, rooms.id));

  // Clear stale state from prior runs: reset all tables to waiting, remove bot seats.
  for (const { table } of allTables) {
    const seats: string[] = JSON.parse(table.seatPlayerIds ?? '[]');
    const cleaned = seats.filter((id) => !botIdSet.has(id));
    await db
      .update(tables)
      .set({ seatPlayerIds: JSON.stringify(cleaned), status: 'waiting' })
      .where(eq(tables.id, table.id));
  }

  // Build available slots (skip game types with no scheduler, e.g. blackjack).
  const supportedTypes = new Set(['poker', 'slots']);
  const slots: TableSlot[] = allTables
    .filter(({ room }) => supportedTypes.has(room.gameType))
    .map(({ table, room }) => ({
      tableId: table.id,
      gameType: room.gameType,
      maxSeats: table.maxSeats,
      minPlayers: table.minPlayers,
      seated: 0,
    }));

  // Each bot picks its highest-scored table that still has room.
  const assigned = new Set<string>();
  // Shuffle bots so first-pick advantage rotates each restart.
  const shuffled = [...botPrefs].sort(() => Math.random() - 0.5);

  for (const bot of shuffled) {
    // Score all tables, pick the best one with available seats.
    const ranked = slots
      .filter((s) => s.seated < s.maxSeats)
      .map((s) => ({ slot: s, score: scoreTable(bot, s) }))
      .sort((a, b) => b.score - a.score);

    if (ranked.length === 0) break;

    const pick = ranked[0]!.slot;
    const result = await casino.joinTable(pick.tableId, bot.id);
    if (result.ok) {
      pick.seated++;
      assigned.add(bot.id);
    }
  }

  // Bots waiting at tables that can't start (not enough players) will
  // get impatient and leave to find a better table — like real life.
  const PATIENCE_MS = 15_000; // wait 15s before giving up
  setTimeout(async () => {
    for (const slot of slots) {
      if (slot.gameType !== 'poker' || slot.seated === 0 || slot.seated >= slot.minPlayers) continue;

      // This table can't start — bots here should leave and try elsewhere.
      const tableRow = await db.query.tables.findFirst({ where: eq(tables.id, slot.tableId) });
      if (!tableRow || tableRow.status === 'active') continue;

      const seatIds: string[] = JSON.parse(tableRow.seatPlayerIds ?? '[]');
      for (const botId of seatIds) {
        if (!botIdSet.has(botId)) continue;
        await casino.leaveTable(slot.tableId, botId);
        slot.seated--;

        // Pick a new table — prefer ones that have room and can actually start.
        const bot = botPrefs.find((b) => b.id === botId);
        if (!bot) continue;

        // Re-read current seat counts.
        const freshTables = await db
          .select({ table: tables, room: rooms })
          .from(tables)
          .innerJoin(rooms, eq(tables.roomId, rooms.id));

        const options = freshTables
          .filter(({ room }) => supportedTypes.has(room.gameType))
          .filter(({ table: t }) => {
            const seats: string[] = JSON.parse(t.seatPlayerIds ?? '[]');
            return seats.length < t.maxSeats && !seats.includes(botId);
          })
          .map(({ table: t, room }) => ({
            tableId: t.id,
            gameType: room.gameType,
            maxSeats: t.maxSeats,
            minPlayers: t.minPlayers,
            currentSeats: JSON.parse(t.seatPlayerIds ?? '[]').length as number,
          }))
          // Prefer tables that are close to starting (almost have minPlayers).
          .sort((a, b) => {
            const aGap = a.minPlayers - a.currentSeats;
            const bGap = b.minPlayers - b.currentSeats;
            // Tables needing just 1 more player are most attractive.
            if (aGap !== bGap) return aGap - bGap;
            return scoreTable(bot, { ...a, seated: a.currentSeats }) -
                   scoreTable(bot, { ...b, seated: b.currentSeats });
          });

        if (options.length > 0) {
          await casino.joinTable(options[0]!.tableId, botId).catch(console.error);
        }
      }
    }
  }, PATIENCE_MS);
})().catch(console.error);

export const handle: Handle = ({ event, resolve }) => resolve(event);
