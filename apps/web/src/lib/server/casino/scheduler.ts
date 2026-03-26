import { PokerEngine } from '@highrollm/engine';
import type { PokerState, PokerAction } from '@highrollm/engine';
import { botBrain } from '../bot/bot-brain.js';
import { botManager } from '../bot/bot-manager.js';
import { recordMemory } from '../bot/memory.js';
import { maybeEvolve, updateMoodFromResults } from '../bot/evolution.js';
import { sseEmitter } from './sse-emitter.js';
import { db } from '../db.js';
import { tables, gameLog, players, botStats } from '../../../../drizzle/schema.js';
import { eq } from 'drizzle-orm';

const BOT_THINK_MS = 1500; // delay between bot actions (configurable)
const USER_TIMEOUT_MS = 30_000; // 30s to act before auto-fold

const COUNTDOWN_MS = 5000; // 5s countdown before game starts

export interface TableSession {
  tableId: string;
  state: PokerState;
  engine: PokerEngine;
  playerIdToEngineId: Map<string, string>; // DB player id → engine player id
  userPlayerId: string | null;
  userActionResolver: ((action: PokerAction) => void) | null;
  running: boolean;
  betweenRounds: boolean;
  actedThisStreet: boolean; // true once at least one player has acted since the last street deal
  startedAt: number;        // Date.now() when the game loop began
  countdownEndsAt: number;  // Date.now() + COUNTDOWN_MS during countdown, 0 otherwise
}

class Scheduler {
  private sessions = new Map<string, TableSession>();

  /** Start a game loop for a table. Idempotent. */
  async startTable(tableId: string): Promise<void> {
    if (this.sessions.has(tableId)) return;

    const tableRow = await db.query.tables.findFirst({ where: eq(tables.id, tableId) });
    if (!tableRow) throw new Error(`Table ${tableId} not found`);

    const seatIds: string[] = JSON.parse(tableRow.seatPlayerIds ?? '[]');
    if (seatIds.length < 2) return; // not enough players

    const playerRows = await db.query.players.findMany();
    const seated = playerRows.filter((p) => seatIds.includes(p.id));

    const enginePlayers = seated.map((p, i) => ({
      id: p.id,
      name: p.name,
      chips: p.chips > 0 ? p.chips : p.cash,
      isBot: p.isBot,
    }));

    const engine = new PokerEngine();
    const seed = Date.now();
    const state = engine.initialize(enginePlayers, seed);

    const session: TableSession = {
      tableId,
      state,
      engine,
      playerIdToEngineId: new Map(enginePlayers.map((p) => [p.id, p.id])),
      userPlayerId: seated.find((p) => !p.isBot)?.id ?? null,
      userActionResolver: null,
      running: true,
      betweenRounds: true,
      actedThisStreet: true, // preflop has blinds posted, so treat as "acted"
      startedAt: 0,
      countdownEndsAt: 0,
    };

    this.sessions.set(tableId, session);

    // Update table status in DB
    await db.update(tables).set({ status: 'active' }).where(eq(tables.id, tableId));

    // Countdown before starting
    session.countdownEndsAt = Date.now() + COUNTDOWN_MS;
    this.emit(session, { type: 'game-countdown', tableId, startsAt: session.countdownEndsAt, countdownMs: COUNTDOWN_MS });
    await sleep(COUNTDOWN_MS);
    if (!session.running) return; // stopped during countdown

    session.countdownEndsAt = 0;
    session.startedAt = Date.now();
    this.emit(session, { type: 'game-start', tableId, phase: state.phase, startedAt: session.startedAt });
    this.logEvent(tableId, 'game-start', null, { seed, playerCount: seated.length });

    // Run the loop asynchronously
    this.runLoop(session).catch((err) => {
      console.error(`[Scheduler] Table ${tableId} loop error:`, err);
      this.stopTable(tableId);
    });
  }

  async stopTable(tableId: string): Promise<void> {
    const session = this.sessions.get(tableId);
    if (session) {
      session.running = false;
      session.userActionResolver?.({ type: 'fold' }); // unblock any waiting user action
      this.sessions.delete(tableId);
    }
    await db.update(tables).set({ status: 'waiting' }).where(eq(tables.id, tableId));
    this.emit({ tableId } as TableSession, { type: 'game-end', tableId });
  }

