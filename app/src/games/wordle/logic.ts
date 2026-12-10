/*
 * Wordle rules ported from Gaming/wordle.js. Pure functions only: no Phaser,
 * no DOM, so the campaign, session and scene can share the same logic.
 */

/** Every answer and guess is five letters. */
export const WORD_LENGTH = 5;
/** Legacy default guesses per level. */
export const BASE_TRIES = 6;
/** Legacy hard cap after the "+2 tries" cheat. */
export const MAX_TRIES = 10;

/** Tile feedback: green, yellow, grey (legacy "ok" | "near" | "no"). */
export type TileScore = "ok" | "near" | "no";

/**
 * Legacy dictionary (Gaming/wordle.js `WORDS`): every guess must be listed
 * here. Kept verbatim - the legacy list stops at "rocky".
 */
const DICTIONARY = `
about above actor adopt after again agent agree alarm album
alert alike alive allow alone along angel anger angle ankle apple apply arena
argue arise array aside asset audio avoid awake award aware badge baker basic
basin batch beach beard beast begin being belly below bench berry birth black
blade blame blank blast blend bless blind block blood board boost booth bound
brain brake brand brass brave bread break breed brick bride brief bring brisk
broad brown brush build bunch burst cabin cable candy cargo carry catch cause
chain chair chalk charm chart chase cheap check cheek cheer chess chest chief
child chill choir chord civic civil claim clash clean clear clerk click cliff
climb cloak clock close cloth cloud coach coast color comet coral couch count
court cover crack craft crane crash cream creek crest crime crisp cross crowd
crown crush curve cycle daily dairy dance diary dirty drift drive eager eagle
earth eight enjoy equal error event every fancy feast fence field first flame
flash fleet floor fluid focus force forge fresh fruit funny ghost giant glass
globe grace grade grain grand grape grass great green greet group guard guess
guide happy heart heavy honey horse hotel house human humor index inner input
joint juice kneel label large laser later laugh layer learn lemon light limit
local lucky lunch magic major mango maple march match medal metal meter might
minor model money month moral motor mount mouse mouth music night noble north
novel nurse ocean offer often olive onion orbit order otter ounce outer paint
panda party peach pearl piano pizza place plain plant plate plaza point polar
pound power press price pride prime prize proud prove queen quick quiet radar
radio raise ranch range rapid reach ready refer relax reply rider right rival
river roast robot rocky
`;

/** Uppercase, de-duplicated dictionary used by the runtime. */
export const WORDS: readonly string[] = Array.from(
  new Set(
    DICTIONARY.split(/\s+/)
      .filter((word) => /^[a-z]{5}$/.test(word))
      .map((word) => word.toUpperCase()),
  ),
);

const WORD_SET = new Set(WORDS);

/** Uppercases and strips everything that is not A-Z. */
export function normalizeWord(value: string): string {
  return String(value)
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

export function isDictionaryWord(word: string): boolean {
  return WORD_SET.has(normalizeWord(word));
}

/**
 * Legacy scoreGuess: two passes so duplicate letters are matched exactly as
 * often as they occur in the answer. "ok" = right spot, "near" = elsewhere.
 */
export function scoreGuess(guess: string, answer: string): TileScore[] {
  const g = normalizeWord(guess);
  const a = normalizeWord(answer);
  const result: TileScore[] = new Array<TileScore>(WORD_LENGTH).fill("no");
  const rest = new Map<string, number>();

  for (let i = 0; i < WORD_LENGTH; i += 1) {
    const letter = a[i] ?? "";
    if (g[i] === letter) result[i] = "ok";
    else rest.set(letter, (rest.get(letter) ?? 0) + 1);
  }

  for (let i = 0; i < WORD_LENGTH; i += 1) {
    const letter = g[i] ?? "";
    if (result[i] === "ok") continue;
    const left = rest.get(letter) ?? 0;
    if (left > 0) {
      result[i] = "near";
      rest.set(letter, left - 1);
    }
  }

  return result;
}

export function countVowels(word: string): number {
  return (word.match(/[aeiou]/gi) ?? []).length;
}

/**
 * Progressive hint after wrong guesses, ported from the legacy hint card:
 * 2 wrong = first letter + vowel count, 4 wrong = last letter as well.
 */
export function hintText(answer: string, wrong: number): string {
  const word = normalizeWord(answer);
  const parts: string[] = [];
  if (wrong >= 2) {
    parts.push(`Starts with "${word[0] ?? "?"}"`);
    parts.push(`${countVowels(word)} vowels`);
  }
  if (wrong >= 4) parts.push(`Ends with "${word[WORD_LENGTH - 1] ?? "?"}"`);
  return parts.join(" - ");
}

/** Legacy seeded RNG (mulberry32 variant) - deterministic across runs. */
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

export interface ScoredRow {
  word: string;
  score: readonly TileScore[];
}

/** Best feedback per letter across submitted rows (ok > near > no). */
export function mergeKeyStates(rows: readonly ScoredRow[]): Record<string, TileScore> {
  const states: Record<string, TileScore> = {};
  for (const row of rows) {
    for (let i = 0; i < row.word.length; i += 1) {
      const letter = row.word[i];
      if (!letter) continue;
      const score = row.score[i] ?? "no";
      const previous = states[letter];
      if (score === "ok" || (score === "near" && previous !== "ok") || (score === "no" && !previous)) {
        states[letter] = score;
      }
    }
  }
  return states;
}

/** Keyboard colours, including the legacy "mark letters that are not there" cheat. */
export function keyboardStates(
  rows: readonly ScoredRow[],
  answer: string,
  deadMarked: boolean,
): Record<string, TileScore> {
  const states = mergeKeyStates(rows);
  if (deadMarked) {
    const target = normalizeWord(answer);
    for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      if (!target.includes(letter) && !states[letter]) states[letter] = "no";
    }
  }
  return states;
}

/** "· A · · E" pattern for the positions revealed by the cheats. */
export function revealPattern(answer: string, reveals: readonly number[]): string {
  const word = normalizeWord(answer);
  return Array.from({ length: WORD_LENGTH }, (_, index) =>
    reveals.includes(index) ? (word[index] ?? "·") : "·",
  ).join(" ");
}
