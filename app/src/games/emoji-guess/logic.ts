/*
 * Pure emoji-guess rules ported from Gaming/emoji-guess.js. No Phaser, no DOM:
 * reused by the scene, the level validator and unit tests.
 */

/** Hand-drawn 48x48 stroke pictograms from the legacy game (PIC). */
export const PICTOGRAMS: Readonly<Record<string, string>> = {
    sun: "<circle cx=\"24\" cy=\"24\" r=\"8\"/><path d=\"M24 8v5m0 22v5M8 24h5m22 0h5M12 12l3.5 3.5m17 17l3.5 3.5m0-24l-3.5 3.5m-17 17L12 36\"/>",
  flower: "<circle cx=\"24\" cy=\"24\" r=\"5\"/><circle cx=\"24\" cy=\"12\" r=\"5\"/><circle cx=\"35\" cy=\"20\" r=\"5\"/><circle cx=\"31\" cy=\"33\" r=\"5\"/><circle cx=\"17\" cy=\"33\" r=\"5\"/><circle cx=\"13\" cy=\"20\" r=\"5\"/>",
  snowflake: "<path d=\"M24 6v36M9 15l30 18M39 15L9 33\"/><path d=\"M19 9l5 5 5-5M19 39l5-5 5 5M8 20l6 4-6 4M40 20l-6 4 6 4\"/>",
  person: "<circle cx=\"24\" cy=\"13\" r=\"6\"/><path d=\"M14 40c0-8 4-13 10-13s10 5 10 13\"/>",
  raincloud: "<path d=\"M14 26a8 8 0 0 1 2-15.8A10 10 0 0 1 35 13a7 7 0 0 1 1 13z\"/><path d=\"M17 31l-2 6m8-6l-2 6m8-6l-2 6\"/>",
  arc: "<path d=\"M6 34a18 18 0 0 1 36 0\"/><path d=\"M13 34a11 11 0 0 1 22 0\"/><path d=\"M20 34a4 4 0 0 1 8 0\"/>",
  star: "<path d=\"M24 6l5.2 11.4 12.1 1.1-9.1 8.2 2.7 12L24 32.2 13.1 38.7l2.7-12-9.1-8.2 12.1-1.1z\"/>",
  fish: "<path d=\"M8 24c6-8 14-11 22-8l8-6-2 9 2 9-8-6c-8 3-16 0-22-8z\"/><circle cx=\"15\" cy=\"22\" r=\"1.4\"/>",
  drop: "<path d=\"M24 8s10 12 10 19a10 10 0 0 1-20 0C14 20 24 8 24 8z\"/>",
  falldown: "<path d=\"M24 8v24\"/><path d=\"M15 25l9 9 9-9\"/><path d=\"M12 42h24\"/>",
  earth: "<circle cx=\"24\" cy=\"24\" r=\"15\"/><ellipse cx=\"24\" cy=\"24\" rx=\"7\" ry=\"15\"/><path d=\"M9 24h30\"/>",
  crack: "<path d=\"M8 10l10 8-6 6 12 6-5 7 9 5\"/><path d=\"M4 24h6\"/>",
  bulb: "<path d=\"M24 8a10 10 0 0 1 6 18c-1.4 1-2 2.4-2 4h-8c0-1.6-.6-3-2-4a10 10 0 0 1 6-18z\"/><path d=\"M20 34h8m-7 4h6\"/>",
  house: "<path d=\"M8 22L24 8l16 14\"/><path d=\"M12 20v20h24V20\"/><path d=\"M20 40v-9h8v9\"/>",
  dunes: "<path d=\"M4 34c6-8 12-8 18-4s14 4 22-4\"/><path d=\"M4 40c7-6 13-6 19-2s13 2 21-4\"/>",
  castle: "<path d=\"M10 40V16l4 3 4-3 4 3 4-3 4 3 4-3 4 3v24z\"/><path d=\"M10 40h28\"/><path d=\"M20 40v-8h8v8\"/><path d=\"M14 22h4m12 0h4\"/>",
  key: "<circle cx=\"17\" cy=\"17\" r=\"7\"/><path d=\"M22 22l14 14m-5-1l4-4m-9 3l4-4\"/>",
  board: "<rect x=\"8\" y=\"12\" width=\"32\" height=\"24\" rx=\"3\"/><path d=\"M14 18h8m8 0h4M14 25h4m8 0h10M14 31h14\"/>",
  glasses: "<circle cx=\"14\" cy=\"26\" r=\"7\"/><circle cx=\"34\" cy=\"26\" r=\"7\"/><path d=\"M21 26c1.5-2 4.5-2 6 0M7 24L4 20m37 4l3-4\"/>",
  pine: "<path d=\"M24 6l8 11h-5l7 10h-5l6 9H13l6-9h-5l7-10h-5z\"/><path d=\"M24 36v6\"/>",
  apple: "<circle cx=\"24\" cy=\"28\" r=\"13\"/><path d=\"M24 15c1-5 5-7 8-7-1 5-4 7-8 7z\"/>",
  melon: "<path d=\"M6 28a18 18 0 0 0 36 0z\"/><path d=\"M11 28a13 13 0 0 0 26 0\"/><circle cx=\"19\" cy=\"32\" r=\"1.2\"/><circle cx=\"26\" cy=\"34\" r=\"1.2\"/><circle cx=\"30\" cy=\"30\" r=\"1.2\"/>",
  flame: "<path d=\"M24 6c2 7 10 10 10 19a10 10 0 0 1-20 0c0-5 3-7 5-11 1 3 3 4 5 4-2-4-2-8 0-12z\"/>",
  bug: "<ellipse cx=\"24\" cy=\"27\" rx=\"6\" ry=\"9\"/><path d=\"M18 20c-5-3-9-2-11 1 3 2 7 2 11 1m18-2c5-3 9-2 11 1-3 2-7 2-11 1\"/><path d=\"M20 36l-3 5m11-5l3 5M18 27h-5m16 0h5\"/>",
  moon: "<path d=\"M30 8a14 14 0 1 0 10 24A16 16 0 0 1 30 8z\"/>",
  ball: "<circle cx=\"24\" cy=\"24\" r=\"15\"/><path d=\"M9 24c8-6 22-6 30 0M24 9c-6 8-6 22 0 30\"/>",
  lightning: "<path d=\"M26 6L14 28h8l-4 14 16-24h-9z\"/>",
  sword: "<path d=\"M21 28V12l3-6 3 6v16\"/><path d=\"M15 28h18\"/><path d=\"M24 28v10\"/><circle cx=\"24\" cy=\"41\" r=\"2.5\"/>",
  shell: "<path d=\"M24 40C13 33 8 24 11 15a14 14 0 0 1 26 0c3 9-2 18-13 25z\"/><path d=\"M24 40V9M24 40L14 13M24 40l10-27\"/>",
  worm: "<path d=\"M8 34c4-8 8-8 12-2s8 6 12-2 6-8 8-4\"/><circle cx=\"38\" cy=\"25\" r=\"1.3\"/>",
  book: "<path d=\"M24 12c-4-3-10-4-16-3v26c6-1 12 0 16 3 4-3 10-4 16-3V9c-6-1-12 0-16 3z\"/><path d=\"M24 12v26\"/>",
  bed: "<path d=\"M6 14v24\"/><path d=\"M6 30h36v8\"/><path d=\"M20 30v-5h15a7 7 0 0 1 7 7\"/><circle cx=\"13\" cy=\"25\" r=\"3.5\"/>",
  bird: "<path d=\"M12 30c0-9 6-15 14-15 7 0 11 5 11 11 0 8-6 12-14 12H8l6-6z\"/><path d=\"M37 22l6 2-6 2\"/><circle cx=\"31\" cy=\"20\" r=\"1.3\"/><path d=\"M22 38v4m6-4v4\"/>",
  door: "<rect x=\"14\" y=\"8\" width=\"20\" height=\"32\" rx=\"2\"/><circle cx=\"29\" cy=\"25\" r=\"1.6\"/><path d=\"M10 40h28\"/>",
  bell: "<path d=\"M24 8c-7 0-11 5-11 12v8l-4 6h30l-4-6v-8c0-7-4-12-11-12z\"/><path d=\"M20 38a4 4 0 0 0 8 0\"/><path d=\"M24 5v3\"/>",
  ring: "<circle cx=\"24\" cy=\"28\" r=\"11\"/><path d=\"M18 12l6-6 6 6-6 7z\"/>",
  hole: "<ellipse cx=\"24\" cy=\"30\" rx=\"14\" ry=\"7\"/><ellipse cx=\"24\" cy=\"30\" rx=\"7\" ry=\"3.5\"/>",
  cup: "<path d=\"M10 16h24v12a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10z\"/><path d=\"M34 18h4a5 5 0 0 1 0 10h-4\"/>",
  cake: "<path d=\"M12 40V26h24v14\"/><path d=\"M8 40h32\"/><path d=\"M12 31c2 2.5 4 2.5 6 0s4-2.5 6 0 4 2.5 6 0 4-2.5 6 0\"/><path d=\"M24 22v-4\"/><circle cx=\"24\" cy=\"14\" r=\"2\"/>",
  pan: "<path d=\"M8 26h26v4a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z\"/><path d=\"M34 28h10\"/>",
  cone: "<path d=\"M24 8L34 36H14z\"/><path d=\"M10 40h28\"/><path d=\"M19 22h10\"/>",
  coat: "<path d=\"M18 8l6 4 6-4 8 6-4 8-2-2v20H16V20l-2 2-4-8z\"/><path d=\"M24 12v28\"/>",
  tent: "<path d=\"M24 10L6 38h36z\"/><path d=\"M24 18l8 20h-16z\"/>",
  bone: "<path d=\"M16 21c-6-4-12 2-8 7-4 5 2 11 8 7h16c6 4 12-2 8-7 4-5-2-11-8-7z\"/>",
  stone: "<path d=\"M14 38L6 28l6-12 14-6 12 8 4 12-8 8z\"/><path d=\"M12 16l10 8 16-6M22 24l-4 14\"/>",
  paper: "<path d=\"M14 6h14l8 8v28H14z\"/><path d=\"M28 6v8h8\"/><path d=\"M19 22h12M19 28h12M19 34h8\"/>",
  wave: "<path d=\"M8 36c0-14 10-24 22-24 8 0 12 6 12 11s-4 9-9 9c-4 0-7-3-7-7 0-3 2-5 5-5\"/><path d=\"M6 40h36\"/>",
  bowl: "<path d=\"M8 22h32c0 9-7 16-16 16S8 31 8 22z\"/><path d=\"M18 42h12\"/><path d=\"M24 38v4\"/>",
  wheel: "<circle cx=\"24\" cy=\"24\" r=\"15\"/><circle cx=\"24\" cy=\"24\" r=\"4\"/><path d=\"M24 9v11m0 8v11M9 24h11m8 0h11M13 13l8 8m6 6l8 8M35 13l-8 8m-6 6l-8 8\"/>",
  sail: "<path d=\"M22 6v30\"/><path d=\"M22 8c10 4 14 14 14 26H22\"/><path d=\"M22 14c-6 3-9 9-9 20h9\"/>",
  boat: "<path d=\"M8 30h32l-6 10H14z\"/><path d=\"M18 30v-8h12v8\"/><path d=\"M24 22v-6l6 2-6 2\"/>",
  horse: "<path d=\"M12 38V26l4-8 6-4 8 2 4 6 2 6v10\"/><path d=\"M16 38v4m8-4v4m8-4v4M30 16l4-4m-14 6l-4 2\"/><circle cx=\"33\" cy=\"20\" r=\"1.2\"/>",
  shoe: "<path d=\"M8 34h18l8-6 6 4v6H8z\"/><path d=\"M8 34v-8h14v8\"/>",
  hand: "<path d=\"M18 40V24m0 4V16m6 12V14m6 14V16m6 14V20m0 12V20c0-2 3-2 3 0v14c0 6-4 10-10 10h-4c-5 0-9-2-11-6l-4-8c-1-2 2-4 4-2l4 4\"/>",
  eye: "<path d=\"M4 24s7-12 20-12 20 12 20 12-7 12-20 12S4 24 4 24z\"/><circle cx=\"24\" cy=\"24\" r=\"6\"/><circle cx=\"24\" cy=\"24\" r=\"2.5\"/>",
  clock: "<circle cx=\"24\" cy=\"24\" r=\"15\"/><path d=\"M24 14v10l7 4\"/>",
  bag: "<path d=\"M10 18h28v22H10z\"/><path d=\"M17 18v-4a7 7 0 0 1 14 0v4\"/><path d=\"M10 24h28\"/>",
  box: "<path d=\"M8 16l16-8 16 8v16l-16 8-16-8z\"/><path d=\"M8 16l16 8 16-8M24 24v16\"/>",
  brush: "<path d=\"M34 8l6 6-16 16-8 2 2-8z\"/><path d=\"M18 30c-3 0-6 2-6 6 4 0 8-1 10-4\"/>",
  corn: "<path d=\"M18 10c4 0 8 4 8 14s-4 14-8 14-8-4-8-14 4-14 8-14z\"/><path d=\"M26 14c4 2 8 2 12 0-2 6-6 10-12 12\"/>",
  hat: "<path d=\"M8 34h32\"/><path d=\"M14 34V20a10 10 0 0 1 20 0v14\"/><path d=\"M12 26h24\"/>",
  drum: "<ellipse cx=\"24\" cy=\"16\" rx=\"12\" ry=\"5\"/><path d=\"M12 16v16c0 3 5 5 12 5s12-2 12-5V16\"/><path d=\"M12 22l12 10 12-10\"/>",
  heart: "<path d=\"M24 40S8 30 8 20a8 8 0 0 1 16-2 8 8 0 0 1 16 2c0 10-16 20-16 20z\"/>",
  crown: "<path d=\"M8 36l4-20 8 8 4-12 4 12 8-8 4 20z\"/><path d=\"M8 36h32v4H8z\"/>",
  note: "<path d=\"M16 10h20v24\"/><path d=\"M16 34a5 4 0 1 0 0 .1zM36 30a5 4 0 1 0 0 .1z\"/><path d=\"M16 18h20\"/>",
  foot: "<path d=\"M18 8c4 0 7 3 7 7v4l7 8c2 3 2 7-1 10-3 3-8 4-12 2l-5-3c-3-2-4-6-2-9l6-9v-3c0-4 0-7 0-7z\"/><circle cx=\"20\" cy=\"10\" r=\"1.5\"/>",
  back: "<path d=\"M14 8v32\"/><path d=\"M34 16L14 24l20 8\"/>",
  mail: "<rect x=\"6\" y=\"12\" width=\"36\" height=\"24\" rx=\"3\"/><path d=\"M6 15l18 13 18-13\"/>",
  tooth: "<path d=\"M12 18c0-8 5-10 12-10s12 2 12 10c0 6-2 8-3 14-1 5-2 8-4 8s-3-4-5-4-3 4-5 4-3-3-4-8c-1-6-3-8-3-14z\"/>",
  cow: "<path d=\"M10 30V20l4-6h20l4 6v10\"/><path d=\"M14 30v8m20-8v8M10 24h-4m32 0h4\"/><ellipse cx=\"24\" cy=\"30\" rx=\"7\" ry=\"5\"/><circle cx=\"21\" cy=\"29\" r=\"1\"/><circle cx=\"27\" cy=\"29\" r=\"1\"/>",
};