  getSession(tableId: string): TableSession | undefined {
    return this.sessions.get(tableId);
  }

  isBetweenRounds(tableId: string): boolean {
    const session = this.sessions.get(tableId);
    return !session || session.betweenRounds;
  }

  /** Called by tRPC when the human player submits an action. */
  submitUserAction(tableId: string, action: PokerAction): void {
    const session = this.sessions.get(tableId);
    if (!session?.userActionResolver) return;
    session.userActionResolver(action);
    session.userActionResolver = null;
  }

  // ── Private ────────────────────────────────────────────────────────────────

  private async runLoop(session: TableSession): Promise<void> {
    const { engine } = session;

    while (session.running) {
      // Check if round is over
      if (engine.isRoundComplete(session.state)) {
        await this.resolveRound(session);
        session.betweenRounds = true;
        if (!session.running) break;
        // Start next round after a brief pause
        await sleep(2000);
        await this.startNextRound(session);
        session.betweenRounds = false;
        continue;
      }

      // Check if betting round is complete (all non-folded players have acted equally)
      // Skip check if no one has acted yet this street (bets just got reset to 0)
      if (session.actedThisStreet && isBettingRoundComplete(session.state)) {
        session.state = engine.dealNextStreet(session.state);
        session.actedThisStreet = false; // reset — need at least one action before next street
        this.emit(session, {
          type: 'street',
          phase: session.state.phase,
          communityCards: session.state.communityCards,
        });
        this.logEvent(session.tableId, 'street', null, { phase: session.state.phase });
        await sleep(800);
        continue;
      }

      const currentPlayer = session.state.players[session.state.currentPlayerIndex];
      if (!currentPlayer) break;

      const validActions = engine.getValidActions(session.state, currentPlayer.id);
      if (validActions.length === 0) {
        // Skip this player (shouldn't happen, but guard)
        break;
      }

      // Emit "thinking" state for bots
      const isBot = currentPlayer.id !== session.userPlayerId;

      if (isBot) {
        this.emit(session, { type: 'thinking', playerId: currentPlayer.id });
        await sleep(BOT_THINK_MS);

        const personality = await botManager.getPersonality(currentPlayer.id);
        let action: PokerAction;
        let chat: string | undefined;

        if (personality) {
          const result = await botBrain.decidePoker(personality, session.state, validActions);
          action = result.action;
          chat = result.chat;
        } else {
          action = validActions[0]!;
        }

        session.state = engine.applyAction(session.state, currentPlayer.id, action);
        session.actedThisStreet = true;
        this.emit(session, {
          type: 'action',
          playerId: currentPlayer.id,
          playerName: currentPlayer.id,
          action,
          state: engine.getSpectatorView(session.state),
        });
        if (chat) {
          this.emit(session, { type: 'chat', playerId: currentPlayer.id, text: chat });
          this.logEvent(session.tableId, 'chat', currentPlayer.id, { text: chat });
        }
        this.logEvent(session.tableId, 'action', currentPlayer.id, { action });
      } else {
        // User's turn — emit prompt and wait
        this.emit(session, {
          type: 'your-turn',
          playerId: currentPlayer.id,
          validActions,
          state: engine.getPlayerView(session.state, currentPlayer.id),
        });

        const action = await this.waitForUserAction(session);
        session.state = engine.applyAction(session.state, currentPlayer.id, action);
        session.actedThisStreet = true;
        this.emit(session, {
          type: 'action',
          playerId: currentPlayer.id,
          playerName: 'You',
          action,
          state: engine.getSpectatorView(session.state),
        });
        this.logEvent(session.tableId, 'action', currentPlayer.id, { action });
      }
    }
  }

