import type { PokerAction } from '@highrollm/engine';
import { sseEmitter } from './sse-emitter.js';
import { scheduler } from './scheduler.js';
import { slotsScheduler } from './slots-scheduler.js';
import { db } from '../db.js';
import { tables, players, rooms, botMemories, botStats, botProfiles } from '../../../../drizzle/schema.js';
import { eq } from 'drizzle-orm';
import { botManager } from '../bot/bot-manager.js';

async function getRoomGameType(roomId: string): Promise<string> {
  const room = await db.query.rooms.findFirst({ where: eq(rooms.id, roomId) });
  return room?.gameType ?? 'poker';
}

class Casino {
  /** In-memory semaphore: playerId → tableId they're currently seated at. */
  private seatedAt = new Map<string, string>();

  async joinTable(tableId: string, playerId: string): Promise<{ ok: boolean; error?: string }> {
    const table = await db.query.tables.findFirst({ where: eq(tables.id, tableId) });
    if (!table) return { ok: false, error: 'Table not found' };

    const seats: string[] = JSON.parse(table.seatPlayerIds ?? '[]');
    if (seats.includes(playerId)) return { ok: true };

    // Enforce single-table seating: leave previous table first
    const currentTable = this.seatedAt.get(playerId);
    if (currentTable && currentTable !== tableId) {
      await this.leaveTable(currentTable, playerId);
    }

    const gameType = await getRoomGameType(table.roomId);

    if (gameType === 'poker' && !scheduler.isBetweenRounds(tableId)) {
      return { ok: false, error: 'Wait for the current hand to finish' };
    }

    const playerRow = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (!playerRow?.isBot && playerRow && playerRow.chips <= 0) {
      return { ok: false, error: 'You need chips to play. Visit the House to exchange cash.' };
    }
    if (playerRow?.isBot && playerRow.chips === 0 && playerRow.cash > 0) {
      await this.cashToChips(playerId, playerRow.cash);
    }

    if (seats.length >= table.maxSeats) {
      // For slots, evict a bot to make room for a human
      const playerRow = await db.query.players.findFirst({ where: eq(players.id, playerId) });
      if (gameType === 'slots' && playerRow && !playerRow.isBot) {
        const botSeatId = seats.find((id) => id !== playerId);
        if (botSeatId) {
          const botRow = await db.query.players.findFirst({ where: eq(players.id, botSeatId) });
          if (botRow?.isBot) {
            await this.leaveTable(tableId, botSeatId);
            // Re-read seats after eviction
            const refreshed = await db.query.tables.findFirst({ where: eq(tables.id, tableId) });
            const refreshedSeats: string[] = JSON.parse(refreshed?.seatPlayerIds ?? '[]');
            seats.length = 0;
            seats.push(...refreshedSeats);
          }
        }
      }
      if (seats.length >= table.maxSeats) return { ok: false, error: 'Table is full' };
    }

    seats.push(playerId);
    await db.update(tables).set({ seatPlayerIds: JSON.stringify(seats) }).where(eq(tables.id, tableId));

    const seatIndex = seats.length - 1;
    const player = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (player?.isBot) botManager.register(tableId, playerId, seatIndex);

    this.seatedAt.set(playerId, tableId);
    sseEmitter.emit(tableId, { type: 'player-joined', playerId, seatIndex });

    if (gameType === 'slots') {
      // Slots starts for any single player
      await slotsScheduler.startTable(tableId).catch(console.error);
    } else if (seats.length >= table.minPlayers) {
      await scheduler.startTable(tableId).catch(console.error);
    }

    return { ok: true };
  }

