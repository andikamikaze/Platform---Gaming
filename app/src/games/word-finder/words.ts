/*
 * Vendored English dictionary for Word Finder.
 *
 * Built once from public word lists (github.com/dolph/dictionary: the 25k
 * "popular" list cross-checked against "enable1"), filtered to lowercase a-z,
 * length 3-10, with proper nouns and offensive words removed, and ordered by
 * English frequency (most common first) from the en_50k subtitle list.
 * Every target word in levels.ts comes from this same file.
 *
 * The anagram index below powers the wheel rules: a word is buildable from a
 * wheel when its sorted letters are a sub-multiset of the wheel letters.
 */
import dictionaryText from "./dictionary.txt?raw";

export function sortedLetters(word: string): string {
  return [...word].sort().join("");
}

export const DICTIONARY: readonly string[] = dictionaryText
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => /^[a-z]{3,10}$/.test(line));

const RANKS = new Map<string, number>();
for (const [index, word] of DICTIONARY.entries()) RANKS.set(word, index);

const ANAGRAMS = new Map<string, string[]>();
for (const word of DICTIONARY) {
  const key = sortedLetters(word);
  const list = ANAGRAMS.get(key);
  if (list) list.push(word);
  else ANAGRAMS.set(key, [word]);
}

export function isDictionaryWord(word: string): boolean {
  return RANKS.has(word.toLowerCase());
}

/** Frequency rank: lower is more common; MAX_SAFE_INTEGER for unknown words. */
export function wordRank(word: string): number {
  return RANKS.get(word.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
}

/**
 * Every dictionary word that can be spelled from `letters` without reusing a
 * wheel letter more often than the wheel provides it.
 */
export function wordsFromLetters(letters: string): string[] {
  const counts = new Map<string, number>();
  for (const ch of letters) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  const keys = [...counts.keys()].sort();
  const found = new Set<string>();
  const walk = (position: number, key: string): void => {
    if (position === keys.length) {
      for (const word of ANAGRAMS.get(key) ?? []) found.add(word);
      return;
    }
    const ch = keys[position] ?? "";
    const max = counts.get(ch) ?? 0;
    for (let n = 0; n <= max; n += 1) walk(position + 1, key + ch.repeat(n));
  };
  walk(0, "");
  return [...found];
}
