/*
 * Vendored English word list for Scrabble.
 *
 * Built once from the public enable1 list (github.com/dolph/dictionary),
 * filtered to lowercase a-z with length 2-15, deduplicated, in source order.
 * This is the game's house dictionary: auto-validation accepts exactly the
 * words in this file (the official TWL/CSW lists are licensed separately
 * and are not bundled). It lives with this game - loaded only when the
 * Scrabble chunk loads - following the same per-game data convention as
 * word-finder/dictionary.txt.
 */
import dictionaryText from "./dictionary.txt?raw";

export const DICTIONARY: readonly string[] = dictionaryText
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => /^[a-z]{2,15}$/.test(line));

const WORD_SET = new Set(DICTIONARY);

export function isDictionaryWord(word: string): boolean {
  return WORD_SET.has(word.toLowerCase());
}

const BY_LENGTH = new Map<number, string[]>();
for (const word of DICTIONARY) {
  const list = BY_LENGTH.get(word.length) ?? [];
  list.push(word);
  BY_LENGTH.set(word.length, list);
}

export function wordsOfLength(length: number): readonly string[] {
  return BY_LENGTH.get(length) ?? [];
}

/** Lazy index: `${length}|${position}|${letter}` -> words with that letter there. */
let patternIndex: Map<string, string[]> | null = null;

function buildPatternIndex(): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const word of DICTIONARY) {
    for (let pos = 0; pos < word.length; pos += 1) {
      const key = `${word.length}|${pos}|${word[pos]}`;
      const list = index.get(key) ?? [];
      list.push(word);
      index.set(key, list);
    }
  }
  return index;
}

/**
 * Candidate words matching every fixed letter, drawn from the smallest
 * indexed bucket so move generation stays fast on a 168K-word list.
 */
export function candidatesForPattern(
  length: number,
  fixed: ReadonlyMap<number, string>,
): readonly string[] {
  if (fixed.size === 0) return wordsOfLength(length);
  patternIndex ??= buildPatternIndex();
  let best: readonly string[] | null = null;
  for (const [pos, letter] of fixed) {
    const bucket = patternIndex.get(`${length}|${pos}|${letter}`) ?? [];
    if (best === null || bucket.length < best.length) best = bucket;
    if (best.length === 0) break;
  }
  if (best === null) return wordsOfLength(length);
  if (fixed.size === 1) return best;
  return best.filter((word) => {
    for (const [pos, letter] of fixed) {
      if (word[pos] !== letter) return false;
    }
    return true;
  });
}
