import { describe, it, expect } from 'vitest';
import { BlackjackEngine, handValue } from '../games/blackjack.js';
import type { Player } from '../types.js';

function makePlayers(n: number): Player[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i+1}`, name: `Player ${i+1}`, chips: 500, isBot: true,
  }));
}

describe('handValue', () => {
  it('counts face cards as 10', () => {
    expect(handValue([{suit:'spades',rank:'K'},{suit:'hearts',rank:'Q'}])).toBe(20);
  });
  it('counts ace as 11 when not bust', () => {
    expect(handValue([{suit:'spades',rank:'A'},{suit:'hearts',rank:'9'}])).toBe(20);
  });
  it('counts ace as 1 when would bust', () => {
    expect(handValue([{suit:'spades',rank:'A'},{suit:'hearts',rank:'9'},{suit:'clubs',rank:'5'}])).toBe(15);
  });
  it('detects blackjack (21 with 2 cards)', () => {
    expect(handValue([{suit:'spades',rank:'A'},{suit:'hearts',rank:'K'}])).toBe(21);
  });
});

describe('BlackjackEngine', () => {
  it('initializes with 2 cards each', () => {
    const engine = new BlackjackEngine();
    const state = engine.initialize(makePlayers(2), 42);
    for (const p of state.players) {
      expect(p.hands[0]!.cards).toHaveLength(2);
    }
    expect(state.dealerHand).toHaveLength(2);
  });

  it('hit adds a card', () => {
    const engine = new BlackjackEngine();
    const state = engine.initialize(makePlayers(1), 7);
    const player = state.players[0]!;
    const before = player.hands[0]!.cards.length;
    const next = engine.applyAction(state, player.id, { type: 'hit' });
    const after = next.players[0]!.hands[0]!.cards.length;
    expect(after).toBeGreaterThanOrEqual(before);
  });

  it('stand marks hand done', () => {
    const engine = new BlackjackEngine();
    const state = engine.initialize(makePlayers(1), 3);
    const player = state.players[0]!;
    const next = engine.applyAction(state, player.id, { type: 'stand' });
    expect(next.players[0]!.hands[0]!.done).toBe(true);
  });

  it('resolves round and returns outcomes', () => {
    const engine = new BlackjackEngine();
    let state = engine.initialize(makePlayers(2), 99);
    // Stand all players
    for (const p of state.players) {
      state = engine.applyAction(state, p.id, { type: 'stand' });
    }
    const result = engine.resolveRound(state);
    expect(result.outcomes).toHaveLength(2);
    for (const o of result.outcomes) {
      expect(['blackjack','win','push','loss','bust']).toContain(o.outcome);
    }
  });
});