/** Guesses per card (legacy TRIES). */
export const TRIES = 5;
/** Hints per card (legacy HINTS). */
export const HINTS = 2;
/** Legacy answer input maxlength. */
export const MAX_TYPED = 24;

/** A single emoji-guess card. Plain serialisable data. */
export interface EmojiGuessCard {
  word: string;
  pics: readonly [string, string];
  cat: string;
  question: string;
  options: readonly string[];
  answer: string;
  explanation: string;
}

export function normalizeGuess(value: string): string {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function hasPictogram(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(PICTOGRAMS, key);
}

/**
 * Legacy solvability rule: both icons exist, the answer is a reasonable a-z
 * word, and at least one hint can reveal a letter (3+ distinct letters).
 */
export function isSolvable(card: EmojiGuessCard): boolean {
  return (
    Array.isArray(card.pics) &&
    card.pics.length === 2 &&
    card.pics.every((key) => hasPictogram(key)) &&
    /^[a-z]{4,14}$/.test(card.word) &&
    new Set(card.word).size >= 3
  );
}

/** Legacy mulberry32-style RNG: same seed, same sequence. */
export function createSeededRandom(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle driven by the seeded RNG (legacy shuffleSeeded). */
export function shuffleSeeded<T>(values: readonly T[], seed: number): T[] {
  const result = values.slice();
  const random = createSeededRandom(seed);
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

export function uniqueLetters(word: string): string[] {
  return [...new Set(word)];
}

export function hiddenLetters(word: string, revealed: readonly string[]): string[] {
  const shown = new Set(revealed);
  return uniqueLetters(word).filter((letter) => !shown.has(letter));
}

/** Picks a hidden letter with the seeded RNG so hints stay reproducible. */
export function revealLetter(word: string, revealed: readonly string[], seed: number): string | null {
  const hidden = hiddenLetters(word, revealed);
  if (hidden.length === 0) return null;
  const random = createSeededRandom(seed);
  return hidden[Math.floor(random() * hidden.length)] ?? null;
}

/** Per-character mask used by the board: revealed letters show, the rest stay blank. */
export function maskWord(word: string, revealed: readonly string[]): string[] {
  const shown = new Set(revealed);
  return word.split("").map((letter) => (shown.has(letter) ? letter : ""));
}
