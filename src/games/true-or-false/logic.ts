/*
 * Pure True or False rules, campaign helpers and endless deck builder,
 * ported from Gaming/true-or-false.js. No Phaser, no DOM: reused by the
 * scene, the level campaign and the unit tests.
 */

export const TOTAL = 10;
export const LIVES = 3;
export const CAMPAIGN_LEVELS = 100;
/** Legacy auto-advance delay after an answer is revealed. */
export const REVEAL_AUTO_MS = 5500;

export type TfDifficulty = 1 | 2 | 3;

/** One statement: q = statement, a = key (true means fact), d = 1-3, c = topic, w = explanation. */
export interface TfQuestion {
  q: string;
  a: boolean;
  d: TfDifficulty;
  c: string;
  w: string;
}

export interface TfDeck {
  deck: TfQuestion[];
  timeLimit: number;
}

export const DIFF_NAME: Readonly<Record<TfDifficulty, string>> = {
  1: "Mudah",
  2: "Sedang",
  3: "Sulit",
};

export function isTfDifficulty(value: unknown): value is TfDifficulty {
  return value === 1 || value === 2 || value === 3;
}

/** Per-question seconds, verbatim from the legacy timeFor(). */
export function timeFor(level: number): number {
  if (level <= 10) return 10;
  if (level <= 25) return 9;
  if (level <= 40) return 8;
  if (level <= 60) return 7;
  if (level <= 80) return 7;
  return 6;
}

const PLANS: readonly (readonly TfDifficulty[])[] = [
  [1, 1, 1, 1, 1, 1, 1, 2, 2, 2],
  [1, 1, 1, 1, 2, 2, 2, 2, 2, 3],
  [1, 1, 2, 2, 2, 2, 2, 3, 3, 3],
  [1, 2, 2, 2, 2, 3, 3, 3, 3, 3],
  [2, 2, 2, 3, 3, 3, 3, 3, 3, 3],
  [2, 3, 3, 3, 3, 3, 3, 3, 3, 3],
];

/** Difficulty mix per level, verbatim from the legacy diffPlan(). */
export function difficultyPlan(level: number): TfDifficulty[] {
  const band = level <= 10 ? 0 : level <= 25 ? 1 : level <= 40 ? 2 : level <= 60 ? 3 : level <= 80 ? 4 : 5;
  return [...(PLANS[band] ?? [])];
}

function clampDifficulty(value: number): TfDifficulty {
  if (value <= 1) return 1;
  if (value >= 3) return 3;
  return value === 2 ? 2 : 1;
}

/* --------------------------- seeded randomness --------------------------- */

/** mulberry32: small, fast, deterministic across runs and platforms. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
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

/**
 * Endless deck for level 101+, ported from generateEndlessDeck(): five facts
 * and five myths, difficulty following the campaign curve. The legacy
 * Math.random shuffles become a seeded RNG, so the same level index always
 * deals the same questions.
 */
export function buildEndlessDeck(level: number, bank: readonly TfQuestion[]): TfDeck {
  const random = createSeededRandom((level * 2654435761) >>> 0);
  const diffCap = level > 130 ? 3 : 2;
  const plan = shuffleWith(
    difficultyPlan(Math.min(level, CAMPAIGN_LEVELS)).map((d) => clampDifficulty(d + (level > 120 ? 1 : 0))),
    random,
  );
  const wantAns = shuffleWith(
    Array.from({ length: TOTAL }, (_, index) => index < TOTAL / 2),
    random,
  );
  const used = new Set<number>();
  const deck: TfQuestion[] = [];

  for (let index = 0; index < TOTAL; index += 1) {
    const want = wantAns[index] ?? false;
    const preferred = plan[index] ?? clampDifficulty(diffCap);
    let pool: number[] = [];
    const collect = (accept: (item: TfQuestion) => boolean): void => {
      pool = [];
      bank.forEach((item, bankIndex) => {
        if (!used.has(bankIndex) && accept(item)) pool.push(bankIndex);
      });
    };
    collect((item) => item.a === want && item.d === preferred);
    if (pool.length === 0) collect((item) => item.a === want && Math.abs(item.d - preferred) <= 1);
    if (pool.length === 0) collect((item) => item.a === want);
    if (pool.length === 0) collect(() => true);

    const pick = pool[Math.floor(random() * pool.length)] ?? 0;
    used.add(pick);
    const item = bank[pick];
    if (item) deck.push({ ...item });
  }

  return {
    deck,
    timeLimit: Math.max(5, timeFor(Math.min(level, CAMPAIGN_LEVELS)) - (level > 120 ? 1 : 0)),
  };
}

/** True when a question entry carries every field the board needs. */
export function isQuestionValid(question: Partial<TfQuestion> | null | undefined): question is TfQuestion {
  return (
    !!question &&
    typeof question.q === "string" &&
    question.q.trim().length > 0 &&
    typeof question.a === "boolean" &&
    isTfDifficulty(question.d) &&
    typeof question.c === "string" &&
    question.c.trim().length > 0 &&
    typeof question.w === "string" &&
    question.w.trim().length > 0
  );
}