  private waitForUserAction(session: TableSession): Promise<PokerAction> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        session.userActionResolver = null;
        resolve({ type: 'fold' }); // auto-fold on timeout
      }, USER_TIMEOUT_MS);

      session.userActionResolver = (action: PokerAction) => {
        clearTimeout(timeout);
        resolve(action);
      };
    });
  }

  private async resolveRound(session: TableSession): Promise<void> {
    const result = session.engine.resolveRound(session.state);
    session.state = result.finalState;

    // Apply winnings to chip counts
    const chipDeltas = new Map<string, number>();
    for (const w of result.winners) {
      chipDeltas.set(w.playerId, (chipDeltas.get(w.playerId) ?? 0) + w.potAmount);
    }

    // Persist chip changes to DB
    for (const p of session.state.players) {
      const delta = chipDeltas.get(p.id) ?? 0;
      // Net: chips after round = p.chips (already deducted bets) + winnings
      const finalChips = p.chips + delta;
      await db.update(players).set({ chips: finalChips }).where(eq(players.id, p.id));
    }

    this.emit(session, {
      type: 'round-result',
      winners: result.winners,
      playerHands: result.playerHands.map((h) => ({
        playerId: h.playerId,
        handRank: h.hand.rank,
        description: h.hand.description,
        cards: h.hand.cards,
      })),
    });
    this.logEvent(session.tableId, 'result', null, { winners: result.winners });

    // Post-round: record memories, update stats, maybe evolve for bots
    const winnerIds = new Set(result.winners.map((w) => w.playerId));
    for (const p of session.state.players) {
      const isBot = p.id !== session.userPlayerId;
      if (!isBot) continue;

      const won = winnerIds.has(p.id);
      const winnings = result.winners.filter((w) => w.playerId === p.id).reduce((s, w) => s + w.potAmount, 0);
      const outcome = won ? 'win' : 'loss';
      const handDesc = result.playerHands.find((h) => h.playerId === p.id)?.hand.description ?? 'unknown';

      await recordMemory(p.id, {
        summary: `${won ? 'Won' : 'Lost'} a hand with ${handDesc} (${session.state.phase})`,
        outcome,
        gameType: 'poker',
        chipsWon: won ? winnings : -Math.abs(winnings),
      }).catch(console.error);

      // Update bot_stats
      await db.insert(botStats)
        .values({ botId: p.id, gameType: 'poker', handsPlayed: 1, handsWon: won ? 1 : 0, totalChipsWon: won ? winnings : 0, totalChipsLost: won ? 0 : winnings })
        .onConflictDoNothing()
        .catch(console.error);

      await updateMoodFromResults(p.id, [outcome]).catch(console.error);

      // Check for evolution (every 20 hands — rough approximation using round number)
      await maybeEvolve(p.id, session.state.roundNumber).catch(console.error);
    }
  }

  private async startNextRound(session: TableSession): Promise<void> {
    // Reload player chip counts from DB for new round
    const playerRows = await db.query.players.findMany();
    const seated = session.state.players.map((p) => {
      const row = playerRows.find((r) => r.id === p.id);
      return { id: p.id, name: p.id, chips: row?.chips ?? p.chips, isBot: p.id !== session.userPlayerId };
    });

    // Remove broke players
    const activePlayers = seated.filter((p) => p.chips > 0);
    if (activePlayers.length < 2) {
      await this.stopTable(session.tableId);
      return;
    }

    const seed = Date.now();
    session.state = session.engine.initialize(activePlayers, seed);
    session.actedThisStreet = true; // preflop has blinds posted
    this.emit(session, { type: 'new-round', phase: session.state.phase });
    this.logEvent(session.tableId, 'new-round', null, { seed });
  }

  private emit(session: Pick<TableSession, 'tableId'>, event: Record<string, unknown>): void {
    sseEmitter.emit(session.tableId, event);
  }

  private async logEvent(
    tableId: string,
    eventType: string,
    playerId: string | null,
    data: Record<string, unknown>,
  ): Promise<void> {
    await db.insert(gameLog).values({
      tableId,
      eventType,
      playerId,
      data: JSON.stringify(data),
    }).catch(() => {}); // non-critical
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Returns true when all active (non-folded, non-all-in) players have bet
 * the same amount and everyone has had a chance to act this street.
 */
function isBettingRoundComplete(state: PokerState): boolean {
  const active = state.players.filter((p) => !p.folded && !p.allIn);
  if (active.length === 0) return true;
  if (active.length === 1) return true;

  const maxBet = Math.max(...state.players.map((p) => p.currentBet));
  return active.every((p) => p.currentBet === maxBet);
}

export const scheduler = new Scheduler();
