/*
 * Pure Alphabet Learning rules ported from Gaming/alphabet-learning.js.
 * No Phaser, no DOM: reused by the scene, the campaign validator and tests.
 *
 * Every question is multiple choice with exactly one correct option, or a
 * tracing question ("write") whose stroke paths come from the legacy STROKES
 * table. Letter names, words and strokes are the original lesson content.
 */

export interface WordEntry {
  w: string;
  tag: string;
}

export const LETTER_NAMES: readonly string[] = [
  "ay", "bee", "see", "dee", "ee", "eff", "gee", "aitch", "eye", "jay", "kay", "ell", "em", "en", "oh", "pee", "cue", "ar", "ess", "tee", "you", "vee", "double-you", "ex", "why", "zee",
];

export interface AlphabetLetter {
  ch: string;
  lower: string;
  name: string;
}

export const ALPHABET: readonly AlphabetLetter[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  .split("")
  .map((ch, index) => ({ ch, lower: ch.toLowerCase(), name: LETTER_NAMES[index] ?? ch }));

export const VOWELS = "AEIOU";
export const CONSONANTS = "BCDFGHJKLMNPQRSTVWXYZ";

/* Fruit / vegetable / animal / object - every letter A-Z has at least one word. */
export const WORDS: readonly (readonly [string, string])[] = [
  ["Apple", "fruit"],
  ["Ant", "animal"],
  ["Axe", "object"],
  ["Banana", "fruit"],
  ["Bear", "animal"],
  ["Bag", "object"],
  ["Carrot", "vegetable"],
  ["Cat", "animal"],
  ["Cup", "object"],
  ["Date", "fruit"],
  ["Dog", "animal"],
  ["Door", "object"],
  ["Eggplant", "vegetable"],
  ["Elephant", "animal"],
  ["Eraser", "object"],
  ["Fig", "fruit"],
  ["Fox", "animal"],
  ["Fan", "object"],
  ["Grape", "fruit"],
  ["Goat", "animal"],
  ["Glass", "object"],
  ["Hen", "animal"],
  ["Hammer", "object"],
  ["Hat", "object"],
  ["Igloo", "object"],
  ["Iguana", "animal"],
  ["Jacket", "object"],
  ["Jaguar", "animal"],
  ["Kiwi", "fruit"],
  ["Koala", "animal"],
  ["Kite", "object"],
  ["Lemon", "fruit"],
  ["Lion", "animal"],
  ["Lamp", "object"],
  ["Mango", "fruit"],
  ["Monkey", "animal"],
  ["Mug", "object"],
  ["Nail", "object"],
  ["Newt", "animal"],
  ["Orange", "fruit"],
  ["Owl", "animal"],
  ["Onion", "vegetable"],
  ["Pear", "fruit"],
  ["Pig", "animal"],
  ["Pen", "object"],
  ["Quail", "animal"],
  ["Quilt", "object"],
  ["Rabbit", "animal"],
  ["Radish", "vegetable"],
  ["Ring", "object"],
  ["Spinach", "vegetable"],
  ["Snake", "animal"],
  ["Spoon", "object"],
  ["Tomato", "fruit"],
  ["Tiger", "animal"],
  ["Table", "object"],
  ["Umbrella", "object"],
  ["Uniform", "object"],
  ["Van", "object"],
  ["Vulture", "animal"],
  ["Watermelon", "fruit"],
  ["Whale", "animal"],
  ["Watch", "object"],
  ["Xylophone", "object"],
  ["Yak", "animal"],
  ["Yo-yo", "object"],
  ["Zebra", "animal"],
  ["Zucchini", "vegetable"],
];

export const WORDS_BY_LETTER: Record<string, readonly WordEntry[]> = (() => {
  const map: Record<string, WordEntry[]> = {};
  for (const [word, tag] of WORDS) {
    const key = word.charAt(0).toUpperCase();
    (map[key] ??= []).push({ w: word, tag });
  }
  return map;
})();

/* Capital letter stroke order (viewBox 0 0 100 145). */
export const STROKES: Record<string, readonly string[]> = {
  A: ["M15 130 L50 15", "M50 15 L85 130", "M30 88 L70 88"],
  B: ["M25 15 L25 130", "M25 15 H58 Q82 15 82 43 Q82 70 58 70 H25", "M25 70 H62 Q88 70 88 100 Q88 130 62 130 H25"],
  C: ["M82 36 Q70 15 50 15 Q18 15 18 72 Q18 130 50 130 Q70 130 82 109"],
  D: ["M25 15 L25 130", "M25 15 H45 Q85 15 85 72 Q85 130 45 130 H25"],
  E: ["M25 15 L25 130", "M25 15 H76", "M25 72 H66", "M25 130 H76"],
  F: ["M25 15 L25 130", "M25 15 H76", "M25 72 H66"],
  G: ["M82 36 Q70 15 50 15 Q18 15 18 72 Q18 130 50 130 Q80 130 82 106 V86", "M82 86 H56"],
  H: ["M22 15 L22 130", "M78 15 L78 130", "M22 72 H78"],
  I: ["M50 15 L50 130", "M30 15 H70", "M30 130 H70"],
  J: ["M65 15 V104 Q65 130 42 130 Q20 130 20 106"],
  K: ["M25 15 L25 130", "M76 15 L25 76", "M40 62 L78 130"],
  L: ["M25 15 L25 130 H78"],
  M: ["M18 130 L18 15", "M18 15 L50 92", "M50 92 L82 15", "M82 15 L82 130"],
  N: ["M22 130 L22 15", "M22 15 L78 130", "M78 130 L78 15"],
  O: ["M50 15 C22 15 15 40 15 72 C15 105 22 130 50 130 C78 130 85 105 85 72 C85 40 78 15 50 15"],
  P: ["M25 130 L25 15", "M25 15 H60 Q85 15 85 45 Q85 75 60 75 H25"],
  Q: ["M50 15 C22 15 15 40 15 72 C15 105 22 130 50 130 C78 130 85 105 85 72 C85 40 78 15 50 15", "M60 96 L88 132"],
  R: ["M25 130 L25 15", "M25 15 H60 Q85 15 85 45 Q85 75 60 75 H25", "M52 75 L82 130"],
  S: ["M78 32 Q68 15 48 15 Q22 15 22 40 Q22 62 50 70 Q78 78 78 102 Q78 130 50 130 Q28 130 20 112"],
  T: ["M20 15 H80", "M50 15 L50 130"],
  U: ["M22 15 V95 Q22 130 50 130 Q78 130 78 95 V15"],
  V: ["M18 15 L50 130", "M50 130 L82 15"],
  W: ["M12 15 L30 130", "M30 130 L50 42", "M50 42 L70 130", "M70 130 L88 15"],
  X: ["M22 15 L78 130", "M78 15 L22 130"],
  Y: ["M20 15 L50 70", "M80 15 L50 70", "M50 70 L50 130"],
  Z: ["M22 15 H78", "M78 15 L22 130", "M22 130 H78"],
};

export const TYPES_ALL = [
  "match",
  "case",
  "case2",
  "next",
  "prev",
  "gap",
  "name",
  "word",
  "wordpick",
  "vowel",
  "write",
] as const;

export type QuestionType = (typeof TYPES_ALL)[number];

export const TYPES_FAST: readonly QuestionType[] = TYPES_ALL.filter((type) => type !== "write");

export const LEARN_TARGET = 26;
export const CHALLENGE_TIME = 60;
export const CHALLENGE_TARGET = 20;
export const RACE_TARGET = 7;
/** Trace coverage needed to pass a write question. */
export const WRITE_PASS = 0.7;

/* ------------------------------- level data ------------------------------- */

/** One lesson item: question type plus the letter it is about. */
export interface AlphabetItem {
  t: QuestionType;
  c: string;
}

/** One campaign level: a pool of lesson items and how many to answer. */
export interface AlphabetLevel {
  name: string;
  target: number;
  items: AlphabetItem[];
  endless?: boolean;
}

export interface Question {
  type: QuestionType;
  target: string;
  display: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  tag: string | null;
  kind: "vowel" | "consonant" | null;
}

/* ------------------------------ deterministic RNG ------------------------------ */

export type Random = () => number;

/** Legacy seeded RNG (mulberry32 variant) used by the campaign and generator. */
export function rng(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function letterIndex(ch: string): number {
  return ch.toUpperCase().charCodeAt(0) - 65;
}

export function letterAt(index: number): AlphabetLetter {
  const safe = Math.max(0, Math.min(25, Math.floor(index)));
  return ALPHABET[safe] ?? { ch: "A", lower: "a", name: "ay" };
}

export function pickOne<T>(items: readonly T[], random: Random): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(random() * items.length)];
}

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

