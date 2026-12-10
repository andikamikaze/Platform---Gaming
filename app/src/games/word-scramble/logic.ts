/*
 * Pure Word Scramble rules ported from Gaming/word-scramble.js.
 * No Phaser, no DOM: shared by the session, the level campaign and tests.
 */

/** Wrong submissions needed before the clue hint unlocks. */
export const WRONG_FOR_HINT = 2;
/** How long the answer stays on screen after a solve/fail before the result. */
export const REVEAL_MS = 1200;

/** Legacy mulberry32-style RNG: same seed, same sequence. */
export function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle driven by a supplied RNG (legacy shuffle). */
export function shuffle<T>(values: readonly T[], random: () => number): T[] {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/**
 * Legacy scramble: shuffle up to 80 times so the grid never equals the word,
 * then fall back to rotations and finally the reversed letters.
 */
export function scrambleWord(word: string, random: () => number): string {
  const letters = word.split("");
  for (let guard = 0; guard < 80; guard += 1) {
    const out = shuffle(letters, random).join("");
    if (out !== word) return out;
  }
  for (let k = 1; k < word.length; k += 1) {
    const out = word.slice(k) + word.slice(0, k);
    if (out !== word) return out;
  }
  return letters.reverse().join("");
}

/** Legacy round score: 100 base points plus up to 60 for the time left. */
export function roundScore(msLeft: number, timeLimit: number): number {
  const base = 100;
  const sec = Math.max(0, Math.floor(msLeft / 1000));
  const maxSec = Math.max(1, Math.floor(timeLimit / 1000));
  return base + Math.floor((sec * 60) / maxSec);
}

/** Uppercase A-Z only, like the legacy `clean` helper. */
export function cleanWord(value: string): string {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

/** True when both strings use exactly the same letters (each once). */
export function isAnagram(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return [...a].sort().join("") === [...b].sort().join("");
}
