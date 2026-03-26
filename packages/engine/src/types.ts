export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';

export interface Card {
  suit: Suit;
  rank: Rank;
}

export type GameType = 'poker' | 'blackjack' | 'roulette' | 'slots' | 'craps' | 'baccarat';

export type GamePhase =
  | 'waiting'
  | 'dealing'
  | 'betting'
  | 'preflop'
  | 'flop'
  | 'turn'
  | 'river'
  | 'showdown'
  | 'resolving'
  | 'complete';

export interface Player {
  id: string;
  name: string;
  chips: number;
  isBot: boolean;
}

// ── Poker ────────────────────────────────────────────────────────────────────

export type PokerActionType = 'fold' | 'check' | 'call' | 'raise' | 'all-in';

export interface PokerAction {
  type: PokerActionType;
  amount?: number;
}

export type HandRank =
  | 'high-card'
  | 'one-pair'
  | 'two-pair'
  | 'three-of-a-kind'
  | 'straight'
  | 'flush'
  | 'full-house'
  | 'four-of-a-kind'
  | 'straight-flush'
  | 'royal-flush';

export interface HandResult {
  rank: HandRank;
  value: number; // numeric for comparison
  cards: Card[]; // best 5 cards
  description: string;
}

export interface PokerPlayerState {
  id: string;
  chips: number;
  holeCards: Card[]; // empty array when hidden
  currentBet: number;
  totalBetThisRound: number;
  folded: boolean;
  allIn: boolean;
  seatIndex: number;
}

export interface Pot {
  amount: number;
  eligiblePlayerIds: string[];
}

export interface PokerState {
  phase: GamePhase;
  players: PokerPlayerState[];
  communityCards: Card[];
  pots: Pot[];
  currentPlayerIndex: number;
  dealerIndex: number;
  smallBlindIndex: number;
  bigBlindIndex: number;
  smallBlind: number;
  bigBlind: number;
  minRaise: number;
  deck: Card[];
  roundNumber: number;
  lastAction?: { playerId: string; action: PokerAction };
}

export interface PokerResult {
  winners: Array<{
    playerId: string;
    potAmount: number;
    hand?: HandResult;
  }>;
  playerHands: Array<{
    playerId: string;
    hand: HandResult;
  }>;
  finalState: PokerState;
}

// ── Spectator / Player Views ─────────────────────────────────────────────────

export interface PokerPlayerView extends Omit<PokerState, 'deck'> {
  viewingPlayerId: string;
  // holeCards only visible for viewingPlayerId; others have empty arrays
}

export interface PokerSpectatorView extends Omit<PokerState, 'deck'> {
  // holeCards always empty unless showdown
}

// ── Game Engine interface ────────────────────────────────────────────────────

export interface GameEngine<TState, TAction, TResult> {
  initialize(players: Player[], seed: number): TState;
  getValidActions(state: TState, playerId: string): TAction[];
  applyAction(state: TState, playerId: string, action: TAction): TState;
  isRoundComplete(state: TState): boolean;
  resolveRound(state: TState): TResult;
  getPlayerView(state: TState, playerId: string): unknown;
  getSpectatorView(state: TState): unknown;
}
