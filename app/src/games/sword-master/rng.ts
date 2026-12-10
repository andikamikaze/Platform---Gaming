/*
 * Seeded randomness for Sword Master. Level data and the endless generator
 * must never call Math.random(); both this module and the generator use the
 * same tiny mulberry32 implementation as the legacy game.
 */

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates on a copy; the legacy deckbuilder shuffled the same way. */
export function shuffle<T>(items: readonly T[], rnd: RandomFn): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

export function pick<T>(items: readonly T[], rnd: RandomFn): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rnd() * items.length)];
}