  async leaveTable(tableId: string, playerId: string): Promise<{ ok: boolean }> {
    const table = await db.query.tables.findFirst({ where: eq(tables.id, tableId) });
    if (!table) return { ok: false };

    const seats: string[] = JSON.parse(table.seatPlayerIds ?? '[]');
    const updated = seats.filter((id) => id !== playerId);
    await db.update(tables).set({ seatPlayerIds: JSON.stringify(updated) }).where(eq(tables.id, tableId));

    this.seatedAt.delete(playerId);
    botManager.unregister(tableId, playerId);
    sseEmitter.emit(tableId, { type: 'player-left', playerId });

    const gameType = await getRoomGameType(table.roomId);
    if (gameType === 'slots') {
      slotsScheduler.removePlayer(tableId, playerId);
      if (updated.length === 0) await slotsScheduler.stopTable(tableId).catch(console.error);
    } else if (updated.length < table.minPlayers) {
      await scheduler.stopTable(tableId).catch(console.error);
    }

    return { ok: true };
  }

  /** Human poker action. */
  async applyPlayerAction(tableId: string, playerId: string, action: PokerAction): Promise<{ ok: boolean; error?: string }> {
    const session = scheduler.getSession(tableId);
    if (!session) return { ok: false, error: 'No active game at this table' };
    if (session.userPlayerId !== playerId) return { ok: false, error: 'Not your turn' };
    scheduler.submitUserAction(tableId, action);
    return { ok: true };
  }

  /** Human slots spin. */
  async spinSlots(tableId: string, playerId: string, bet: number): Promise<{ ok: boolean; error?: string }> {
    return slotsScheduler.humanSpin(tableId, playerId, bet);
  }

  async cashToChips(playerId: string, amount: number): Promise<{ ok: boolean; error?: string }> {
    const player = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (!player) return { ok: false, error: 'Player not found' };
    if (player.cash < amount) return { ok: false, error: 'Insufficient cash' };
    await db.update(players).set({ cash: player.cash - amount, chips: player.chips + amount }).where(eq(players.id, playerId));
    return { ok: true };
  }

  async chipsToCash(playerId: string, amount: number): Promise<{ ok: boolean; error?: string }> {
    const player = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (!player) return { ok: false, error: 'Player not found' };
    if (player.chips < amount) return { ok: false, error: 'Insufficient chips' };
    await db.update(players).set({ chips: player.chips - amount, cash: player.cash + amount }).where(eq(players.id, playerId));
    return { ok: true };
  }

  async removePlayer(playerId: string): Promise<{ ok: boolean; error?: string }> {
    const player = await db.query.players.findFirst({ where: eq(players.id, playerId) });
    if (!player) return { ok: false, error: 'Player not found' };

    // Remove from table — check in-memory semaphore first, then scan DB as fallback
    const knownTable = this.seatedAt.get(playerId);
    if (knownTable) {
      await this.leaveTable(knownTable, playerId);
    } else {
      // Fallback: scan all tables in DB for ghost seats (e.g. after server restart)
      const allTables = await db.query.tables.findMany();
      for (const t of allTables) {
        const seats: string[] = JSON.parse(t.seatPlayerIds ?? '[]');
        if (seats.includes(playerId)) {
          await this.leaveTable(t.id, playerId);
        }
      }
    }

    // Delete related records in order (respecting FK constraints)
    await db.delete(botMemories).where(eq(botMemories.botId, playerId));
    await db.delete(botStats).where(eq(botStats.botId, playerId));
    await db.delete(botProfiles).where(eq(botProfiles.id, playerId));
    await db.delete(players).where(eq(players.id, playerId));

    return { ok: true };
  }

  /** Reset all players to default cash/chips, keeping knowledge banks intact. */
  async resetBalances(defaultCash: number): Promise<{ ok: boolean }> {
    // Stop all active games first
    const allTables = await db.query.tables.findMany();
    for (const t of allTables) {
      const seats: string[] = JSON.parse(t.seatPlayerIds ?? '[]');
      if (seats.length > 0) {
        await scheduler.stopTable(t.id).catch(() => {});
        await slotsScheduler.stopTable(t.id).catch(() => {});
        await db.update(tables).set({ seatPlayerIds: '[]', status: 'waiting' }).where(eq(tables.id, t.id));
      }
    }
    this.seatedAt.clear();

    // Reset all player balances
    await db.update(players).set({ cash: defaultCash, chips: 0 });

    // Clear bot stats but keep memories (knowledge banks)
    await db.delete(botStats);

    return { ok: true };
  }
}

export const casino = new Casino();