export function sample<T>(items: readonly T[], count: number, random: Random): T[] {
  return shuffle(items, random).slice(0, count);
}

const SIMILAR: Record<string, string> = {
  B: "PR",
  P: "BR",
  R: "PB",
  M: "WN",
  W: "MN",
  N: "MW",
  C: "GO",
  G: "CO",
  O: "CQ",
  Q: "OG",
  E: "F",
  F: "E",
  I: "LT",
  L: "IT",
  T: "IL",
  U: "VY",
  V: "UY",
  Y: "UV",
  D: "O",
  Z: "S",
  S: "Z",
};

/** Three distinct wrong letters: visually similar ones first, then neighbours. */
export function distractors(target: string, random: Random): string[] {
  const pool = new Set<string>((SIMILAR[target] ?? "").split(""));
  for (let offset = -3; offset <= 3; offset += 1) {
    const index = letterIndex(target) + offset;
    if (index >= 0 && index < 26) pool.add(letterAt(index).ch);
  }
  pool.delete(target);
  const remaining = [...pool];
  const out: string[] = [];
  while (out.length < 3 && remaining.length > 0) {
    out.push(remaining.splice(Math.floor(random() * remaining.length), 1)[0] ?? "A");
  }
  while (out.length < 3) {
    const candidate = letterAt(Math.floor(random() * 26)).ch;
    if (candidate !== target && !out.includes(candidate)) out.push(candidate);
  }
  return out;
}

