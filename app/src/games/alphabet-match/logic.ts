/*
 * Pure Alphabet Match rules ported from Gaming/alphabet-match.js. No Phaser,
 * no DOM: reused by the scene, the campaign validator and unit tests.
 *
 * Rules: pick a letter, then its picture. Correct = +1 point. Wrong = one
 * miss, pick another letter. Matching every pair clears the level.
 */

export const LETTER_WORDS = {
  A: "apple",
  B: "ball",
  C: "cat",
  D: "dog",
  E: "egg",
  F: "fish",
  G: "gift",
  H: "hat",
  I: "icecream",
  J: "juice",
  K: "key",
  L: "lemon",
  M: "moon",
  N: "nest",
  O: "orange",
  P: "pig",
  Q: "queen",
  R: "ring",
  S: "sun",
  T: "tree",
  U: "umbrella",
  V: "violin",
  W: "water",
  X: "xylophone",
  Y: "yoyo",
  Z: "zebra",
} as const;

export type Letter = keyof typeof LETTER_WORDS;

export const ALL_LETTERS = Object.keys(LETTER_WORDS) as Letter[];

/** Display names for the picture tiles (legacy LABEL map). */
export const PICTURE_LABEL: Record<string, string> = {
  apple: "Apple",
  ball: "Ball",
  cat: "Cat",
  dog: "Dog",
  egg: "Egg",
  fish: "Fish",
  gift: "Gift",
  hat: "Hat",
  icecream: "Ice cream",
  juice: "Juice",
  key: "Key",
  lemon: "Lemon",
  moon: "Moon",
  nest: "Nest",
  orange: "Orange",
  pig: "Pig",
  queen: "Queen",
  ring: "Ring",
  sun: "Sun",
  tree: "Tree",
  umbrella: "Umbrella",
  violin: "Violin",
  water: "Water",
  xylophone: "Xylophone",
  yoyo: "Yo-yo",
  zebra: "Zebra",
};

const WORD_LETTER = new Map<string, Letter>(
  ALL_LETTERS.map((letter) => [LETTER_WORDS[letter], letter]),
);

/** Handcrafted levels before the endless generator. */
export const CAMPAIGN_LEVELS = 100;
/** Largest set the endless generator produces (legacy cap). */
export const MAX_PAIRS = 12;
/** Highest reachable level; endless has no natural cap. */
export const MAX_LEVEL = 9999;

/** One curated set of letter-picture pairs. Plain serialisable data. */
export interface AlphabetMatchLevel {
  /** Letters shown on the left, in order. Each has exactly one matching picture. */
  letters: string;
  /** True for generated endless levels (101+). */
  endless?: boolean;
}

export function isLetter(value: string): value is Letter {
  return ALL_LETTERS.includes(value as Letter);
}

export function wordFor(letter: Letter): string {
  return LETTER_WORDS[letter];
}

export function letterForWord(word: string): Letter | null {
  return WORD_LETTER.get(word) ?? null;
}

export function labelForWord(word: string): string {
  return PICTURE_LABEL[word] ?? word;
}

/** Raw characters of a level, including anything invalid. */
export function rawLetters(level: AlphabetMatchLevel): string[] {
  return [...level.letters];
}

/** Valid letters of a level, in board order. */
export function levelLetters(level: AlphabetMatchLevel): Letter[] {
  return rawLetters(level).filter(isLetter);
}

/** Picture words belonging to a level, in letter order. */
export function pictureWords(level: AlphabetMatchLevel): string[] {
  return levelLetters(level).map(wordFor);
}

/** Legacy mulberry32-style RNG, deterministic across runs. */
export function seededRandom(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pickN<T>(values: readonly T[], count: number, random: () => number): T[] {
  const pool = values.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = pool[i];
    const b = pool[j];
    if (a === undefined || b === undefined) continue;
    pool[i] = b;
    pool[j] = a;
  }
  return pool.slice(0, Math.max(1, Math.min(count, pool.length)));
}

function shuffleWith<T>(values: readonly T[], random: () => number): T[] {
  const pool = values.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = pool[i];
    const b = pool[j];
    if (a === undefined || b === undefined) continue;
    pool[i] = b;
    pool[j] = a;
  }
  return pool;
}

/**
 * Picture display order for a level. The legacy game shuffled with
 * Math.random() on every render; the migration seeds the same Fisher-Yates
 * shuffle by level number so a level always looks the same.
 */
export function pictureOrder(level: AlphabetMatchLevel, seed: number): string[] {
  return shuffleWith(pictureWords(level), seededRandom(seed * 2654435761 + 0x9e3779b9));
}

/**
 * Endless generator for 101+, ported from the legacy generateEndlessLevel():
 * a seeded pick of 6-12 letters that grows with the level number.
 */
export function generateEndlessLevel(levelNum: number): AlphabetMatchLevel {
  const number = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number.isFinite(levelNum) ? levelNum : CAMPAIGN_LEVELS + 1));
  const random = seededRandom((number * 2654435761) ^ 0xa53c9e);
  const base = 6 + ((number - 101) % 5);
  const bonus = (number - 101) % 7 === 0 ? 1 : 0;
  const count = Math.min(MAX_PAIRS, base + bonus);
  const letters = pickN(ALL_LETTERS, count, random).sort().join("");
  return { letters, endless: true };
}

/** Human-readable structural problems; empty when the level is playable. */
export function levelProblems(level: AlphabetMatchLevel): string[] {
  const problems: string[] = [];
  const raw = rawLetters(level);

  if (raw.length < 1 || raw.length > MAX_PAIRS) {
    problems.push(`Expected 1-${MAX_PAIRS} letters, got ${raw.length}.`);
  }
  const unknown = raw.filter((entry) => !isLetter(entry));
  if (unknown.length > 0) {
    problems.push(`Unknown letters: ${unknown.join(", ")}.`);
  }
  if (new Set(raw).size !== raw.length) {
    problems.push("Letters must be unique.");
  }
  if (level.endless !== undefined && typeof level.endless !== "boolean") {
    problems.push("The endless flag must be a boolean.");
  }

  return problems;
}

export function isValidLevel(level: AlphabetMatchLevel): boolean {
  return levelProblems(level).length === 0;
}

/**
 * Number of ways to pair every letter with a picture whose word starts with
 * it, capped at `limit`. Valid levels have exactly one solution because every
 * letter owns a single word.
 */
export function solutionCount(level: AlphabetMatchLevel, limit = 2): number {
  const letters = levelLetters(level);
  const words = letters.map(wordFor);
  const used = new Array<boolean>(words.length).fill(false);
  let count = 0;

  const assign = (position: number): void => {
    if (count >= limit) return;
    if (position >= letters.length) {
      count += 1;
      return;
    }
    const letter = letters[position];
    if (!letter) return;
    for (let index = 0; index < words.length; index += 1) {
      if (used[index]) continue;
      const word = words[index];
      if (!word || letterForWord(word) !== letter) continue;
      used[index] = true;
      assign(position + 1);
      used[index] = false;
      if (count >= limit) return;
    }
  };

  assign(0);
  return count;
}

export function isSolvable(level: AlphabetMatchLevel): boolean {
  return solutionCount(level, 1) === 1;
}

/** Difficulty curve for the audit page: grows with the number of pairs. */
export function difficultyFor(level: AlphabetMatchLevel): number {
  const pairs = levelLetters(level).length;
  if (pairs <= 1) return 1;
  if (pairs <= 4) return Math.max(1, pairs - 1);
  if (pairs === 5) return 4;
  if (pairs === 6) return 6;
  if (pairs === 7) return 8;
  return 10;
}
