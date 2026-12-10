/*
 * Pure Water Sort rules, solver and deal generator, ported from
 * Gaming/water-sort.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export const CAP = 4;
export const EMPTIES = 2;
export const MAX_COLORS = 7;

/** Legacy liquid palette (same hues as the DOM version). */
export const HUES = [0xef4444, 0x3b82f6, 0xfacc15, 0xa855f7, 0xfb923c, 0x22c55e, 0xec4899] as const;

export type Bottles = number[][];

export interface PourMove {
  s: number;
  d: number;
  n: number;
}

/** Length of the same-color run sitting on top of a bottle. */
export function topRun(bottle: readonly number[]): number {
  const last = bottle[bottle.length - 1];
  if (last === undefined) return 0;
  let run = 1;
  for (let i = bottle.length - 2; i >= 0 && bottle[i] === last; i -= 1) run += 1;
  return run;
}

/** Units that could legally pour from `s` into `d` (0 when the move is invalid). */
export function pourAmount(bottles: readonly (readonly number[])[], s: number, d: number): number {
  if (s === d) return 0;
  const src = bottles[s];
  const dst = bottles[d];
  if (!src || !dst || src.length === 0 || dst.length >= CAP) return 0;
  const srcTop = src[src.length - 1];
  const dstTop = dst[dst.length - 1];
  if (srcTop === undefined) return 0;
  if (dst.length > 0 && dstTop !== srcTop) return 0;
  return Math.min(topRun(src), CAP - dst.length);
}

/** Immutable pour: returns a fresh board with `n` units moved from `s` to `d`. */
export function applyPour(bottles: Bottles, s: number, d: number, n: number): Bottles {
  const next = bottles.map((bottle) => bottle.slice());
  const src = next[s];
  const dst = next[d];
  if (!src || !dst) return next;
  for (let i = 0; i < n; i += 1) {
    const value = src.pop();
    if (value !== undefined) dst.push(value);
  }
  return next;
}

export function bottleDone(bottle: readonly number[]): boolean {
  if (bottle.length === 0) return true;
  if (bottle.length !== CAP) return false;
  const first = bottle[0];
  return first !== undefined && bottle.every((value) => value === first);
}

export function isSolved(bottles: readonly (readonly number[])[]): boolean {
  return bottles.every((bottle) => bottleDone(bottle));
}

export function hasLegalMove(bottles: readonly (readonly number[])[]): boolean {
  for (let s = 0; s < bottles.length; s += 1) {
    for (let d = 0; d < bottles.length; d += 1) {
      if (pourAmount(bottles, s, d) > 0) return true;
    }
  }
  return false;
}

export function legalMoves(bottles: readonly (readonly number[])[]): PourMove[] {
  const moves: PourMove[] = [];
  for (let s = 0; s < bottles.length; s += 1) {
    for (let d = 0; d < bottles.length; d += 1) {
      const n = pourAmount(bottles, s, d);
      if (n > 0) moves.push({ s, d, n });
    }
  }
  return moves;
}

export function cloneBottles(bottles: readonly (readonly number[])[]): Bottles {
  return bottles.map((bottle) => bottle.slice());
}

/**
 * Canonical key: bottle order does not matter, so symmetric states dedupe.
 * Same trick as the legacy solver.
 */
export function stateKey(bottles: readonly (readonly number[])[]): string {
  return bottles.map((bottle) => bottle.join("")).sort().join("|");
}

function pourFast(bottles: Bottles, s: number, d: number, n: number): Bottles {
  const src = bottles[s];
  const dst = bottles[d];
  if (!src || !dst) return bottles;
  const next = bottles.slice();
  next[s] = src.slice(0, src.length - n);
  next[d] = dst.concat(src.slice(src.length - n));
  return next;
}

/**
 * DFS solver with move ordering and pruning, ported from the legacy game.
 * Returns the move list for one solution, or null when the budget runs out.
 */
export function solve(bottles: readonly (readonly number[])[], budget = 80000): PourMove[] | null {
  const start = cloneBottles(bottles);
  if (isSolved(start)) return [];
  const seen = new Set<string>([stateKey(start)]);
  const path: PourMove[] = [];
  let nodes = 0;

  const dfs = (state: Bottles, depth: number): boolean => {
    nodes += 1;
    if (depth > 120 || nodes > budget) return false;
    const candidates: Array<PourMove & { score: number }> = [];
    for (let s = 0; s < state.length; s += 1) {
      const src = state[s];
      if (!src || src.length === 0) continue;
      const first = src[0];
      const uniform = src.every((value) => value === first);
      if (uniform && src.length === CAP) continue; // already finished: never take it apart
      for (let d = 0; d < state.length; d += 1) {
        const n = pourAmount(state, s, d);
        if (n === 0) continue;
        const dst = state[d];
        if (!dst) continue;
        if (uniform && dst.length === 0) continue; // moving a uniform bottle to empty is a no-op
        let score = 0;
        if (dst.length > 0) score += 2; // merge into the same color first
        const dstFirst = dst[0];
        if (dst.length + n === CAP && (dst.length === 0 || dst.every((value) => value === dstFirst))) score += 3;
        if (n === src.length) score += 1; // emptying the source is usually good
        candidates.push({ s, d, n, score });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    for (const move of candidates) {
      const next = pourFast(state, move.s, move.d, move.n);
      const key = stateKey(next);
      if (seen.has(key)) continue;
      seen.add(key);
      path.push({ s: move.s, d: move.d, n: move.n });
      if (isSolved(next)) return true;
      if (dfs(next, depth + 1)) return true;
      path.pop();
    }
    return false;
  };

  return dfs(start, 0) ? path.slice() : null;
}

/** Seeded RNG (mulberry32) so every deal is reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 3 colors at level 1, growing every two levels, capped at 7. */
export function colorsForLevel(level: number): number {
  return Math.min(3 + Math.floor((Math.max(1, level) - 1) / 2), MAX_COLORS);
}

export interface Deal {
  bottles: Bottles;
  colors: number;
  par: number;
}

/** Deterministic, solver-verified deal used by the endless generator (101+). */
export function makeDeal(level: number, seed: number): Deal {
  const rng = mulberry32(seed);
  const colors = colorsForLevel(level);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const pool: number[] = [];
    for (let color = 0; color < colors; color += 1) {
      for (let unit = 0; unit < CAP; unit += 1) pool.push(color);
    }
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const a = pool[i];
      const b = pool[j];
      if (a === undefined || b === undefined) continue;
      pool[i] = b;
      pool[j] = a;
    }
    const bottles: Bottles = [];
    for (let bottle = 0; bottle < colors; bottle += 1) {
      bottles.push(pool.slice(bottle * CAP, bottle * CAP + CAP));
    }
    for (let empty = 0; empty < EMPTIES; empty += 1) bottles.push([]);
    if (bottles.some((bottle) => bottle.length === CAP && bottle.every((value) => value === bottle[0]))) {
      continue;
    }
    const solution = solve(bottles);
    if (solution && solution.length >= colors + 2) return { bottles, colors, par: solution.length };
  }

  // Fallback: a trivial deal that is solvable in two pours.
  const bottles: Bottles = [];
  for (let color = 0; color < colors; color += 1) bottles.push(Array<number>(CAP).fill(color));
  bottles.push([], []);
  const mixed = applyPour(applyPour(bottles, 0, colors, 1), 1, colors + 1, 1);
  return { bottles: mixed, colors, par: 2 };
}
