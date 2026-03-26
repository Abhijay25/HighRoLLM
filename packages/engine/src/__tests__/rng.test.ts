import { describe, it, expect } from 'vitest';
import { SeededRNG } from '../rng.js';

describe('SeededRNG', () => {
  it('produces the same sequence for the same seed', () => {
    const a = new SeededRNG(42);
    const b = new SeededRNG(42);
    for (let i = 0; i < 100; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  it('produces different sequences for different seeds', () => {
    const a = new SeededRNG(1);
    const b = new SeededRNG(2);
    const results: boolean[] = [];
    for (let i = 0; i < 20; i++) {
      results.push(a.next() !== b.next());
    }
    expect(results.some(Boolean)).toBe(true);
  });

  it('shuffle returns all original elements', () => {
    const rng = new SeededRNG(99);
    const arr = [1, 2, 3, 4, 5];
    const shuffled = rng.shuffle([...arr]);
    expect(shuffled.sort()).toEqual(arr.sort());
  });
});
