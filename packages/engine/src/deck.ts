import type { Card, Rank, Suit } from './types.js';
import { SeededRNG } from './rng.js';

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[], rng: SeededRNG): Card[] {
  return rng.shuffle([...deck]);
}

export function freshShuffledDeck(rng: SeededRNG): Card[] {
  return shuffleDeck(createDeck(), rng);
}

/** Draw n cards from top of deck. Mutates the deck array. */
export function draw(deck: Card[], n: number): Card[] {
  if (deck.length < n) throw new Error(`Not enough cards: need ${n}, have ${deck.length}`);
  return deck.splice(0, n);
}

export const RANK_VALUES: Record<Rank, number> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6,
  '7': 7, '8': 8, '9': 9, '10': 10,
  J: 11, Q: 12, K: 13, A: 14,
};
