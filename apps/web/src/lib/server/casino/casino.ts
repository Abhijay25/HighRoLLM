import type { PokerAction } from '@highrollm/engine';
import { sseEmitter } from './sse-emitter.js';
import { scheduler } from './scheduler.js';
import { db } from '../db.js';
import { tables, players } from '../../../../drizzle/schema.js';
import { eq, sql } from 'drizzle-orm';
import { botManager } from '../bot/bot-manager.js';

class Casino {
  /** Seat a player at a table and start the game loop if enough players. */
  async joinTable(tableId: string, playerId: string): Promise<{ ok: boolean; error?: string }> {
    const table = await db.query.tables.findFirst({ where: eq(tables.id, tableId) });
    if (!table) return { ok: false, error: 'Table not found' };

    const seats: string[] = JSON.parse(table.seatPlayerIds ?? '[]');
    if (seats.includes(playerId)) return { ok: true }; // already seated
    if (seats.length >= table.maxSeats) return { ok: false, error: 'Table is full' };

    seats.push(playerId);
    await db.update(tables)
      .set({ seatPlayerIds: JSON.stringify(seats) })
      .where(eq(tables.id, tableId));

    const seatIndex = seats.length - 1;
    const player = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (player?.isBot) {
      botManager.register(tableId, playerId, seatIndex);
    }

    sseEmitter.emit(tableId, { type: 'player-joined', playerId, seatIndex });

    // Auto-start if we have enough players
    if (seats.length >= table.minPlayers) {
      await scheduler.startTable(tableId).catch(console.error);
    }

    return { ok: true };
  }

  async leaveTable(tableId: string, playerId: string): Promise<{ ok: boolean }> {
    const table = await db.query.tables.findFirst({ where: eq(tables.id, tableId) });
    if (!table) return { ok: false };

    const seats: string[] = JSON.parse(table.seatPlayerIds ?? '[]');
    const updated = seats.filter((id) => id !== playerId);
    await db.update(tables)
      .set({ seatPlayerIds: JSON.stringify(updated) })
      .where(eq(tables.id, tableId));

    botManager.unregister(tableId, playerId);
    sseEmitter.emit(tableId, { type: 'player-left', playerId });

    if (updated.length < table.minPlayers) {
      await scheduler.stopTable(tableId).catch(console.error);
    }

    return { ok: true };
  }

  /** Human player submits a poker action. */
  async applyPlayerAction(
    tableId: string,
    playerId: string,
    action: PokerAction,
  ): Promise<{ ok: boolean; error?: string }> {
    const session = scheduler.getSession(tableId);
    if (!session) return { ok: false, error: 'No active game at this table' };
    if (session.userPlayerId !== playerId) return { ok: false, error: 'Not your turn' };

    scheduler.submitUserAction(tableId, action);
    return { ok: true };
  }

  /** Convert cash to chips for a player ("The House"). */
  async cashToChips(playerId: string, amount: number): Promise<{ ok: boolean; error?: string }> {
    const player = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (!player) return { ok: false, error: 'Player not found' };
    if (player.cash < amount) return { ok: false, error: 'Insufficient cash' };

    await db.update(players)
      .set({ cash: player.cash - amount, chips: player.chips + amount })
      .where(eq(players.id, playerId));

    return { ok: true };
  }

  /** Convert chips back to cash. */
  async chipsToCash(playerId: string, amount: number): Promise<{ ok: boolean; error?: string }> {
    const player = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (!player) return { ok: false, error: 'Player not found' };
    if (player.chips < amount) return { ok: false, error: 'Insufficient chips' };

    await db.update(players)
      .set({ chips: player.chips - amount, cash: player.cash + amount })
      .where(eq(players.id, playerId));

    return { ok: true };
  }
}

export const casino = new Casino();
