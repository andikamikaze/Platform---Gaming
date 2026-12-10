/*
 * Pure Count the Cube rules ported from Gaming/count-the-cube.js. No Phaser,
 * no DOM: reused by the scene, the campaign validator and unit tests.
 *
 * A level is a column-height map on an n x n grid. The player sees the stack
 * from one isometric angle (it can be rotated) and must count every cube,
 * including the ones hidden behind taller columns. The answer is always the
 * sum of the column heights, so every valid level has exactly one solution.
 */

export const CAMPAIGN_LEVELS = 100;
export const LIVES = 3;
export const MAX_HEIGHT = 8;
/** Legacy answer input was capped at three digits. */
export const MAX_ANSWER = 999;

/** One curated 3D stack. Plain serialisable data. */
export interface CountCubeLevel {
  /** Grid edge length: 3, 4 or 5 columns per side. */
  n: number;
  /** Column heights, indexed h[x * n + y]. */
  heights: number[];
  hint: string;
}

/** Legacy LEVELS entry shape (id + stack + hint). */
export interface LegacyCountCubeLevel {
  id: number;
  n: number;
  heights: number[];
  hint?: string;
}

/** Endless tuning for one level number (legacy endlessConfig). */
export interface EndlessConfig {
  n: number;
  maxH: number;
  minTotal: number;
  minFilled: number;
}

/** Number of cubes in a stack: the sum of its column heights. */
export function total(heights: readonly number[]): number {
  return heights.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
}

/** Rotates the height map 90 degrees (legacy rotateHeights). */
export function rotateHeights(heights: readonly number[], n: number): number[] {
  const out = new Array<number>(n * n).fill(0);
  for (let x = 0; x < n; x += 1) {
    for (let y = 0; y < n; y += 1) {
      const value = heights[x * n + y] ?? 0;
      out[y * n + (n - 1 - x)] = value;
    }
  }
  return out;
}

/** Rotates the view `turn` quarter turns (0-3), never mutating the input. */
export function rotated(heights: readonly number[], n: number, turn: number): number[] {
  let out = [...heights];
  const steps = ((turn % 4) + 4) % 4;
  for (let step = 0; step < steps; step += 1) out = rotateHeights(out, n);
  return out;
}

/** True when at least one column is partially occluded from the default view. */
export function hasHidden(heights: readonly number[], n: number): boolean {
  for (let x = 0; x < n; x += 1) {
    for (let y = 0; y < n; y += 1) {
      const value = heights[x * n + y] ?? 0;
      if (value === 0) continue;
      const aheadX = x + 1 < n ? (heights[(x + 1) * n + y] ?? 0) : 0;
      const aheadY = y + 1 < n ? (heights[x * n + y + 1] ?? 0) : 0;
      if (aheadX >= value || aheadY >= value) return true;
    }
  }
  return false;
}

/** The one and only correct count for a level. */
export function answer(level: CountCubeLevel): number {
  return total(level.heights);
}

/**
 * Counting puzzles have a single numeric solution (the total). Returns 1 for
 * a valid level and 0 for a broken or empty one so the campaign harness can
 * verify uniqueness.
 */
export function countSolutions(level: CountCubeLevel): number {
  return isValidLevel(level) && answer(level) > 0 ? 1 : 0;
}

/** Human-readable structural problems; empty when the level is playable. */
export function levelProblems(level: CountCubeLevel): string[] {
  const problems: string[] = [];
  const { n, heights } = level;

  if (!Number.isInteger(n) || n < 3 || n > 5) {
    problems.push(`Grid size ${n} must be 3, 4 or 5.`);
  }
  if (!Array.isArray(heights)) {
    problems.push("Heights must be an array of column heights.");
  } else {
    if (Number.isInteger(n) && n >= 1 && heights.length !== n * n) {
      problems.push(`Expected ${n * n} columns, got ${heights.length}.`);
    }
    if (!heights.every((value) => Number.isInteger(value) && value >= 0 && value <= MAX_HEIGHT)) {
      problems.push(`Column heights must be whole numbers 0-${MAX_HEIGHT}.`);
    }
    const cubes = total(heights);
    if (cubes === 0) problems.push("The stack has no cubes.");
    if (cubes > MAX_ANSWER) problems.push(`The stack has more than ${MAX_ANSWER} cubes.`);
  }
  if (typeof level.hint !== "string" || level.hint.trim() === "") {
    problems.push("The level needs a hint.");
  }
  return problems;
}

export function isValidLevel(level: CountCubeLevel): boolean {
  return levelProblems(level).length === 0;
}

/** Normalises a legacy LEVELS entry into campaign data. */
export function normalizeLevel(def: LegacyCountCubeLevel): CountCubeLevel {
  return {
    n: def.n,
    heights: [...def.heights],
    hint: def.hint ?? "",
  };
}

/* ------------------------------- endless 101+ ------------------------------- */

/** Legacy LCG used for deterministic endless levels. */
export function makeRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function seededInt(random: () => number, a: number, b: number): number {
  return a + Math.floor(random() * (b - a + 1));
}

/** Difficulty envelope for an endless level (ported from endlessConfig). */
export function endlessConfig(levelNum: number): EndlessConfig {
  const step = Math.max(0, levelNum - 101);
  /* Legacy keeps 5x5 for readability; difficulty comes from density/height. */
  const n = 5;
  const maxH = Math.min(8, 5 + Math.floor(step / 25));
  const minTotal = Math.min(90, 55 + Math.floor(step * 0.6));
  const minFilled = Math.min(n * n, Math.ceil(n * n * (0.72 + Math.min(0.18, step * 0.002))));
  return { n, maxH, minTotal, minFilled };
}

/**
 * Deterministic endless stack for level 101+, ported from the legacy
 * generateEndlessLevel(): seeded rolls retried until the stack is dense,
 * tall enough and has hidden columns.
 */
export function generateEndlessLevel(levelNum: number): CountCubeLevel {
  const { n, maxH, minTotal, minFilled } = endlessConfig(levelNum);
  const random = makeRng((levelNum * 2654435761) ^ 0xc0ffee);

  for (let attempt = 0; attempt < 120; attempt += 1) {
    const heights: number[] = [];
    for (let index = 0; index < n * n; index += 1) heights.push(seededInt(random, 0, maxH));
    const cubes = total(heights);
    const filled = heights.filter((value) => value > 0).length;
    const tall = heights.filter((value) => value >= 3).length;
    if (cubes >= minTotal && cubes <= 140 && filled >= minFilled && tall >= 3 && hasHidden(heights, n)) {
      return { n, heights, hint: "Endless: count every cube." };
    }
  }

  /* Deterministic fallback (legacy): a dense board with a tall centre. */
  const heights = new Array<number>(n * n).fill(4);
  const centre = Math.floor(n / 2);
  heights[centre * n + centre] = Math.min(8, maxH);
  heights[0] = Math.max(1, maxH - 1);
  heights[n * n - 1] = Math.max(1, maxH - 2);
  return { n, heights, hint: "Endless: count every cube." };
}

/** Difficulty curve for the HUD/audit page: one step every ten levels. */
export function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}