/* ----------------------------- question builder ----------------------------- */

/**
 * Port of the legacy makeQuestion(): the target is clamped per type so the
 * question can always be answered, and the options always contain exactly one
 * correct answer.
 */
export function makeQuestion(random: Random, type: QuestionType, forceTarget?: number): Question {
  const forced = forceTarget ?? -1;
  let ti = Number.isInteger(forceTarget) && forced >= 0 && forced < 26 ? forced : Math.floor(random() * 26);
  if (type === "next") ti = Math.max(1, ti);
  if (type === "prev") ti = Math.min(24, ti);
  if (type === "gap") ti = Math.min(24, Math.max(1, ti));

  const letter = letterAt(ti);
  let display = letter.ch;
  let prompt = "";
  let tag: string | null = null;
  let kind: "vowel" | "consonant" | null = null;
  let options: string[] = [];
  let answerIndex = 0;

  const letterOptions = (): string[] => {
    const opts = distractors(letter.ch, random);
    answerIndex = Math.floor(random() * 4);
    opts.splice(answerIndex, 0, letter.ch);
    return opts;
  };

  switch (type) {
    case "match":
      prompt = "Tap the same letter";
      options = letterOptions();
      break;
    case "case":
      prompt = "Tap the small letter";
      options = letterOptions().map((ch) => ch.toLowerCase());
      break;
    case "case2":
      display = letter.lower;
      prompt = "Tap the capital letter";
      options = letterOptions();
      break;
    case "next":
      display = `${letterAt(ti - 1).ch} ?`;
      prompt = "Tap the next letter";
      options = letterOptions();
      break;
    case "prev":
      display = `? ${letterAt(ti + 1).ch}`;
      prompt = "Tap the letter before";
      options = letterOptions();
      break;
    case "gap":
      display = `${letterAt(ti - 1).ch} _ ${letterAt(ti + 1).ch}`;
      prompt = "Tap the missing letter";
      options = letterOptions();
      break;
    case "name":
      display = letter.name;
      prompt = "Which letter has this name?";
      options = letterOptions();
      break;
    case "word": {
      const entry = pickOne(WORDS_BY_LETTER[letter.ch] ?? [], random);
      display = entry?.w ?? letter.ch;
      tag = entry?.tag ?? null;
      prompt = "Tap the first letter";
      options = letterOptions();
      break;
    }
    case "wordpick": {
      prompt = "Tap the word that starts here";
      const entry = pickOne(WORDS_BY_LETTER[letter.ch] ?? [], random);
      const pool = shuffle(
        WORDS.filter(([word]) => word.charAt(0).toUpperCase() !== letter.ch),
        random,
      );
      const seen = new Set<string>();
      const others: string[] = [];
      for (const [word] of pool) {
        const key = word.charAt(0).toUpperCase();
        if (seen.has(key)) continue;
        seen.add(key);
        others.push(word);
        if (others.length === 3) break;
      }
      answerIndex = Math.floor(random() * 4);
      options = others.slice(0, 3);
      options.splice(answerIndex, 0, entry?.w ?? letter.ch);
      break;
    }
    case "vowel": {
      kind = random() < 0.5 ? "vowel" : "consonant";
      display = "?";
      prompt = `Tap the ${kind}`;
      const good = pickOne((kind === "vowel" ? VOWELS : CONSONANTS).split(""), random) ?? "A";
      options = sample((kind === "vowel" ? CONSONANTS : VOWELS).split(""), 3, random);
      answerIndex = Math.floor(random() * 4);
      options.splice(answerIndex, 0, good);
      break;
    }
    case "write":
      prompt = "Trace this letter";
      options = [];
      answerIndex = -1;
      break;
  }

  return { type, target: letter.ch, display, prompt, options, answerIndex, tag, kind };
}

