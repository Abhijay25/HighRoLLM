import type { PokerAction } from '@highrollm/engine';
import { sseEmitter } from './sse-emitter.js';

/**
 * Casino singleton — top-level orchestrator for rooms, tables, and game loops.
 * In Phase 1 this is a thin stub; full game loop is wired in Phase 2.
 */
class Casino {
  async joinTable(tableId: string, playerId: string): Promise<{ ok: boolean }> {
    sseEmitter.emit(tableId, { type: 'player-joined', playerId });
    return { ok: true };
  }

  async leaveTable(tableId: string, playerId: string): Promise<{ ok: boolean }> {
    sseEmitter.emit(tableId, { type: 'player-left', playerId });
    return { ok: true };
  }

  async applyPlayerAction(
    tableId: string,
    playerId: string,
    action: PokerAction,
  ): Promise<{ ok: boolean }> {
    sseEmitter.emit(tableId, { type: 'action', playerId, action });
    return { ok: true };
  }
}

export const casino = new Casino();
