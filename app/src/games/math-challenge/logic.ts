/*
 * Pure Math Challenge rules and question generator, ported from
 * Gaming/math-challenge.js. No Phaser, no DOM: shared by the session, the
 * scene, the level campaign and the unit tests.
 *
 * A level is a 10-question arithmetic pack with 3 lives and 10 seconds per
 * question. Questions scale from single-digit sums to multi-digit
 * multiplication and division.
 */

export const TARGET = 10;
export const LIVES = 3;
export const TIME_LIMIT = 10;
export const CAMPAIGN_LEVELS = 100;

export type MathOp = "+" | "-" | "*" | "/";

/** `[a, op, b]` - the operand pair and operator used by the legacy packs. */
export type QuestionSpec = readonly [number, MathOp, number];

export interface MathQuestion {
  /** Rendered prompt, e.g. "7 × 8 = ?". */
  text: string;
  answer: number;
  /** Four unique, non-negative choices (sorted for handcrafted levels). */
  options: number[];
  /** Prompt without the trailing "= ?" - shown by the hint feature. */
  hint: string;
}

export const OP_SYMBOL: Readonly<Record<MathOp, string>> = {
  "+": "+",
  "-": "-",
  "*": "\u00d7",
  "/": "\u00f7",
};

/** Evaluates a spec exactly like the legacy materializer (integer division). */
export function evaluateSpec(spec: QuestionSpec): number {
  const [a, op, b] = spec;
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return b === 0 ? Number.NaN : Math.floor(a / b);
  }
}

/**
 * Legacy materializeQuestion: compute the answer and grow a 4-option set
 * from small deltas, skipping negative choices. Handcrafted levels keep the
 * ascending sort; the endless generator shuffles afterwards.
 */
export function materializeQuestion(spec: QuestionSpec): MathQuestion {
  const [a, op, b] = spec;
  const answer = evaluateSpec(spec);
  const symbol = OP_SYMBOL[op];
  const options = new Set<number>([answer]);
  const deltas = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 10, -10, 6, -6, 7, -7];
  for (const delta of deltas) {
    if (options.size >= 4) break;
    const value = answer + delta;
    if (value >= 0 && value !== answer) options.add(value);
  }
  let extra = 8;
  while (options.size < 4) {
    const value = answer + extra;
    if (value >= 0 && !options.has(value)) options.add(value);
    extra += 1;
  }
  const sorted = [...options].slice(0, 4).sort((x, y) => x - y);
  return {
    text: `${a} ${symbol} ${b} = ?`,
    answer,
    options: sorted,
    hint: `${a} ${symbol} ${b}`,
  };
}

/* --------------------------- seeded randomness --------------------------- */

/** mulberry32: small, fast, deterministic across runs and platforms. */
export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Inclusive integer range, matching the legacy rnd(). */
export function rnd(min: number, max: number, random: () => number): number {
  return min + Math.floor(random() * (max - min + 1));
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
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

/* --------------------------- question generators -------------------------- */

/**
 * Endless pack for level 101+, ported from generateEndlessLevel(). The
 * legacy Math.random draw becomes a seeded RNG keyed by the level number, so
 * the same level always deals the same questions. Spec draws happen first,
 * then the option shuffles, exactly like the legacy call order.
 */
export function generateEndlessQuestions(level: number): MathQuestion[] {
  const n = Math.max(101, Math.floor(level));
  const random = mulberry32((n * 1103515245 + 12345) >>> 0);
  const tier = Math.min(8, Math.floor((n - 101) / 10));
  const specs: QuestionSpec[] = [];

  for (let i = 0; i < TARGET; i += 1) {
    const roll = random();
    let spec: QuestionSpec;
    if (tier <= 1) {
      const kind = i % 4;
      if (kind === 0) {
        spec = [rnd(20 + tier * 20, 120 + tier * 30, random), "+", rnd(15 + tier * 10, 90 + tier * 20, random)];
      } else if (kind === 1) {
        const a = rnd(60 + tier * 20, 180 + tier * 30, random);
        spec = [a, "-", rnd(15, a - 5, random)];
      } else if (kind === 2) {
        spec = [rnd(6, 12 + tier, random), "*", rnd(3, 9 + Math.min(3, tier), random)];
      } else {
        const b = rnd(3, 9 + tier, random);
        spec = [b * rnd(4, 12 + tier, random), "/", b];
      }
    } else if (tier <= 4) {
      const kind = i % 4;
      if (kind === 0) {
        spec = [rnd(100, 500 + tier * 40, random), "+", rnd(50, 350 + tier * 30, random)];
      } else if (kind === 1) {
        const a = rnd(200, 700 + tier * 40, random);
        spec = [a, "-", rnd(50, a - 20, random)];
      } else if (kind === 2) {
        spec = [rnd(12, 20 + tier, random), "*", rnd(4, 12, random)];
      } else {
        const b = rnd(6, 15 + tier, random);
        spec = [b * rnd(6, 20 + tier, random), "/", b];
      }
    } else {
      const kind = i % 4;
      if (kind === 0) {
        spec = [rnd(250, 900, random), "+", rnd(120, 700, random)];
      } else if (kind === 1) {
        const a = rnd(400, 1200, random);
        spec = [a, "-", rnd(100, a - 30, random)];
      } else if (kind === 2) {
        spec = [rnd(15, 30, random), "*", rnd(5, 15, random)];
      } else {
        const b = rnd(8, 25, random);
        spec = [b * rnd(8, 30, random), "/", b];
      }
    }
    // Small deterministic variation so packs differ.
    if (roll < 0.08 && spec[1] !== "/") spec = [spec[0] + 1, spec[1], spec[2]];
    specs.push(spec);
  }

  return specs.map((spec) => {
    const question = materializeQuestion(spec);
    return { ...question, options: shuffle(question.options, random) };
  });
}

/**
 * Legacy single-question generator kept for compatibility. It needs an RNG:
 * pass a seeded one - campaign data never uses Math.random.
 */
export function makeQuestion(step: number, random: () => number): MathQuestion {
  const tier = Math.min(4, Math.floor(step / 3));
  let a: number;
  let b: number;
  let op: MathOp;
  if (tier === 0) {
    op = "+";
    a = rnd(2, 9, random);
    b = rnd(2, 9, random);
  } else if (tier === 1) {
    op = "-";
    a = rnd(6, 15, random);
    b = rnd(2, 5, random);
  } else if (tier === 2) {
    op = "*";
    a = rnd(2, 9, random);
    b = rnd(2, 6, random);
  } else if (tier === 3) {
    op = "+";
    a = rnd(12, 40, random);
    b = rnd(12, 40, random);
  } else {
    const divisor = rnd(2, 9, random);
    a = divisor * rnd(2, 9, random);
    b = divisor;
    op = "/";
  }
  return materializeQuestion([a, op, b]);
}

/** True when a question carries every field the board needs. */
export function isQuestionValid(question: MathQuestion | null | undefined): question is MathQuestion {
  if (!question) return false;
  if (typeof question.text !== "string" || question.text.trim().length === 0) return false;
  if (!Number.isInteger(question.answer)) return false;
  if (!Array.isArray(question.options) || question.options.length !== 4) return false;
  if (new Set(question.options).size !== 4) return false;
  if (!question.options.every((option) => Number.isInteger(option) && option >= 0)) return false;
  if (!question.options.includes(question.answer)) return false;
  return typeof question.hint === "string" && question.hint.trim().length > 0;
}
