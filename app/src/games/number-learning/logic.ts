/*
 * Pure Number Learning rules ported from Gaming/number-learning.js.
 * No Phaser, no DOM: reused by the scene, the campaign validator and tests.
 *
 * A level is 12 questions drawn from the legacy lesson pool: counting shapes,
 * number words, missing numbers, comparisons, sums, Rupiah money and typed
 * answers. The endless generator (101+) keeps the legacy seeded RNG so the
 * same level number always deals the same questions.
 */

export const QUESTIONS = 12;
export const LIVES = 3;
export const MAX_N = 15;
export const CAMPAIGN_LEVELS = 100;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;
/** A level is passed with at least 60% correct (8 of 12). */
export const PASS_SCORE = Math.ceil(QUESTIONS * 0.6);

/* Indonesian number words 0-20, exactly like the legacy lesson content. */
export const NUM_WORDS: readonly string[] = [
  "nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh",
  "delapan", "sembilan", "sepuluh", "sebelas", "dua belas", "tiga belas",
  "empat belas", "lima belas", "enam belas", "tujuh belas", "delapan belas",
  "sembilan belas", "dua puluh",
];

export const SHAPE_KINDS = ["star", "circle", "triangle", "square", "heart"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

export const SHAPE_NAMES: Readonly<Record<ShapeKind, string>> = {
  star: "bintang",
  circle: "lingkaran",
  triangle: "segitiga",
  square: "kotak",
  heart: "hati",
};

export const ALL_TYPES = [
  "count",
  "word",
  "spell",
  "group",
  "missing",
  "compare",
  "add",
  "money",
  "write",
] as const;
export type NumberQuestionType = (typeof ALL_TYPES)[number];

export const TYPE_LABELS: Readonly<Record<NumberQuestionType, string>> = {
  count: "Hitung Benda",
  word: "Kata ke Angka",
  spell: "Angka ke Kata",
  group: "Grup Titik",
  missing: "Angka Hilang",
  compare: "Bandingkan",
  add: "Penjumlahan",
  money: "Hitung Uang",
  write: "Tulis Angka",
};

/* Rupiah denominations per campaign band (1-20, 21-60, 61+). */
export const COIN_TIERS: readonly (readonly number[])[] = [
  [100, 200, 500],
  [100, 200, 500, 1000],
  [500, 1000, 2000, 5000],
];

export type QuestionOption = number | string;
export type WriteMode = "word" | "dots";

/** One lesson question; shape mirrors the legacy runtime object. */
export interface NumberQuestion {
  type: NumberQuestionType;
  prompt: string;
  hint: string;
  /** The number the question is about (money: total, add: sum, missing: hidden value). */
  n?: number;
  cap?: number;
  shape?: ShapeKind;
  options?: QuestionOption[];
  answerIndex?: number;
  seq?: (number | null)[];
  left?: number;
  right?: number;
  a?: number;
  b?: number;
  coins?: number[];
  mode?: WriteMode;
}

/** One campaign level: the legacy `{ id, items }` shape. */
export interface NumberLevel {
  id: number;
  items: NumberQuestion[];
  endless?: boolean;
}

/** Number word for 0-20; larger values fall back to the digits. */
export function wordFor(n: number): string {
  return NUM_WORDS[n] ?? String(n);
}

/* ------------------------------ deterministic RNG ------------------------------ */

export type Random = () => number;

/** Legacy seeded RNG (mulberry32 variant) used by the generator. */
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

/** Difficulty ramp inside a level: questions 1-4 -> 1-5, 5-8 -> 1-10, 9-12 -> 1-15. */
export function rangeFor(qi: number): number {
  if (qi < 4) return 5;
  if (qi < 8) return 10;
  return 15;
}

export function pick<T>(random: Random, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("pick() needs a non-empty list");
  return item;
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

/** Three unique distractors near n, always 1..cap+4 (legacy algorithm). */
export function distractors(n: number, random: Random, cap: number): number[] {
  const out: number[] = [];
  let guard = 0;
  while (out.length < 3 && guard < 120) {
    guard += 1;
    const d = n + Math.floor(random() * 9) - 4;
    if (d >= 1 && d <= cap + 4 && d !== n && !out.includes(d)) out.push(d);
  }
  let pool: number[] = [];
  for (let value = 1; value <= cap + 4; value += 1) {
    if (value !== n && !out.includes(value)) pool.push(value);
  }
  while (out.length < 3) {
    const value = pool[Math.floor(random() * pool.length)];
    if (value === undefined) break;
    out.push(value);
    pool = pool.filter((entry) => entry !== value);
  }
  return out;
}

export function numOptions(n: number, random: Random, cap: number): { options: number[]; answerIndex: number } {
  const options = distractors(n, random, cap);
  const answerIndex = Math.floor(random() * 4);
  options.splice(answerIndex, 0, n);
  return { options, answerIndex };
}

export function wordOptions(n: number, random: Random, cap: number): { options: string[]; answerIndex: number } {
  const options = distractors(n, random, cap).map((value) => wordFor(value));
  const answerIndex = Math.floor(random() * 4);
  options.splice(answerIndex, 0, wordFor(n));
  return { options, answerIndex };
}

export function moneyOptions(
  total: number,
  random: Random,
  denoms: readonly number[],
): { options: number[]; answerIndex: number } {
  const options: number[] = [];
  let guard = 0;
  while (options.length < 3 && guard < 80) {
    guard += 1;
    const step = pick(random, denoms);
    const value = total + (random() < 0.5 ? -step : step);
    if (value > 0 && value !== total && !options.includes(value)) options.push(value);
  }
  let extra = 100;
  while (options.length < 3) {
    const value = total + extra;
    if (value !== total && !options.includes(value)) options.push(value);
    extra += 100;
  }
  const answerIndex = Math.floor(random() * 4);
  options.splice(answerIndex, 0, total);
  return { options, answerIndex };
}

/** Rupiah formatting: 1200 -> "Rp1.200". */
export function rupiah(n: number): string {
  return `Rp${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/* ------------------------- campaign loader + generator ------------------------- */

/** Builds one question of a type for question slot `qi` of a level. */
export function buildQuestion(
  type: NumberQuestionType,
  qi: number,
  random: Random,
  levelNum = 1,
): NumberQuestion {
  const cap = rangeForLevel(levelNum, qi);
  const n = 1 + Math.floor(random() * cap);

  if (type === "count") {
    const shape = pick(random, SHAPE_KINDS);
    const o = numOptions(n, random, cap);
    return {
      type,
      n,
      cap,
      shape,
      options: o.options,
      answerIndex: o.answerIndex,
      prompt: `Ada berapa ${SHAPE_NAMES[shape]}?`,
      hint: "Hitung satu per satu dengan pelan.",
    };
  }
  if (type === "word") {
    const o = numOptions(n, random, cap);
    return {
      type,
      n,
      cap,
      options: o.options,
      answerIndex: o.answerIndex,
      prompt: `Angka berapakah \u201c${wordFor(n)}\u201d?`,
      hint: "Baca kata angkanya lalu cocokkan simbolnya.",
    };
  }
  if (type === "spell") {
    const o = wordOptions(n, random, cap);
    return {
      type,
      n,
      cap,
      options: o.options,
      answerIndex: o.answerIndex,
      prompt: "Pilih kata yang tepat untuk angka ini.",
      hint: `Nama angka ${n} adalah \u201c${wordFor(n)}\u201d.`,
    };
  }
  if (type === "group") {
    const groups = shuffle([n, ...distractors(n, random, cap).slice(0, 2)], random);
    return {
      type,
      n,
      cap,
      options: groups,
      answerIndex: groups.indexOf(n),
      prompt: `Kelompok mana yang berisi ${n} titik?`,
      hint: "Hitung titik di tiap kelompok.",
    };
  }
  if (type === "missing") {
    const start = 1 + Math.floor(random() * Math.max(1, cap - 3));
    const seq = [start, start + 1, start + 2, start + 3];
    const hide = Math.floor(random() * 4);
    const hidden = seq[hide] ?? start;
    const o = numOptions(hidden, random, cap);
    return {
      type,
      n: hidden,
      cap,
      seq: seq.map((value, index) => (index === hide ? null : value)),
      options: o.options,
      answerIndex: o.answerIndex,
      prompt: "Angka berapa yang hilang dari urutan?",
      hint: "Lihat angka sebelum dan sesudahnya.",
    };
  }
  if (type === "compare") {
    const left = 1 + Math.floor(random() * cap);
    let right = 1 + Math.floor(random() * cap);
    let guard = 0;
    while (right === left && guard < 40) {
      guard += 1;
      right = 1 + Math.floor(random() * cap);
    }
    if (right === left) right = (left % cap) + 1;
    return {
      type,
      cap,
      left,
      right,
      options: ["Kiri", "Kanan"],
      answerIndex: left > right ? 0 : 1,
      prompt: "Sisi mana yang titiknya lebih banyak?",
      hint: "Bandingkan jumlah titik kiri dan kanan.",
    };
  }
  if (type === "add") {
    const a = 1 + Math.floor(random() * (cap - 1));
    const b = 1 + Math.floor(random() * (cap - a));
    const sum = a + b;
    const o = numOptions(sum, random, cap);
    return {
      type,
      n: sum,
      cap,
      a,
      b,
      options: o.options,
      answerIndex: o.answerIndex,
      prompt: "Berapa hasil penjumlahannya?",
      hint: `Jumlahkan ${a} dan ${b}.`,
    };
  }
  if (type === "money") {
    const tier = levelNum <= 20 ? 0 : levelNum <= 60 ? 1 : 2;
    const denoms = COIN_TIERS[tier] ?? COIN_TIERS[0] ?? [100];
    const count = 2 + Math.floor(random() * (tier === 0 ? 2 : 3));
    const coins: number[] = [];
    for (let i = 0; i < count; i += 1) coins.push(pick(random, denoms));
    const total = coins.reduce((sum, value) => sum + value, 0);
    const o = moneyOptions(total, random, denoms);
    return {
      type,
      n: total,
      cap,
      coins,
      options: o.options,
      answerIndex: o.answerIndex,
      prompt: "Hitung uangnya \u2014 berapa jumlah totalnya?",
      hint: "Jumlahkan nilai setiap koin/uang.",
    };
  }

  /* write */
  const mode: WriteMode = random() < 0.5 ? "word" : "dots";
  return {
    type: "write",
    n,
    cap,
    mode,
    prompt: mode === "word" ? `Tulis angka untuk kata \u201c${wordFor(n)}\u201d.` : "Hitung titiknya, lalu tulis angkanya.",
    hint: mode === "word" ? `Kata \u201c${wordFor(n)}\u201d artinya angka ${n}.` : "Hitung jumlah titik lalu ketik angkanya.",
  };
}

/** Per-level numeric range: 5 / 7 / 10 / 12 / 15 by campaign band. */
export function rangeForLevel(levelNum: number, qi: number): number {
  let base: number;
  const level = Math.max(1, levelNum);
  if (level <= 10) base = 5;
  else if (level <= 25) base = 7;
  else if (level <= 45) base = 10;
  else if (level <= 70) base = 12;
  else base = 15;
  if (level > 100) base = 12 + ((level - 101) % 4);
  if (qi < 4) return Math.max(3, base - 2);
  if (qi < 8) return Math.max(4, base - 1);
  return Math.min(MAX_N, base);
}

/* ------------------------------- question checks ------------------------------- */

/**
 * Validates one question: exactly one correct answer among the options (or a
 * writable number for "write"), in range, with unique options.
 */
export function validateQuestion(q: NumberQuestion | null | undefined): boolean {
  if (!q || !q.type) return false;
  if (q.type === "write") return Number.isInteger(q.n) && (q.n ?? 0) >= 1 && (q.n ?? 0) <= 99;
  if (q.type === "compare") {
    return (
      q.left !== q.right &&
      Array.isArray(q.options) &&
      q.options.length === 2 &&
      q.answerIndex === ((q.left ?? 0) > (q.right ?? 0) ? 0 : 1)
    );
  }
  if (!Array.isArray(q.options) || q.options.length < 2) return false;
  const answerIndex = q.answerIndex ?? -1;
  if (answerIndex < 0 || answerIndex >= q.options.length) return false;
  if (new Set(q.options.map(String)).size !== q.options.length) return false;
  if (q.type === "spell") return q.options[answerIndex] === wordFor(q.n ?? -1);
  if (q.type === "money") {
    const total = (q.coins ?? []).reduce((sum, value) => sum + value, 0);
    return q.options[answerIndex] === total && q.n === q.options[answerIndex];
  }
  if (q.type === "group") {
    return q.options[answerIndex] === q.n && q.options.every((value) => typeof value === "number" && value >= 1 && value <= 30);
  }
  return q.options[answerIndex] === q.n && (q.n ?? 0) >= 1 && (q.n ?? 0) <= 30;
}

/** Human-readable problems for one question, used by tests and the campaign. */
export function questionProblems(q: NumberQuestion | null | undefined, position = 0): string[] {
  const problems: string[] = [];
  const where = `Question ${position + 1}`;
  if (!q) {
    problems.push(`${where} is missing.`);
    return problems;
  }
  if (!ALL_TYPES.includes(q.type)) problems.push(`${where} has unknown type "${q.type}".`);
  if (typeof q.prompt !== "string" || q.prompt.trim() === "") problems.push(`${where} has no prompt.`);
  if (typeof q.hint !== "string" || q.hint.trim() === "") problems.push(`${where} has no hint.`);

  if (q.type === "write") {
    if (!Number.isInteger(q.n) || (q.n ?? 0) < 1 || (q.n ?? 0) > 99) {
      problems.push(`${where} needs a writable number 1-99.`);
    }
    if (q.mode !== "word" && q.mode !== "dots") problems.push(`${where} has an unknown write mode.`);
    return problems;
  }

  if (q.type === "compare") {
    if (!Number.isInteger(q.left) || !Number.isInteger(q.right) || (q.left ?? 0) < 1 || (q.right ?? 0) < 1) {
      problems.push(`${where} needs two positive dot counts.`);
    } else if (q.left === q.right) {
      problems.push(`${where} compares equal sides.`);
    }
    if (!Array.isArray(q.options) || q.options.length !== 2) {
      problems.push(`${where} needs exactly two sides.`);
    }
    const expected = (q.left ?? 0) > (q.right ?? 0) ? 0 : 1;
    if (q.answerIndex !== expected) problems.push(`${where} points at the smaller side.`);
    return problems;
  }

  if (!Array.isArray(q.options) || q.options.length < 2) {
    problems.push(`${where} has no options.`);
    return problems;
  }
  if (new Set(q.options.map(String)).size !== q.options.length) {
    problems.push(`${where} has duplicate options.`);
  }
  const answerIndex = q.answerIndex ?? -1;
  if (answerIndex < 0 || answerIndex >= q.options.length) {
    problems.push(`${where} has an out-of-range answer index.`);
  }
  if (!validateQuestion(q)) {
    problems.push(`${where} does not have exactly one correct answer.`);
  }
  if (q.type !== "spell" && q.type !== "money" && q.type !== "group") {
    if ((q.n ?? 0) < 1 || (q.n ?? 0) > 30) problems.push(`${where} has n outside 1-30.`);
  }
  return problems;
}

/** Structural problems with one campaign level; empty when it is playable. */
export function levelProblems(level: NumberLevel): string[] {
  if (!level || !Array.isArray(level.items)) return ["Level has no items."];
  const problems: string[] = [];
  if (level.items.length !== QUESTIONS) {
    problems.push(`Expected ${QUESTIONS} questions, got ${level.items.length}.`);
  }
  level.items.forEach((question, index) => problems.push(...questionProblems(question, index)));
  return problems;
}

/** A valid level has exactly one answering path (one correct option per item). */
export function countSolutions(level: NumberLevel): number {
  return levelProblems(level).length === 0 ? 1 : 0;
}

/* --------------------------------- endless 101+ --------------------------------- */

/**
 * Endless generator for 101+, ported from the legacy generateEndlessLevel():
 * same seeded RNG, type schedules and per-question validation with fallback.
 */
export function generateEndlessLevel(levelNum: number): NumberQuestion[] {
  const n = Math.max(101, Math.floor(levelNum));
  const seed = ((n * 2654435761) ^ 0xa53c9e5b) >>> 0;
  const random = rng(seed);
  let schedule: NumberQuestionType[];
  const band = (n - 101) % 4;
  if (band === 0) schedule = shuffle<NumberQuestionType>([...ALL_TYPES, "missing", "add", "compare"], random).slice(0, QUESTIONS);
  else if (band === 1) schedule = shuffle<NumberQuestionType>([...ALL_TYPES, "money", "write", "add"], random).slice(0, QUESTIONS);
  else if (band === 2) schedule = shuffle<NumberQuestionType>([...ALL_TYPES, "spell", "word", "missing"], random).slice(0, QUESTIONS);
  else schedule = shuffle<NumberQuestionType>([...ALL_TYPES, "count", "group", "money", "write"], random).slice(0, QUESTIONS);

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const repeats = schedule.some((value, index) => index > 0 && value === schedule[index - 1]);
    if (!repeats) break;
    schedule = shuffle(schedule, random);
  }

  const unique = new Set<NumberQuestionType>(schedule);
  if (unique.size < 6) {
    for (const type of ALL_TYPES) {
      if (!unique.has(type)) {
        const index = schedule.findIndex((value, position) => schedule.indexOf(value) !== position);
        if (index >= 0) schedule[index] = type;
        unique.add(type);
      }
      if (unique.size >= 6) break;
    }
  }

  return schedule.map((type, index) => {
    const question = buildQuestion(type, index, random, n);
    if (validateQuestion(question)) return question;
    const fallback = buildQuestion("count", index, random, n);
    if (validateQuestion(fallback)) return fallback;
    return buildQuestion("count", index, rng((seed + index + 1) >>> 0), Math.min(100, n));
  });
}

/* ------------------------------- answer helpers ------------------------------- */

export function isCorrect(q: NumberQuestion, value: number): boolean {
  return q.type === "write" ? value === q.n : value === q.answerIndex;
}

export function correctValue(q: NumberQuestion): number {
  return q.type === "write" ? (q.n ?? 0) : (q.answerIndex ?? 0);
}

/** One deterministic wrong value, used by tests and the reveal feedback. */
export function wrongValue(q: NumberQuestion, random: Random): number {
  if (q.type === "write") {
    let delta = (q.n ?? 0) + (random() < 0.5 ? -1 : 1) * (1 + Math.floor(random() * 3));
    if (delta < 0 || delta === q.n) delta = (q.n ?? 0) + 2;
    return Math.min(99, delta);
  }
  const size = q.options?.length ?? 1;
  return ((q.answerIndex ?? 0) + 1 + Math.floor(random() * Math.max(1, size - 1))) % size;
}

/** Human-readable correct answer for the feedback line. */
export function answerText(q: NumberQuestion): string {
  if (q.type === "spell") return wordFor(q.n ?? 0);
  if (q.type === "money") return rupiah(q.n ?? 0);
  if (q.type === "compare") return `${q.options?.[q.answerIndex ?? 0] ?? ""} (${q.left ?? 0} vs ${q.right ?? 0})`;
  if (q.type === "write") return String(q.n ?? 0);
  return `${q.n ?? 0} (${wordFor(q.n ?? 0)})`;
}
