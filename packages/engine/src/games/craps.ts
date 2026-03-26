import { SeededRNG } from '../rng.js';
import type { GameEngine, Player } from '../types.js';

export type CrapsBetType = 'pass' | 'dont-pass' | 'come' | 'dont-come' | 'any-seven' | 'hard-way';

export interface CrapsBet {
  type: CrapsBetType;
  amount: number;
  point?: number; // for come/dont-come bets
}

export interface CrapsAction {
  type: 'bet' | 'roll' | 'skip';
  bets?: CrapsBet[];
}

export interface CrapsPlayerState {
  id: string;
  chips: number;
  bets: CrapsBet[];
  isShooter: boolean;
}

export interface CrapsState {
  phase: 'come-out' | 'point' | 'complete';
  players: CrapsPlayerState[];
  point: number | null; // established point (4,5,6,8,9,10)
  lastRoll: [number, number] | null;
  roundNumber: number;
  shooterIndex: number;
}

export interface CrapsResult {
  roll: [number, number];
  total: number;
  outcomes: Array<{ playerId: string; netPayout: number }>;
  finalState: CrapsState;
}

function rollDice(rng: SeededRNG): [number, number] {
  return [rng.int(1, 6), rng.int(1, 6)];
}

export class CrapsEngine implements GameEngine<CrapsState, CrapsAction, CrapsResult> {
  private rng: SeededRNG | null = null;

  initialize(players: Player[], seed: number): CrapsState {
    this.rng = new SeededRNG(seed);
    return {
      phase: 'come-out',
      players: players.map((p, i) => ({
        id: p.id, chips: p.chips, bets: [], isShooter: i === 0,
      })),
      point: null,
      lastRoll: null,
      roundNumber: 1,
      shooterIndex: 0,
    };
  }

  getValidActions(state: CrapsState, playerId: string): CrapsAction[] {
    if (state.phase === 'complete') return [];
    const player = state.players.find(p => p.id === playerId);
    if (!player) return [];
    const actions: CrapsAction[] = [{ type: 'skip' }];
    if (player.chips >= 25) {
      actions.push({ type: 'bet', bets: [{ type: 'pass', amount: 25 }] });
      actions.push({ type: 'bet', bets: [{ type: 'dont-pass', amount: 25 }] });
    }
    if (player.isShooter) actions.push({ type: 'roll' });
    return actions;
  }

  applyAction(state: CrapsState, playerId: string, action: CrapsAction): CrapsState {
    const s: CrapsState = {
      ...state,
      players: state.players.map(p => ({ ...p, bets: [...p.bets] })),
    };
    const player = s.players.find(p => p.id === playerId);
    if (!player) return s;

    if (action.type === 'bet' && action.bets) {
      for (const bet of action.bets) {
        if (player.chips >= bet.amount) {
          player.chips -= bet.amount;
          player.bets.push(bet);
        }
      }
    }
    return s;
  }

  isRoundComplete(state: CrapsState): boolean { return state.phase === 'complete'; }

  resolveRound(state: CrapsState): CrapsResult {
    const roll = rollDice(this.rng!);
    const total = roll[0] + roll[1];
    const s: CrapsState = { ...state, players: state.players.map(p => ({ ...p, bets: [...p.bets] })), lastRoll: roll };

    const outcomes: CrapsResult['outcomes'] = [];

    if (s.phase === 'come-out') {
      if (total === 7 || total === 11) {
        // Natural: pass wins, dont-pass loses
        for (const p of s.players) {
          let net = 0;
          for (const bet of p.bets) {
            if (bet.type === 'pass') { p.chips += bet.amount * 2; net += bet.amount; }
            else if (bet.type === 'dont-pass') { net -= bet.amount; }
          }
          p.bets = [];
          outcomes.push({ playerId: p.id, netPayout: net });
        }
        s.phase = 'complete';
      } else if (total === 2 || total === 3 || total === 12) {
        // Craps: pass loses, dont-pass wins (push on 12)
        for (const p of s.players) {
          let net = 0;
          for (const bet of p.bets) {
            if (bet.type === 'pass') { net -= bet.amount; }
            else if (bet.type === 'dont-pass') {
              if (total === 12) { p.chips += bet.amount; } // push
              else { p.chips += bet.amount * 2; net += bet.amount; }
            }
          }
          p.bets = [];
          outcomes.push({ playerId: p.id, netPayout: net });
        }
        s.phase = 'complete';
      } else {
        // Establish point
        s.point = total;
        s.phase = 'point';
        for (const p of s.players) outcomes.push({ playerId: p.id, netPayout: 0 });
      }
    } else if (s.phase === 'point') {
      if (total === s.point) {
        // Pass wins
        for (const p of s.players) {
          let net = 0;
          for (const bet of p.bets) {
            if (bet.type === 'pass') { p.chips += bet.amount * 2; net += bet.amount; }
            else if (bet.type === 'dont-pass') { net -= bet.amount; }
          }
          p.bets = [];
          outcomes.push({ playerId: p.id, netPayout: net });
        }
        s.phase = 'complete';
      } else if (total === 7) {
        // Seven-out: pass loses, dont-pass wins
        for (const p of s.players) {
          let net = 0;
          for (const bet of p.bets) {
            if (bet.type === 'pass') { net -= bet.amount; }
            else if (bet.type === 'dont-pass') { p.chips += bet.amount * 2; net += bet.amount; }
          }
          p.bets = [];
          outcomes.push({ playerId: p.id, netPayout: net });
        }
        s.phase = 'complete';
      } else {
        for (const p of s.players) outcomes.push({ playerId: p.id, netPayout: 0 });
      }
    }

    return { roll, total, outcomes, finalState: s };
  }

  getPlayerView(state: CrapsState, _id: string): CrapsState { return state; }
  getSpectatorView(state: CrapsState): CrapsState { return state; }
}
