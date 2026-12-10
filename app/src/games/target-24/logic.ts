/*
 * Pure Target 24 rules, solver and endless generator, ported from
 * Gaming/target-24.js. No Phaser, no DOM: shared by the session, the scene,
 * the level campaign and unit tests.
 *
 * Combine four numbers with + - x / to reach exactly 24. Fractions are
 * allowed and division by zero is blocked.
 */

export const TARGET = 24;
/** Handcrafted levels shipped before the endless generator takes over. */
export const CAMPAIGN_LEVELS = 100;
export const TIME_LIMIT_SECONDS = 100;
export const EPS = 1e-6;

export type Op = "+" | "-" | "x" | "/";
export const OPS: readonly Op[] = ["+", "-", "x", "/"];

export function applyOp(a: number, b: number, op: Op): number {
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "x":
      return a * b;
    case "/":
      return Math.abs(b) > EPS ? a / b : Number.NaN;
    default:
      return Number.NaN;
  }
}

/** Legacy number label: integers stay whole, fractions round to 2 decimals. */
export function fmt(value: number): string {
  if (Math.abs(value - Math.round(value)) < EPS) return String(Math.round(value));
  return String(Math.round(value * 100) / 100);
}

/** Legacy exhaustive check: can these numbers reach the target? */
export function solvable(nums: readonly number[], target = TARGET): boolean {
  if (nums.length === 1) {
    const only = nums[0];
    return only !== undefined && Math.abs(only - target) < EPS;
  }
  for (let i = 0; i < nums.length; i += 1) {
    for (let j = 0; j < nums.length; j += 1) {
      if (i === j) continue;
      const a = nums[i];
      const b = nums[j];
      if (a === undefined || b === undefined) continue;
      const rest = nums.filter((_, k) => k !== i && k !== j);
      const candidates = [a + b, a - b, a * b];
      if (Math.abs(b) > EPS) candidates.push(a / b);
      for (const candidate of candidates) {
        if (solvable([...rest, candidate], target)) return true;
      }
    }
  }
  return false;
}

/**
 * One merge of the tile list: indices refer to the list at that moment and the
 * merged value is appended at the end, exactly like the legacy board.
 */
export interface MergeStep {
  a: number;
  b: number;
  op: Op;
}

/**
 * First-step hint and witness solver. Returns every merge needed to reach the
 * target, or null. Indices stay valid while the steps are followed in order.
 */
export function solveSteps(nums: readonly number[], target = TARGET): MergeStep[] | null {
  const go = (items: readonly number[]): MergeStep[] | null => {
    if (items.length === 1) {
      const only = items[0];
      return only !== undefined && Math.abs(only - target) < EPS ? [] : null;
    }
    for (let i = 0; i < items.length; i += 1) {
      for (let j = 0; j < items.length; j += 1) {
        if (i === j) continue;
        const a = items[i];
        const b = items[j];
        if (a === undefined || b === undefined) continue;
        const rest = items.filter((_, k) => k !== i && k !== j);
        const candidates: Array<{ v: number; op: Op }> = [
          { v: a + b, op: "+" },
          { v: a - b, op: "-" },
          { v: a * b, op: "x" },
        ];
        if (Math.abs(b) > EPS) candidates.push({ v: a / b, op: "/" });
        for (const candidate of candidates) {
          const tail = go([...rest, candidate.v]);
          if (tail) return [{ a: i, b: j, op: candidate.op }, ...tail];
        }
      }
    }
    return null;
  };
  return go(nums);
}

interface ExprItem {
  v: number;
  s: string;
}

/** Legacy solveExpr: a readable parenthesised expression, or "". */
export function solveExpr(nums: readonly number[], target = TARGET): string {
  const go = (items: readonly ExprItem[]): string => {
    if (items.length === 1) {
      const only = items[0];
      return only && Math.abs(only.v - target) < EPS ? only.s : "";
    }
    for (let i = 0; i < items.length; i += 1) {
      for (let j = 0; j < items.length; j += 1) {
        if (i === j) continue;
        const a = items[i];
        const b = items[j];
        if (!a || !b) continue;
        const rest = items.filter((_, k) => k !== i && k !== j);
        const candidates: Array<{ v: number; op: Op }> = [
          { v: a.v + b.v, op: "+" },
          { v: a.v - b.v, op: "-" },
          { v: a.v * b.v, op: "x" },
        ];
        if (Math.abs(b.v) > EPS) candidates.push({ v: a.v / b.v, op: "/" });
        for (const candidate of candidates) {
          const expr = go([...rest, { v: candidate.v, s: `(${a.s} ${candidate.op} ${b.s})` }]);
          if (expr) return expr;
        }
      }
    }
    return "";
  };
  return go(nums.map((v) => ({ v, s: fmt(v) })));
}

/** mulberry32 - deterministic RNG shared by the endless generator and tests. */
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

/**
 * Legacy endless puzzle (level 101+): seeded four-number draw from 1..13,
 * retried until the exhaustive solver confirms it. Never uses Math.random.
 */
export function generateEndlessPuzzle(level: number): number[] {
  const rng = mulberry32(((level * 2654435761) ^ 0x24d24) >>> 0);
  for (let tries = 0; tries < 500; tries += 1) {
    const nums: number[] = [];
    for (let i = 0; i < 4; i += 1) nums.push(1 + Math.floor(rng() * 13));
    if (solvable(nums)) return nums;
  }
  return [3, 3, 8, 8];
}
