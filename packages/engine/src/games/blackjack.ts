import { freshShuffledDeck, draw, RANK_VALUES } from '../deck.js';
import { SeededRNG } from '../rng.js';
import type { Card, GameEngine, Player } from '../types.js';

export type BlackjackActionType = 'hit' | 'stand' | 'double-down' | 'split';

export interface BlackjackAction {
  type: BlackjackActionType;
}

export type BlackjackOutcome = 'blackjack' | 'win' | 'push' | 'loss' | 'bust';

export interface BlackjackPlayerState {
  id: string;
  chips: number;
  bet: number;
  hands: BlackjackHand[]; // usually 1, 2 after split
  activeHandIndex: number;
  isBot: boolean;
}

export interface BlackjackHand {
  cards: Card[];
  bet: number;
  done: boolean; // stood, busted, or blackjack
  doubled: boolean;
}

export interface BlackjackState {
  phase: 'betting' | 'playing' | 'dealer' | 'complete';
  players: BlackjackPlayerState[];
  dealerHand: Card[];
  dealerHoleHidden: boolean; // true until dealer's turn
  deck: Card[];
  currentPlayerIndex: number;
  roundNumber: number;
}

export interface BlackjackResult {
  outcomes: Array<{
    playerId: string;
    handIndex: number;
    outcome: BlackjackOutcome;
    payout: number; // positive = won, negative = lost
    playerCards: Card[];
    dealerCards: Card[];
  }>;
  finalState: BlackjackState;
}

/** Compute hand value. Returns best value (treating aces as 11 if not bust, else 1). */
export function handValue(cards: Card[]): number {
  let value = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === 'A') {
      aces++;
      value += 11;
    } else if (['J', 'Q', 'K'].includes(card.rank)) {
      value += 10;
    } else {
      value += parseInt(card.rank, 10);
    }
  }
  while (value > 21 && aces > 0) {
    value -= 10;
    aces--;
  }
  return value;
}

function isBust(cards: Card[]): boolean { return handValue(cards) > 21; }
function isBlackjack(cards: Card[]): boolean { return cards.length === 2 && handValue(cards) === 21; }
function isSoftHand(cards: Card[]): boolean {
  // Has an ace counted as 11
  const withAceAs11 = cards.reduce((s, c) => {
    if (c.rank === 'A') return s + 11;
    if (['J','Q','K'].includes(c.rank)) return s + 10;
    return s + parseInt(c.rank,10);
  }, 0);
  return withAceAs11 <= 21 && cards.some(c => c.rank === 'A');
}

export class BlackjackEngine implements GameEngine<BlackjackState, BlackjackAction, BlackjackResult> {
  initialize(players: Player[], seed: number): BlackjackState {
    const rng = new SeededRNG(seed);
    const deck = freshShuffledDeck(rng);
    const defaultBet = 50;

    const playerStates: BlackjackPlayerState[] = players.map(p => ({
      id: p.id,
      chips: p.chips,
      bet: defaultBet,
      hands: [{ cards: [], bet: defaultBet, done: false, doubled: false }],
      activeHandIndex: 0,
      isBot: p.isBot,
    }));

    const state: BlackjackState = {
      phase: 'playing',
      players: playerStates,
      dealerHand: [],
      dealerHoleHidden: true,
      deck,
      currentPlayerIndex: 0,
      roundNumber: 1,
    };

    // Deal: player1 card, dealer card, player1 card, dealer hole card
    for (const p of state.players) {
      p.hands[0]!.cards.push(...draw(state.deck, 2));
      // Deduct bet
      p.chips -= p.bet;
    }
    state.dealerHand.push(...draw(state.deck, 2));

    return state;
  }

  getValidActions(state: BlackjackState, playerId: string): BlackjackAction[] {
    if (state.phase !== 'playing') return [];
    const player = state.players[state.currentPlayerIndex];
    if (!player || player.id !== playerId) return [];

    const hand = player.hands[player.activeHandIndex];
    if (!hand || hand.done) return [];

    const actions: BlackjackAction[] = [{ type: 'hit' }, { type: 'stand' }];

    // Double down: only on first two cards, if enough chips
    if (hand.cards.length === 2 && player.chips >= hand.bet) {
      actions.push({ type: 'double-down' });
    }

    // Split: only on first action with two same-rank cards
    if (
      hand.cards.length === 2 &&
      player.hands.length === 1 &&
      hand.cards[0]!.rank === hand.cards[1]!.rank &&
      player.chips >= hand.bet
    ) {
      actions.push({ type: 'split' });
    }

    return actions;
  }

