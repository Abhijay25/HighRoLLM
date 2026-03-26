import { SeededRNG } from '../rng.js';
import type { GameEngine, Player } from '../types.js';

export type SlotSymbol = '🍒' | '🍋' | '🔔' | '⭐' | '💎';

const SYMBOLS: SlotSymbol[] = ['🍒', '🍋', '🔔', '⭐', '💎'];
const WEIGHTS = [30, 25, 20, 15, 10]; // out of 100, higher = more common

// Payout multipliers for 3-of-a-kind
const PAYOUTS: Record<SlotSymbol, number> = {
  '🍒': 3, '🍋': 5, '🔔': 10, '⭐': 20, '💎': 50,
};

export interface SlotsAction {
  type: 'spin';
  bet: number;
}

export interface SlotsPlayerState {
  id: string;
  chips: number;
  lastResult: SlotSymbol[] | null;
  lastPayout: number;
}

export interface SlotsState {
  phase: 'betting' | 'complete';
  players: SlotsPlayerState[];
  roundNumber: number;
}

export interface SlotsResult {
  outcomes: Array<{
    playerId: string;
    reels: SlotSymbol[];
    payout: number;
  }>;
  finalState: SlotsState;
}

function weightedSymbol(rng: SeededRNG): SlotSymbol {
  const roll = rng.int(0, 99);
  let cum = 0;
  for (let i = 0; i < SYMBOLS.length; i++) {
    cum += WEIGHTS[i]!;
    if (roll < cum) return SYMBOLS[i]!;
  }
  return SYMBOLS[0]!;
}

export class SlotsEngine implements GameEngine<SlotsState, SlotsAction, SlotsResult> {
  private rng: SeededRNG | null = null;

  initialize(players: Player[], seed: number): SlotsState {
    this.rng = new SeededRNG(seed);
    return {
      phase: 'betting',
      players: players.map(p => ({ id: p.id, chips: p.chips, lastResult: null, lastPayout: 0 })),
      roundNumber: 1,
    };
  }

  getValidActions(_state: SlotsState, _playerId: string): SlotsAction[] {
    return [{ type: 'spin', bet: 25 }, { type: 'spin', bet: 50 }, { type: 'spin', bet: 100 }];
  }

  applyAction(state: SlotsState, playerId: string, action: SlotsAction): SlotsState {
    // Slots: each spin is a full self-contained round
    const s = { ...state, players: state.players.map(p => ({ ...p })) };
    const player = s.players.find(p => p.id === playerId);
    if (!player || player.chips < action.bet) return s;

    player.chips -= action.bet;
    const reels: SlotSymbol[] = [
      weightedSymbol(this.rng!),
      weightedSymbol(this.rng!),
      weightedSymbol(this.rng!),
    ];

    let payout = 0;
    if (reels[0] === reels[1] && reels[1] === reels[2]) {
      payout = action.bet * PAYOUTS[reels[0]!];
    } else if (reels[0] === reels[1] || reels[1] === reels[2]) {
      payout = action.bet * 2; // two of a kind
    } else if (reels.some(r => r === '🍒')) {
      payout = action.bet; // cherry consolation
    }

    player.chips += payout;
    player.lastResult = reels;
    player.lastPayout = payout - action.bet;

    s.phase = 'complete';
    return s;
  }

  isRoundComplete(state: SlotsState): boolean { return state.phase === 'complete'; }

  resolveRound(state: SlotsState): SlotsResult {
    return {
      outcomes: state.players.map(p => ({
        playerId: p.id,
        reels: p.lastResult ?? ['🍒', '🍒', '🍒'],
        payout: p.lastPayout,
      })),
      finalState: { ...state, phase: 'complete' },
    };
  }

  getPlayerView(state: SlotsState, _playerId: string): SlotsState { return state; }
  getSpectatorView(state: SlotsState): SlotsState { return state; }
}
