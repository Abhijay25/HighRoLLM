import { describe, it, expect } from 'vitest';
import { PokerEngine } from '../games/poker.js';
import type { Player } from '../types.js';

function makePlayers(n: number): Player[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    chips: 1000,
    isBot: true,
  }));
}

describe('PokerEngine', () => {
  it('initializes with correct number of hole cards', () => {
    const engine = new PokerEngine();
    const players = makePlayers(4);
    const state = engine.initialize(players, 42);

    expect(state.players).toHaveLength(4);
    for (const p of state.players) {
      expect(p.holeCards).toHaveLength(2);
    }
    expect(state.communityCards).toHaveLength(0);
  });

  it('posts blinds correctly', () => {
    const engine = new PokerEngine();
    const state = engine.initialize(makePlayers(4), 1);
    const sbPlayer = state.players[state.smallBlindIndex]!;
    const bbPlayer = state.players[state.bigBlindIndex]!;
    expect(sbPlayer.currentBet).toBe(25);
    expect(bbPlayer.currentBet).toBe(50);
  });

  it('fold action removes player from active', () => {
    const engine = new PokerEngine();
    const state = engine.initialize(makePlayers(3), 7);
    const activeId = state.players[state.currentPlayerIndex]!.id;
    const next = engine.applyAction(state, activeId, { type: 'fold' });
    const folded = next.players.find((p) => p.id === activeId)!;
    expect(folded.folded).toBe(true);
  });

  it('getPlayerView hides other players hole cards', () => {
    const engine = new PokerEngine();
    const state = engine.initialize(makePlayers(4), 3);
    const viewingId = state.players[0]!.id;
    const view = engine.getPlayerView(state, viewingId);
    for (const p of view.players) {
      if (p.id === viewingId) {
        expect(p.holeCards).toHaveLength(2);
      } else {
        expect(p.holeCards).toHaveLength(0);
      }
    }
  });

  it('resolves round with last player standing', () => {
    const engine = new PokerEngine();
    const players = makePlayers(3);
    let state = engine.initialize(players, 5);

    // Fold everyone except the last player
    let foldCount = 0;
    while (foldCount < 2) {
      const activeId = state.players[state.currentPlayerIndex]!.id;
      const newState = engine.applyAction(state, activeId, { type: 'fold' });
      foldCount++;
      state = newState;
    }

    const result = engine.resolveRound(state);
    expect(result.winners).toHaveLength(1);
  });
});
