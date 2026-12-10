/*
 * Word Guess (hangman) rules. Pure functions only: no Phaser, no DOM.
 * Ported from Gaming/word-guess.js so the legacy behaviour stays identical.
 */

/** Wrong guesses allowed per level. */
export const LIVES = 6;
/** Misses needed before the hint unlocks. */
export const HINT_AT = 2;
/** Bonus points for finishing a word. */
export const SOLVE_BONUS = 2;
/** Letter order used by the solver when picking its next guess. */
export const FREQUENCY_ORDER = "ETAOINSHRDLUCMFYWGPBVKXQJZ";

/** A dictionary entry: the answer plus its clue and category. */
export interface WordRecord {
  word: string;
  hint: string;
  category: string;
}

export interface GuessResult {
  wrong: boolean;
  solved: boolean;
  guessed: string[];
}

/** Difficulty tier used by the endless generator. */
export function tierOf(word: string): 1 | 2 | 3 {
  if (word.length <= 5) return 1;
  if (word.length === 6) return 2;
  return 3;
}

/** Legacy seeded RNG (mulberry32 variant); deterministic across runs. */
export function createRng(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = items.slice();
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

const solveCache = new WeakMap<readonly WordRecord[], Map<string, boolean>>();

function cacheFor(bank: readonly WordRecord[]): Map<string, boolean> {
  let cache = solveCache.get(bank);
  if (!cache) {
    cache = new Map();
    solveCache.set(bank, cache);
  }
  return cache;
}

/**
 * Legacy fairness check: greedily guesses the most common letter among the
 * still-possible dictionary words and fails when it would exceed `attempts`
 * wrong guesses. Cached per dictionary instance.
 */
export function isSolvable(word: string, bank: readonly WordRecord[], attempts: number = LIVES): boolean {
  const cache = cacheFor(bank);
  const key = `${word}|${attempts}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const correct = new Set<string>();
  const wrong = new Set<string>();
  const done = (): boolean => [...word].every((ch) => correct.has(ch));
  const maxWrong = Math.max(1, attempts);
  let guard = 0;

  while (!done() && wrong.size < maxWrong && guard < 40) {
    guard += 1;
    const candidates = bank
      .filter((record) => {
        if (record.word.length !== word.length) return false;
        for (let i = 0; i < record.word.length; i += 1) {
          const ch = record.word.charAt(i);
          if (correct.has(word.charAt(i))) {
            if (ch !== word.charAt(i)) return false;
          } else if (correct.has(ch) || wrong.has(ch)) {
            return false;
          }
        }
        return true;
      })
      .map((record) => record.word);

    const pool = candidates.length > 0 ? candidates : [word];
    const counts = new Map<string, number>();
    for (const candidate of pool) {
      for (const ch of new Set(candidate)) {
        if (correct.has(ch) || wrong.has(ch)) continue;
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
      }
    }

    let best: string | null = null;
    let bestCount = -1;
    for (const ch of FREQUENCY_ORDER) {
      const count = counts.get(ch) ?? 0;
      if (count > 0 && count > bestCount) {
        best = ch;
        bestCount = count;
      }
    }
    if (!best) break;
    if (word.includes(best)) correct.add(best);
    else wrong.add(best);
  }

  const ok = done();
  cache.set(key, ok);
  return ok;
}

/** "_ O O _" for "MOON" with guessed ["O"]. */
export function maskWord(word: string, guessed: readonly string[]): string {
  return [...word].map((ch) => (guessed.includes(ch) ? ch : "_")).join("");
}

/** Applies one letter guess without mutating the input. */
export function applyGuess(word: string, guessed: readonly string[], letter: string): GuessResult {
  if (!word.includes(letter)) {
    return { wrong: true, solved: false, guessed: guessed.slice() };
  }
  const next = guessed.includes(letter) ? guessed.slice() : [...guessed, letter];
  const solved = [...word].every((ch) => next.includes(ch));
  return { wrong: false, solved, guessed: next };
}

/** How many times `letter` appears in `word`. */
export function countHits(word: string, letter: string): number {
  let hits = 0;
  for (const ch of word) if (ch === letter) hits += 1;
  return hits;
}

/** Clamps a level number to the supported range. */
export function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(9999, Math.floor(value)));
}
