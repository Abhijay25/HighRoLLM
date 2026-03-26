import { RANK_VALUES } from './deck.js';
import type { Card, HandResult, HandRank } from './types.js';

const HAND_RANK_VALUE: Record<HandRank, number> = {
  'high-card': 1,
  'one-pair': 2,
  'two-pair': 3,
  'three-of-a-kind': 4,
  straight: 5,
  flush: 6,
  'full-house': 7,
  'four-of-a-kind': 8,
  'straight-flush': 9,
  'royal-flush': 10,
};

/** Evaluate the best 5-card hand from 5-7 cards (Texas Hold'em). */
export function evaluateHand(cards: Card[]): HandResult {
  if (cards.length < 5) throw new Error('Need at least 5 cards');

  let best: HandResult | null = null;

  for (const combo of combinations(cards, 5)) {
    const result = evaluate5(combo);
    if (!best || result.value > best.value) best = result;
  }

  return best!;
}

/** Compare two hands: positive = a wins, negative = b wins, 0 = tie */
export function compareHands(a: HandResult, b: HandResult): number {
  return a.value - b.value;
}

// ── Internal ─────────────────────────────────────────────────────────────────

function evaluate5(cards: Card[]): HandResult {
  const sorted = [...cards].sort((a, b) => RANK_VALUES[b.rank] - RANK_VALUES[a.rank]);
  const vals = sorted.map((c) => RANK_VALUES[c.rank]);
  const suits = sorted.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);
  const isStraight = checkStraight(vals);
  const groups = groupByRank(vals);

  if (isFlush && isStraight) {
    const isRoyal = vals[0] === 14 && vals[4] === 10;
    const rank: HandRank = isRoyal ? 'royal-flush' : 'straight-flush';
    return { rank, value: encodeValue(HAND_RANK_VALUE[rank], vals), cards: sorted, description: rank };
  }
  if (groups[0]![0] === 4) {
    return makeResult('four-of-a-kind', vals, sorted, groups);
  }
  if (groups[0]![0] === 3 && groups[1]?.[0] === 2) {
    return makeResult('full-house', vals, sorted, groups);
  }
  if (isFlush) {
    return makeResult('flush', vals, sorted, groups);
  }
  if (isStraight) {
    return makeResult('straight', vals, sorted, groups);
  }
  if (groups[0]![0] === 3) {
    return makeResult('three-of-a-kind', vals, sorted, groups);
  }
  if (groups[0]![0] === 2 && groups[1]?.[0] === 2) {
    return makeResult('two-pair', vals, sorted, groups);
  }
  if (groups[0]![0] === 2) {
    return makeResult('one-pair', vals, sorted, groups);
  }
  return makeResult('high-card', vals, sorted, groups);
}

function makeResult(
  rank: HandRank,
  vals: number[],
  cards: Card[],
  _groups: [number, number][],
): HandResult {
  return {
    rank,
    value: encodeValue(HAND_RANK_VALUE[rank], vals),
    cards,
    description: rank,
  };
}

/** Encodes hand rank and card values into a single comparable number */
function encodeValue(rankVal: number, vals: number[]): number {
  // Pack: rankVal * 15^5 + v0*15^4 + v1*15^3 + v2*15^2 + v3*15 + v4
  let result = rankVal * 15 ** 5;
  for (let i = 0; i < 5; i++) {
    result += (vals[i] ?? 0) * 15 ** (4 - i);
  }
  return result;
}

function checkStraight(vals: number[]): boolean {
  // Normal straight
  if (vals.every((v, i) => i === 0 || v === vals[i - 1]! - 1)) return true;
  // Wheel: A-2-3-4-5
  const isWheel =
    vals[0] === 14 && vals[1] === 5 && vals[2] === 4 && vals[3] === 3 && vals[4] === 2;
  return isWheel;
}

/** Returns groups sorted by count desc, then value desc: [[count, value], ...] */
function groupByRank(vals: number[]): [number, number][] {
  const counts = new Map<number, number>();
  for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()]
    .map(([v, c]): [number, number] => [c, v])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
}

function* combinations<T>(arr: T[], k: number): Generator<T[]> {
  if (k === 0) { yield []; return; }
  for (let i = 0; i <= arr.length - k; i++) {
    for (const rest of combinations(arr.slice(i + 1), k - 1)) {
      yield [arr[i]!, ...rest];
    }
  }
}
