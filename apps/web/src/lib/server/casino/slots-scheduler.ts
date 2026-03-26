/**
 * Slots scheduler — simpler than poker because each spin is independent.
 * Bots spin on a random interval; humans spin on demand via tRPC.
 */
import { SlotsEngine } from '@highrollm/engine';
import type { SlotsState, SlotsAction } from '@highrollm/engine';
import { sseEmitter } from './sse-emitter.js';
import { db } from '../db.js';
import { tables, players } from '../../../../drizzle/schema.js';
import { eq } from 'drizzle-orm';

const BOT_SPIN_INTERVAL_MIN = 3000;
const BOT_SPIN_INTERVAL_MAX = 8000;

interface SlotSession {
  tableId: string;
  running: boolean;
  botIntervals: Map<string, ReturnType<typeof setTimeout>>;
  // Each bot/player has their own engine instance (slots are single-player)
  engines: Map<string, { engine: SlotsEngine; state: SlotsState }>;
}

class SlotsScheduler {
  private sessions = new Map<string, SlotSession>();

  async startTable(tableId: string): Promise<void> {
    if (this.sessions.has(tableId)) return;

    const tableRow = await db.query.tables.findFirst({ where: eq(tables.id, tableId) });
    if (!tableRow) return;

    const seatIds: string[] = JSON.parse(tableRow.seatPlayerIds ?? '[]');
    const playerRows = await db.query.players.findMany();
    const seated = playerRows.filter((p) => seatIds.includes(p.id));

    const session: SlotSession = {
      tableId,
      running: true,
      botIntervals: new Map(),
      engines: new Map(),
    };

    for (const p of seated) {
      const engine = new SlotsEngine();
      const state = engine.initialize([{ id: p.id, name: p.name, chips: p.chips || p.cash, isBot: p.isBot }], Date.now());
      session.engines.set(p.id, { engine, state });

      if (p.isBot) {
        this.scheduleBotSpin(session, p.id);
      }
    }

    this.sessions.set(tableId, session);
    await db.update(tables).set({ status: 'active' }).where(eq(tables.id, tableId));
    sseEmitter.emit(tableId, { type: 'game-start', tableId, game: 'slots' });
  }

  async stopTable(tableId: string): Promise<void> {
    const session = this.sessions.get(tableId);
    if (!session) return;
    session.running = false;
    for (const timer of session.botIntervals.values()) clearTimeout(timer);
    this.sessions.delete(tableId);
    await db.update(tables).set({ status: 'waiting' }).where(eq(tables.id, tableId));
  }

  /** Called when a human player spins. */
  async humanSpin(tableId: string, playerId: string, bet: number): Promise<{ ok: boolean; error?: string }> {
    const session = this.sessions.get(tableId);
    if (!session) return { ok: false, error: 'No active slots session' };

    const entry = session.engines.get(playerId);
    if (!entry) return { ok: false, error: 'Not seated at this table' };

    await this.doSpin(session, playerId, entry, bet);
    return { ok: true };
  }

  /** Remove a single player from an active slots session. */
  removePlayer(tableId: string, playerId: string): void {
    const session = this.sessions.get(tableId);
    if (!session) return;
    const timer = session.botIntervals.get(playerId);
    if (timer) { clearTimeout(timer); session.botIntervals.delete(playerId); }
    session.engines.delete(playerId);
  }

  getSession(tableId: string): SlotSession | undefined {
    return this.sessions.get(tableId);
  }

  isActive(tableId: string): boolean {
    return this.sessions.has(tableId);
  }

  private scheduleBotSpin(session: SlotSession, botId: string): void {
    if (!session.running) return;
    const delay = BOT_SPIN_INTERVAL_MIN + Math.random() * (BOT_SPIN_INTERVAL_MAX - BOT_SPIN_INTERVAL_MIN);
    const timer = setTimeout(async () => {
      if (!session.running) return;
      const entry = session.engines.get(botId);
      if (entry) {
        const bets = [25, 50, 100];
        const bet = bets[Math.floor(Math.random() * bets.length)]!;
        await this.doSpin(session, botId, entry, bet);
      }
      this.scheduleBotSpin(session, botId); // schedule next spin
    }, delay);
    session.botIntervals.set(botId, timer);
  }

  private async doSpin(
    session: SlotSession,
    playerId: string,
    entry: { engine: SlotsEngine; state: SlotsState },
    bet: number,
  ): Promise<void> {
    const player = entry.state.players[0];
    if (!player || player.chips < bet) return;

    entry.state = entry.engine.applyAction(entry.state, playerId, { type: 'spin', bet });

    const updatedPlayer = entry.state.players[0]!;
    const lastResult = updatedPlayer.lastResult ?? [];
    const payout = updatedPlayer.lastPayout;

    // Persist chip changes
    await db.update(players)
      .set({ chips: updatedPlayer.chips })
      .where(eq(players.id, playerId))
      .catch(console.error);

    sseEmitter.emit(session.tableId, {
      type: 'spin-result',
      playerId,
      reels: lastResult,
      payout,
      chips: updatedPlayer.chips,
      bet,
    });

    // Reset engine state for next spin
    entry.state = entry.engine.initialize(
      [{ id: playerId, name: playerId, chips: updatedPlayer.chips, isBot: true }],
      Date.now(),
    );
  }
}

export const slotsScheduler = new SlotsScheduler();