export function makeQuestionFromItem(item: AlphabetItem, random: Random): Question {
  const type = TYPES_ALL.includes(item.t) ? item.t : "match";
  const letter = /^[A-Z]$/.test(item.c) ? item.c : "A";
  return makeQuestion(random, type, letterIndex(letter));
}

/** Builds the question for one item of a campaign level (items cycle). */
export function buildQuestionForLevel(
  level: AlphabetLevel,
  itemIndex: number,
  random: Random,
): Question {
  const items = level.items;
  if (items.length === 0) return makeQuestion(random, "match");
  const item = items[((itemIndex % items.length) + items.length) % items.length];
  return makeQuestionFromItem(item ?? { t: "match", c: "A" }, random);
}

export function isCorrect(question: Question, choice: string): boolean {
  return choice === question.options[question.answerIndex];
}

/** First not-yet-learned letter, biased toward the low end like the legacy game. */
export function nextUnlearned(learned: readonly boolean[], random: Random): number {
  const open: number[] = [];
  for (let index = 0; index < 26; index += 1) if (!learned[index]) open.push(index);
  if (open.length === 0) return -1;
  const cut = Math.max(1, Math.ceil(open.length / 3));
  return open[Math.floor(random() * cut)] ?? open[0] ?? -1;
}

/** Free-play question for learn/challenge modes (kept from the legacy game). */
export function buildQuestion(mode: string, learned: readonly boolean[], random: Random): Question {
  let target = -1;
  if (mode === "learn" && random() < 0.75) target = nextUnlearned(learned, random);
  if (target < 0) target = Math.floor(random() * 26);
  const pool = (mode === "challenge" ? TYPES_FAST : TYPES_ALL).filter((type) => {
    if (type === "next") return target > 0;
    if (type === "prev") return target < 25;
    if (type === "gap") return target > 0 && target < 25;
    return true;
  });
  return makeQuestion(random, pool[Math.floor(random() * pool.length)] ?? "match", target);
}

/* ------------------------------- level checks ------------------------------- */

export function levelTarget(level: AlphabetLevel): number {
  if (Number.isInteger(level.target) && level.target > 0) return level.target;
  return Math.max(1, level.items.length);
}

/**
 * Structural problems with one campaign level; empty when every item builds a
 * fair question with exactly one correct answer.
 */