  applyAction(state: BlackjackState, playerId: string, action: BlackjackAction): BlackjackState {
    const s = deepClone(state);
    const playerIdx = s.players.findIndex(p => p.id === playerId);
    if (playerIdx === -1) return s;
    const player = s.players[playerIdx]!;
    const hand = player.hands[player.activeHandIndex]!;

    switch (action.type) {
      case 'hit': {
        hand.cards.push(...draw(s.deck, 1));
        if (isBust(hand.cards) || handValue(hand.cards) === 21) {
          hand.done = true;
          advanceHand(s, playerIdx);
        }
        break;
      }
      case 'stand': {
        hand.done = true;
        advanceHand(s, playerIdx);
        break;
      }
      case 'double-down': {
        player.chips -= hand.bet;
        hand.bet *= 2;
        hand.doubled = true;
        hand.cards.push(...draw(s.deck, 1));
        hand.done = true;
        advanceHand(s, playerIdx);
        break;
      }
      case 'split': {
        const splitCard = hand.cards.splice(1, 1)[0]!;
        hand.cards.push(...draw(s.deck, 1));
        player.chips -= hand.bet;
        player.hands.push({
          cards: [splitCard, ...draw(s.deck, 1)],
          bet: hand.bet,
          done: false,
          doubled: false,
        });
        break;
      }
    }

    return s;
  }

  isRoundComplete(state: BlackjackState): boolean {
    return state.phase === 'complete';
  }

  resolveRound(state: BlackjackState): BlackjackResult {
    const s = deepClone(state);

    // Play dealer hand
    s.dealerHoleHidden = false;
    while (true) {
      const dv = handValue(s.dealerHand);
      const soft = isSoftHand(s.dealerHand);
      // Dealer hits on hard <=16 or soft 16
      if (dv < 17 || (dv === 16 && soft)) {
        s.dealerHand.push(...draw(s.deck, 1));
      } else {
        break;
      }
    }

    const dealerVal = handValue(s.dealerHand);
    const dealerBust = dealerVal > 21;
    const dealerBJ = isBlackjack(s.dealerHand);

    const outcomes: BlackjackResult['outcomes'] = [];

    for (const player of s.players) {
      for (let hi = 0; hi < player.hands.length; hi++) {
        const hand = player.hands[hi]!;
        const playerVal = handValue(hand.cards);
        const playerBJ = isBlackjack(hand.cards) && !hand.doubled;
        const playerBust = playerVal > 21;

        let outcome: BlackjackOutcome;
        let payout: number;

        if (playerBust) {
          outcome = 'bust';
          payout = -hand.bet;
        } else if (playerBJ && !dealerBJ) {
          outcome = 'blackjack';
          payout = Math.floor(hand.bet * 1.5); // 3:2
        } else if (dealerBJ && !playerBJ) {
          outcome = 'loss';
          payout = -hand.bet;
        } else if (dealerBust || playerVal > dealerVal) {
          outcome = 'win';
          payout = hand.bet;
        } else if (playerVal === dealerVal) {
          outcome = 'push';
          payout = 0;
        } else {
          outcome = 'loss';
          payout = -hand.bet;
        }

        // Return bet + winnings to player
        player.chips += hand.bet + payout;

        outcomes.push({
          playerId: player.id,
          handIndex: hi,
          outcome,
          payout,
          playerCards: hand.cards,
          dealerCards: s.dealerHand,
        });
      }
    }

    s.phase = 'complete';
    return { outcomes, finalState: s };
  }

  getPlayerView(state: BlackjackState, _playerId: string): BlackjackState {
    return {
      ...state,
      deck: [],
      dealerHand: state.dealerHoleHidden
        ? [state.dealerHand[0]!, { suit: 'spades', rank: '2' }] // placeholder for hole card
        : state.dealerHand,
    };
  }

  getSpectatorView(state: BlackjackState): Omit<BlackjackState, 'deck'> {
    const { deck: _deck, ...rest } = state;
    return {
      ...rest,
      dealerHand: rest.dealerHoleHidden ? [rest.dealerHand[0]!] : rest.dealerHand,
    };
  }
}

function advanceHand(state: BlackjackState, playerIdx: number): void {
  const player = state.players[playerIdx]!;
  // Check if this player has more hands (after split)
  if (player.activeHandIndex < player.hands.length - 1) {
    player.activeHandIndex++;
    return;
  }
  // Move to next player
  for (let i = playerIdx + 1; i < state.players.length; i++) {
    const next = state.players[i]!;
    if (next.hands.some(h => !h.done)) {
      state.currentPlayerIndex = i;
      return;
    }
  }
  // All players done — move to dealer phase
  state.phase = 'dealer';
}

function deepClone(state: BlackjackState): BlackjackState {
  return {
    ...state,
    players: state.players.map(p => ({
      ...p,
      hands: p.hands.map(h => ({ ...h, cards: [...h.cards] })),
    })),
    dealerHand: [...state.dealerHand],
    deck: [...state.deck],
  };
}

export { handValue as blackjackHandValue };
