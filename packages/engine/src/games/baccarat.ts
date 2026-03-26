import { freshShuffledDeck, draw } from '../deck.js';
import { SeededRNG } from '../rng.js';
import type { Card, GameEngine, Player } from '../types.js';

export type BaccaratBetType = 'player' | 'banker' | 'tie';

export interface BaccaratAction {
  type: 'bet';
  bet: BaccaratBetType;
  amount: number;
}

export interface BaccaratPlayerState {
  id: string;
  chips: number;
  bet: BaccaratBetType | null;
  betAmount: number;
  lastPayout: number;
}

export interface BaccaratState {
  phase: 'betting' | 'complete';
  players: BaccaratPlayerState[];
  playerHand: Card[];
  bankerHand: Card[];
  deck: Card[];
  roundNumber: number;
}

export interface BaccaratResult {
  winner: 'player' | 'banker' | 'tie';
  playerTotal: number;
  bankerTotal: number;
  outcomes: Array<{ playerId: string; payout: number }>;
  finalState: BaccaratState;
}

function cardValue(card: Card): number {
  if (['J','Q','K','10'].includes(card.rank)) return 0;
  if (card.rank === 'A') return 1;
  return parseInt(card.rank, 10);
}

function handTotal(cards: Card[]): number {
  return cards.reduce((s, c) => s + cardValue(c), 0) % 10;
}

export class BaccaratEngine implements GameEngine<BaccaratState, BaccaratAction, BaccaratResult> {
  private rng: SeededRNG | null = null;

  initialize(players: Player[], seed: number): BaccaratState {
    this.rng = new SeededRNG(seed);
    const deck = freshShuffledDeck(this.rng);
    return {
      phase: 'betting',
      players: players.map(p => ({ id: p.id, chips: p.chips, bet: null, betAmount: 0, lastPayout: 0 })),
      playerHand: [],
      bankerHand: [],
      deck,
      roundNumber: 1,
    };
  }

  getValidActions(state: BaccaratState, playerId: string): BaccaratAction[] {
    const player = state.players.find(p => p.id === playerId);
    if (!player || state.phase !== 'betting') return [];
    return [
      { type: 'bet', bet: 'player', amount: 50 },
      { type: 'bet', bet: 'banker', amount: 50 },
      { type: 'bet', bet: 'tie', amount: 50 },
    ];
  }

  applyAction(state: BaccaratState, playerId: string, action: BaccaratAction): BaccaratState {
    const s = { ...state, players: state.players.map(p => ({ ...p })), deck: [...state.deck] };
    const player = s.players.find(p => p.id === playerId);
    if (!player || player.chips < action.amount) return s;
    player.chips -= action.amount;
    player.bet = action.bet;
    player.betAmount = action.amount;
    return s;
  }

  isRoundComplete(state: BaccaratState): boolean { return state.phase === 'complete'; }

  resolveRound(state: BaccaratState): BaccaratResult {
    const s = { ...state, players: state.players.map(p => ({ ...p })), deck: [...state.deck] };

    // Deal initial two cards each
    s.playerHand = draw(s.deck, 2);
    s.bankerHand = draw(s.deck, 2);

    let pTotal = handTotal(s.playerHand);
    let bTotal = handTotal(s.bankerHand);

    // Natural: 8 or 9 — no more cards
    if (pTotal < 8 && bTotal < 8) {
      // Player draws on 0-5
      if (pTotal <= 5) {
        s.playerHand.push(...draw(s.deck, 1));
        pTotal = handTotal(s.playerHand);
      }
      // Banker drawing rules
      const playerThird = s.playerHand[2];
      if (s.playerHand.length === 2) {
        // Player stood — banker draws on 0-5
        if (bTotal <= 5) { s.bankerHand.push(...draw(s.deck, 1)); bTotal = handTotal(s.bankerHand); }
      } else if (playerThird) {
        const ptv = cardValue(playerThird);
        // Simplified banker rules
        if (bTotal <= 2) { s.bankerHand.push(...draw(s.deck, 1)); }
        else if (bTotal === 3 && ptv !== 8) { s.bankerHand.push(...draw(s.deck, 1)); }
        else if (bTotal === 4 && ptv >= 2 && ptv <= 7) { s.bankerHand.push(...draw(s.deck, 1)); }
        else if (bTotal === 5 && ptv >= 4 && ptv <= 7) { s.bankerHand.push(...draw(s.deck, 1)); }
        else if (bTotal === 6 && ptv >= 6 && ptv <= 7) { s.bankerHand.push(...draw(s.deck, 1)); }
        bTotal = handTotal(s.bankerHand);
      }
    }

    pTotal = handTotal(s.playerHand);
    bTotal = handTotal(s.bankerHand);
    const winner: BaccaratResult['winner'] = pTotal > bTotal ? 'player' : bTotal > pTotal ? 'banker' : 'tie';

    const outcomes: BaccaratResult['outcomes'] = [];
    for (const p of s.players) {
      let payout = 0;
      if (p.bet === winner) {
        if (winner === 'tie') { p.chips += p.betAmount * 9; payout = p.betAmount * 8; } // 8:1
        else if (winner === 'banker') { p.chips += Math.floor(p.betAmount * 1.95); payout = Math.floor(p.betAmount * 0.95); } // 5% commission
        else { p.chips += p.betAmount * 2; payout = p.betAmount; }
      } else if (p.bet === 'tie' && winner !== 'tie') {
        payout = -p.betAmount; // tie bet loses
      } else if (p.bet && p.bet !== winner && winner !== 'tie') {
        payout = -p.betAmount;
      }
      p.lastPayout = payout;
      outcomes.push({ playerId: p.id, payout });
    }

    s.phase = 'complete';
    return { winner, playerTotal: pTotal, bankerTotal: bTotal, outcomes, finalState: s };
  }

  getPlayerView(state: BaccaratState, _id: string): Omit<BaccaratState,'deck'> {
    const { deck: _d, ...rest } = state; return rest;
  }
  getSpectatorView(state: BaccaratState): Omit<BaccaratState,'deck'> {
    const { deck: _d, ...rest } = state; return rest;
  }
}