export function levelProblems(level: AlphabetLevel): string[] {
  const problems: string[] = [];
  if (typeof level.name !== "string" || level.name.trim() === "") {
    problems.push("Level name is empty.");
  }
  if (!Array.isArray(level.items) || level.items.length === 0) {
    problems.push("Level has no items.");
    return problems;
  }
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > level.items.length) {
    problems.push(`Target ${level.target} must be between 1 and ${level.items.length}.`);
  }

  level.items.forEach((item, index) => {
    const where = `Item ${index + 1}`;
    if (!TYPES_ALL.includes(item.t)) {
      problems.push(`${where} has unknown type "${item.t}".`);
      return;
    }
    if (!/^[A-Z]$/.test(item.c)) {
      problems.push(`${where} has invalid letter "${item.c}".`);
      return;
    }
    const targetIndex = letterIndex(item.c);
    if (item.t === "next" && targetIndex === 0) {
      problems.push(`${where} asks for the next letter after A.`);
    }
    if (item.t === "prev" && targetIndex === 25) {
      problems.push(`${where} asks for the letter before Z.`);
    }
    if (item.t === "gap" && (targetIndex === 0 || targetIndex === 25)) {
      problems.push(`${where} asks for a missing letter at the alphabet edge.`);
    }

    const random = rng((0x9e3779b9 ^ Math.imul(index + 1, 2654435761)) >>> 0);
    const question = makeQuestion(random, item.t, targetIndex);
    if (question.target !== item.c) {
      problems.push(`${where} built question for ${question.target} instead of ${item.c}.`);
    }

    if (item.t === "write") {
      if (question.options.length !== 0) problems.push(`${where} write question should not have options.`);
      if (question.answerIndex !== -1) problems.push(`${where} write question has an answer index.`);
      if (!STROKES[item.c]?.length) problems.push(`${where} has no tracing strokes for ${item.c}.`);
      return;
    }

    if (question.options.length !== 4) {
      problems.push(`${where} generated ${question.options.length} options instead of 4.`);
    }
    if (new Set(question.options).size !== question.options.length) {
      problems.push(`${where} has duplicate options.`);
    }
    const answer = question.options[question.answerIndex];
    if (answer === undefined) {
      problems.push(`${where} has no answer option.`);
    } else if (question.options.filter((option) => option === answer).length !== 1) {
      problems.push(`${where} has more than one correct option.`);
    }
  });

  return problems;
}

export function isValidLevel(level: AlphabetLevel): boolean {
  return levelProblems(level).length === 0;
}

/** A valid level has exactly one answering path (one correct option per item). */
export function countSolutions(level: AlphabetLevel): number {
  return levelProblems(level).length === 0 ? 1 : 0;
}

/* ------------------------------ letter tracing ------------------------------ */

export interface Point {
  x: number;
  y: number;
}

function tokenizePath(d: string): Array<string | number> {
  const tokens: Array<string | number> = [];
  const pattern = /([MLHVCQZ])|(-?\d*\.?\d+)/g;
  let match: RegExpExecArray | null = pattern.exec(d);
  while (match !== null) {
    const command = match[1];
    const value = match[2];
    if (command !== undefined) tokens.push(command);
    else if (value !== undefined) tokens.push(Number(value));
    match = pattern.exec(d);
  }
  return tokens;
}

/**
 * Samples an SVG path (M/L/H/V/Q/C, the commands used by the legacy stroke
 * data) into points, roughly `step` design units apart.
 */
