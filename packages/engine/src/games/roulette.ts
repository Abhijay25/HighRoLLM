import { SeededRNG } from '../rng.js';
import type { GameEngine, Player } from '../types.js';

export type RouletteBetType =
  | 'straight' // single number, 35:1
  | 'split'    // two adjacent numbers, 17:1
  | 'street'   // three numbers in a row, 11:1
  | 'corner'   // four numbers, 8:1
  | 'red' | 'black'           // 1:1
  | 'odd' | 'even'            // 1:1
  | 'low' | 'high'            // 1:1 (1-18, 19-36)
  | 'dozen1' | 'dozen2' | 'dozen3'  // 2:1
  | 'col1' | 'col2' | 'col3'; // 2:1

export interface RouletteBet {
  type: RouletteBetType;
  amount: number;
  numbers?: number[]; // for straight/split/street/corner
}

export interface RouletteAction {
  type: 'bet' | 'spin';
  bets?: RouletteBet[];
}

export interface RoulettePlayerState {
  id: string;
  chips: number;
  bets: RouletteBet[];
  lastPayout: number;
}

export interface RouletteState {
  phase: 'betting' | 'spinning' | 'complete';
  players: RoulettePlayerState[];
  winningNumber: number | null; // null until spin
  roundNumber: number;
}

export interface RouletteResult {
  winningNumber: number;
  outcomes: Array<{
    playerId: string;
    totalPayout: number; // net gain/loss
    winningBets: RouletteBet[];
  }>;
  finalState: RouletteState;
}

// Numbers 1-36 colors (American roulette)
const RED_NUMBERS = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);

function isRed(n: number): boolean { return RED_NUMBERS.has(n); }

function getPayoutMultiplier(bet: RouletteBet, winning: number): number {
  if (winning === 0 || winning === 37) { // 37 = 00
    return 0; // house wins all except straight-0/00
  }
  switch (bet.type) {
    case 'straight':
      if (bet.numbers?.includes(winning)) return 36; // bet + 35x
      return 0;
    case 'red': return isRed(winning) ? 2 : 0;
    case 'black': return !isRed(winning) && winning > 0 ? 2 : 0;
    case 'odd': return winning % 2 === 1 ? 2 : 0;
    case 'even': return winning % 2 === 0 && winning > 0 ? 2 : 0;
    case 'low': return winning >= 1 && winning <= 18 ? 2 : 0;
    case 'high': return winning >= 19 && winning <= 36 ? 2 : 0;
    case 'dozen1': return winning >= 1 && winning <= 12 ? 3 : 0;
    case 'dozen2': return winning >= 13 && winning <= 24 ? 3 : 0;
    case 'dozen3': return winning >= 25 && winning <= 36 ? 3 : 0;
    case 'col1': return winning % 3 === 1 ? 3 : 0;
    case 'col2': return winning % 3 === 2 ? 3 : 0;
    case 'col3': return winning % 3 === 0 && winning > 0 ? 3 : 0;
    case 'split': return bet.numbers?.includes(winning) ? 18 : 0;
    case 'street': return bet.numbers?.includes(winning) ? 12 : 0;
    case 'corner': return bet.numbers?.includes(winning) ? 9 : 0;
    default: return 0;
  }
}

export class RouletteEngine implements GameEngine<RouletteState, RouletteAction, RouletteResult> {
  private rng: SeededRNG | null = null;

  initialize(players: Player[], seed: number): RouletteState {
    this.rng = new SeededRNG(seed);
    return {
      phase: 'betting',
      players: players.map(p => ({ id: p.id, chips: p.chips, bets: [], lastPayout: 0 })),
      winningNumber: null,
      roundNumber: 1,
    };
  }

  getValidActions(state: RouletteState, playerId: string): RouletteAction[] {
    const player = state.players.find(p => p.id === playerId);
    if (!player) return [];
    if (state.phase === 'betting') {
      return [
        { type: 'bet', bets: [{ type: 'red', amount: 50 }] },
        { type: 'spin' },
      ];
    }
    return [];
  }

  applyAction(state: RouletteState, playerId: string, action: RouletteAction): RouletteState {
    const s = { ...state, players: state.players.map(p => ({ ...p, bets: [...p.bets] })) };
    const player = s.players.find(p => p.id === playerId);
    if (!player) return s;

    if (action.type === 'bet' && action.bets && state.phase === 'betting') {
      for (const bet of action.bets) {
        if (player.chips >= bet.amount) {
          player.chips -= bet.amount;
          player.bets.push(bet);
        }
      }
    }
    if (action.type === 'spin') {
      s.phase = 'spinning';
    }
    return s;
  }

  isRoundComplete(state: RouletteState): boolean {
    return state.phase === 'complete';
  }

  resolveRound(state: RouletteState): RouletteResult {
    // 0-36 + 37 (00) = 38 slots
    const winning = this.rng!.int(0, 37);
    const s = { ...state, players: state.players.map(p => ({ ...p })), winningNumber: winning, phase: 'complete' as const };

    const outcomes: RouletteResult['outcomes'] = [];
    for (const player of s.players) {
      let totalPayout = 0;
      const winningBets: RouletteBet[] = [];
      for (const bet of player.bets) {
        const mult = getPayoutMultiplier(bet, winning);
        if (mult > 0) {
          totalPayout += bet.amount * mult;
          winningBets.push(bet);
        }
        // If no win, chips already deducted — net loss = bet amount (already deducted)
      }
      player.chips += totalPayout;
      player.lastPayout = totalPayout - player.bets.reduce((s, b) => s + b.amount, 0);
      outcomes.push({ playerId: player.id, totalPayout: player.lastPayout, winningBets });
      player.bets = [];
    }

    return { winningNumber: winning, outcomes, finalState: s };
  }

  getPlayerView(state: RouletteState, _playerId: string): RouletteState { return state; }
  getSpectatorView(state: RouletteState): RouletteState { return state; }
}
