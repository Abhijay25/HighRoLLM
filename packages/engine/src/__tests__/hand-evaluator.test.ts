import { describe, it, expect } from 'vitest';
import { evaluateHand, compareHands } from '../hand-evaluator.js';
import type { Card } from '../types.js';

function c(rank: string, suit: string): Card {
  return { rank, suit } as Card;
}

describe('evaluateHand', () => {
  it('detects royal flush', () => {
    const cards = [c('A', 'spades'), c('K', 'spades'), c('Q', 'spades'), c('J', 'spades'), c('10', 'spades')];
    expect(evaluateHand(cards).rank).toBe('royal-flush');
  });

  it('detects straight flush', () => {
    const cards = [c('9', 'hearts'), c('8', 'hearts'), c('7', 'hearts'), c('6', 'hearts'), c('5', 'hearts')];
    expect(evaluateHand(cards).rank).toBe('straight-flush');
  });

  it('detects four of a kind', () => {
    const cards = [c('A', 'spades'), c('A', 'hearts'), c('A', 'diamonds'), c('A', 'clubs'), c('K', 'spades')];
    expect(evaluateHand(cards).rank).toBe('four-of-a-kind');
  });

  it('detects full house', () => {
    const cards = [c('K', 'spades'), c('K', 'hearts'), c('K', 'diamonds'), c('Q', 'clubs'), c('Q', 'spades')];
    expect(evaluateHand(cards).rank).toBe('full-house');
  });

  it('detects flush', () => {
    const cards = [c('A', 'clubs'), c('9', 'clubs'), c('7', 'clubs'), c('5', 'clubs'), c('2', 'clubs')];
    expect(evaluateHand(cards).rank).toBe('flush');
  });

  it('detects straight', () => {
    const cards = [c('7', 'spades'), c('6', 'hearts'), c('5', 'diamonds'), c('4', 'clubs'), c('3', 'spades')];
    expect(evaluateHand(cards).rank).toBe('straight');
  });

  it('detects wheel straight (A-2-3-4-5)', () => {
    const cards = [c('A', 'spades'), c('2', 'hearts'), c('3', 'diamonds'), c('4', 'clubs'), c('5', 'spades')];
    expect(evaluateHand(cards).rank).toBe('straight');
  });

  it('detects three of a kind', () => {
    const cards = [c('Q', 'spades'), c('Q', 'hearts'), c('Q', 'diamonds'), c('K', 'clubs'), c('2', 'spades')];
    expect(evaluateHand(cards).rank).toBe('three-of-a-kind');
  });

  it('detects two pair', () => {
    const cards = [c('J', 'spades'), c('J', 'hearts'), c('9', 'diamonds'), c('9', 'clubs'), c('K', 'spades')];
    expect(evaluateHand(cards).rank).toBe('two-pair');
  });

  it('detects one pair', () => {
    const cards = [c('A', 'spades'), c('A', 'hearts'), c('K', 'diamonds'), c('Q', 'clubs'), c('J', 'spades')];
    expect(evaluateHand(cards).rank).toBe('one-pair');
  });

  it('detects high card', () => {
    const cards = [c('A', 'spades'), c('K', 'hearts'), c('Q', 'diamonds'), c('J', 'clubs'), c('9', 'spades')];
    expect(evaluateHand(cards).rank).toBe('high-card');
  });

  it('picks the best 5 from 7 cards', () => {
    // AA + community KKK + 2 blanks → full house
    const cards = [
      c('A', 'spades'), c('A', 'hearts'),
      c('K', 'diamonds'), c('K', 'clubs'), c('K', 'spades'),
      c('2', 'hearts'), c('3', 'diamonds'),
    ];
    expect(evaluateHand(cards).rank).toBe('full-house');
  });

  it('rank comparison works', () => {
    const flush = evaluateHand([c('A', 'clubs'), c('9', 'clubs'), c('7', 'clubs'), c('5', 'clubs'), c('2', 'clubs')]);
    const straight = evaluateHand([c('7', 'spades'), c('6', 'hearts'), c('5', 'diamonds'), c('4', 'clubs'), c('3', 'spades')]);
    expect(compareHands(flush, straight)).toBeGreaterThan(0);
  });
});