export function samplePath(d: string, step = 4): Point[] {
  const tokens = tokenizePath(d);
  const points: Point[] = [];
  const gap = Math.max(1, step);
  let current: Point = { x: 0, y: 0 };
  let index = 0;

  const pushLine = (to: Point): void => {
    const dx = to.x - current.x;
    const dy = to.y - current.y;
    const length = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(length / gap));
    for (let s = 1; s <= steps; s += 1) {
      points.push({ x: current.x + (dx * s) / steps, y: current.y + (dy * s) / steps });
    }
    current = to;
  };

  const pushQuad = (control: Point, to: Point): void => {
    const approx =
      Math.hypot(control.x - current.x, control.y - current.y) +
      Math.hypot(to.x - control.x, to.y - control.y);
    const steps = Math.max(2, Math.ceil(approx / gap));
    const from = current;
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      const u = 1 - t;
      points.push({
        x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
        y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
      });
    }
    current = to;
  };

  const pushCubic = (c1: Point, c2: Point, to: Point): void => {
    const approx =
      Math.hypot(c1.x - current.x, c1.y - current.y) +
      Math.hypot(c2.x - c1.x, c2.y - c1.y) +
      Math.hypot(to.x - c2.x, to.y - c2.y);
    const steps = Math.max(2, Math.ceil(approx / gap));
    const from = current;
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      const u = 1 - t;
      points.push({
        x: u * u * u * from.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * to.x,
        y: u * u * u * from.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * to.y,
      });
    }
    current = to;
  };

  const read = (count: number): number[] | null => {
    const values: number[] = [];
    for (let k = 0; k < count; k += 1) {
      const token = tokens[index];
      if (typeof token !== "number") return null;
      values.push(token);
      index += 1;
    }
    return values;
  };

  while (index < tokens.length) {
    const token = tokens[index];
    if (typeof token !== "string") {
      index += 1;
      continue;
    }
    index += 1;
    if (token === "M") {
      const first = read(2);
      if (!first) break;
      current = { x: first[0] ?? 0, y: first[1] ?? 0 };
      points.push({ ...current });
      while (typeof tokens[index] === "number") {
        const pair = read(2);
        if (!pair) break;
        pushLine({ x: pair[0] ?? current.x, y: pair[1] ?? current.y });
      }
    } else if (token === "L") {
      while (typeof tokens[index] === "number") {
        const pair = read(2);
        if (!pair) break;
        pushLine({ x: pair[0] ?? current.x, y: pair[1] ?? current.y });
      }
    } else if (token === "H") {
      while (typeof tokens[index] === "number") {
        const value = read(1);
        if (!value) break;
        pushLine({ x: value[0] ?? current.x, y: current.y });
      }
    } else if (token === "V") {
      while (typeof tokens[index] === "number") {
        const value = read(1);
        if (!value) break;
        pushLine({ x: current.x, y: value[0] ?? current.y });
      }
    } else if (token === "Q") {
      while (typeof tokens[index] === "number") {
        const values = read(4);
        if (!values) break;
        pushQuad(
          { x: values[0] ?? current.x, y: values[1] ?? current.y },
          { x: values[2] ?? current.x, y: values[3] ?? current.y },
        );
      }
    } else if (token === "C") {
      while (typeof tokens[index] === "number") {
        const values = read(6);
        if (!values) break;
        pushCubic(
          { x: values[0] ?? current.x, y: values[1] ?? current.y },
          { x: values[2] ?? current.x, y: values[3] ?? current.y },
          { x: values[4] ?? current.x, y: values[5] ?? current.y },
        );
      }
    }
    /* Z: the legacy strokes never close a path. */
  }

  return points;
}

/** All guide points for one capital letter, in the 100x145 design space. */
export function strokeSamples(letter: string, step = 4): Point[] {
  const paths = STROKES[letter.toUpperCase()] ?? STROKES.A ?? [];
  return paths.flatMap((d) => samplePath(d, step));
}

/** Marks the samples a pointer at `point` covers; returns how many were new. */
export function markCovered(
  samples: readonly Point[],
  covered: boolean[],
  point: Point,
  radius: number,
): number {
  let marked = 0;
  const radiusSq = radius * radius;
  samples.forEach((sample, index) => {
    if (covered[index]) return;
    const dx = sample.x - point.x;
    const dy = sample.y - point.y;
    if (dx * dx + dy * dy <= radiusSq) {
      covered[index] = true;
      marked += 1;
    }
  });
  return marked;
}

export function coverageRatio(covered: readonly boolean[]): number {
  if (covered.length === 0) return 0;
  return covered.filter(Boolean).length / covered.length;
}
