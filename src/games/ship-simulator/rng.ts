/*
 * Deterministic random streams for Ship Simulator. The world, the contract
 * board and the weather all derive from seeds through these helpers, so a
 * reload always rebuilds the same archipelago and the same offers.
 */

/** Legacy mulberry32 stream: fast, tiny and stable across runs. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Folds any list of integers into one stable 32-bit seed. */
export function hashSeed(...values: number[]): number {
  let hash = 0x9e3779b9;
  for (const value of values) {
    hash = (hash ^ (Math.floor(value) | 0)) >>> 0;
    hash = Math.imul(hash, 0x85ebca6b) >>> 0;
    hash = (hash ^ (hash >>> 13)) >>> 0;
  }
  return hash >>> 0;
}

/** Stable 0..1 value for an integer pair, used by the weather noise. */
export function hashUnit(a: number, b: number): number {
  return mulberry32(hashSeed(a, b))();
}
