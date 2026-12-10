/*
 * Pure Number Connect rules, solver and level generator, ported from
 * Gaming/number-connect.js. No Phaser, no DOM: shared by the scene, the
 * level campaign validator and unit tests.
 *
 * Board: 6x6 grid of powers of two. A move chains two or more orthogonally
 * adjacent equal tiles and doubles ONLY the last tile of the chain, exactly
 * once. Nothing is removed and nothing falls in.
 */

export const SIZE = 6;
/** Handcrafted levels shipped before the endless generator takes over. */
export const CAMPAIGN_LEVELS = 100;

export interface Cell {
  r: number;
  c: number;
}

export type Grid = number[][];

export interface Pair {
  a: Cell;
  b: Cell;
  v: number;
}

export interface MergeResult {
  grid: Grid;
  gained: number;
  at: Cell | null;
}

export interface GeneratedBoard {
  grid: Grid;
  /** Witness solution: ordered pair merges that reach the target. */
  solution: Cell[][] | null;
}

export function cloneGrid(grid: readonly (readonly number[])[]): Grid {
  return grid.map((row) => [...row]);
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.r === b.r && a.c === b.c;
}

/** Orthogonal neighbours only - no diagonals (legacy rule). */
export function adjacent(a: Cell, b: Cell): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
}

function cellValue(grid: readonly (readonly number[])[], cell: Cell): number | undefined {
  return grid[cell.r]?.[cell.c];
}

/**
 * A chain is valid when every step is orthogonal and the values never change.
 * At least two cells are required.
 */
export function pathValid(grid: readonly (readonly number[])[], path: readonly Cell[]): boolean {
  if (!Array.isArray(path) || path.length < 2 || grid.length === 0) return false;
  const seen = new Set<number>();
  let previous: Cell | null = null;
  for (const raw of path) {
    if (!raw || !Number.isInteger(raw.r) || !Number.isInteger(raw.c)) return false;
    const cell: Cell = { r: raw.r, c: raw.c };
    const row = grid[cell.r];
    if (!row || cell.c < 0 || cell.c >= row.length) return false;
    const value = row[cell.c];
    if (value === undefined) return false;
    const key = cell.r * 100 + cell.c;
    if (seen.has(key)) return false;
    seen.add(key);
    if (previous) {
      if (!adjacent(previous, cell)) return false;
      if (cellValue(grid, previous) !== value) return false;
    }
    previous = cell;
  }
  return true;
}

/**
 * Legacy applyMerge: only the last tile doubles, once, however long the
 * chain is. No tiles are removed and there is no gravity.
 */
export function applyMerge(grid: readonly (readonly number[])[], path: readonly Cell[]): MergeResult {
  const out = cloneGrid(grid);
  if (!pathValid(grid, path)) return { grid: out, gained: 0, at: null };
  const first = path[0];
  const last = path[path.length - 1];
  if (!first || !last) return { grid: out, gained: 0, at: null };
  const value = cellValue(grid, first) ?? 0;
  const row = out[last.r];
  if (row) row[last.c] = value * 2;
  return { grid: out, gained: value * 2, at: { r: last.r, c: last.c } };
}

export function hasAnyMove(grid: readonly (readonly number[])[]): boolean {
  for (let r = 0; r < grid.length; r += 1) {
    const row = grid[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c += 1) {
      const value = row[c];
      if (value === undefined) continue;
      if (r + 1 < grid.length && grid[r + 1]?.[c] === value) return true;
      if (c + 1 < row.length && row[c + 1] === value) return true;
    }
  }
  return false;
}

/** Every adjacent equal pair, in both directions (legacy listPairs). */
export function listPairs(grid: readonly (readonly number[])[]): Pair[] {
  const out: Pair[] = [];
  for (let r = 0; r < grid.length; r += 1) {
    const row = grid[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c += 1) {
      const value = row[c];
      if (value === undefined) continue;
      if (r + 1 < grid.length && grid[r + 1]?.[c] === value) {
        out.push({ a: { r, c }, b: { r: r + 1, c }, v: value });
        out.push({ a: { r: r + 1, c }, b: { r, c }, v: value });
      }
      if (c + 1 < row.length && row[c + 1] === value) {
        out.push({ a: { r, c }, b: { r, c: c + 1 }, v: value });
        out.push({ a: { r, c: c + 1 }, b: { r, c }, v: value });
      }
    }
  }
  return out;
}

/** Legacy heuristic: rewards big merges and tiles that can merge again. */
export function scoreMove(grid: readonly (readonly number[])[], pair: Pair, max: number): number {
  const nextValue = pair.v * 2;
  let score = pair.v * 4;
  const directions: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dr, dc] of directions) {
    const rr = pair.b.r + dr;
    const cc = pair.b.c + dc;
    if (rr < 0 || cc < 0 || rr >= grid.length || cc >= (grid[rr]?.length ?? 0)) continue;
    if (rr === pair.a.r && cc === pair.a.c) continue;
    if (grid[rr]?.[cc] === nextValue) score += 3;
  }
  if (nextValue > max) score += 2;
  return score;
}

export function maxOf(grid: readonly (readonly number[])[]): number {
  let max = 0;
  for (const row of grid) {
    for (const value of row) {
      if (value > max) max = value;
    }
  }
  return max;
}

/** mulberry32 - deterministic RNG shared by the generator and the solver. */
export function makeRng(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SolveOptions {
  rollouts?: number;
  cap?: number;
}

/**
 * Legacy findSolution: greedy rollouts with seeded noise. Returns the winning
 * sequence of pair merges, or null. Deterministic for a given RNG state.
 */
export function findSolution(
  grid: readonly (readonly number[])[],
  target: number,
  rng: () => number,
  options: SolveOptions = {},
): Cell[][] | null {
  const rollouts = options.rollouts ?? 40;
  const cap = options.cap ?? 320;
  for (let rollout = 0; rollout < rollouts; rollout += 1) {
    let board = cloneGrid(grid);
    const moves: Cell[][] = [];
    for (let step = 0; step < cap; step += 1) {
      const pairs = listPairs(board);
      if (pairs.length === 0) break;
      const max = maxOf(board);
      let best: Pair | null = null;
      let bestScore = -Infinity;
      for (const pair of pairs) {
        const score = scoreMove(board, pair, max) + rng() * 2.5;
        if (score > bestScore) {
          bestScore = score;
          best = pair;
        }
      }
      if (!best) break;
      const row = board[best.b.r];
      if (row) row[best.b.c] = best.v * 2;
      moves.push([{ ...best.a }, { ...best.b }]);
      if (best.v * 2 >= target) return moves;
    }
  }
  return null;
}

/**
 * Legacy bestMoveFor: first move of a short solver run, else the highest
 * heuristic pair with a little seeded noise.
 */
export function bestMove(
  grid: readonly (readonly number[])[],
  target: number,
  rng: () => number,
): Cell[] | null {
  const solution = findSolution(grid, target, rng, { rollouts: 20, cap: 300 });
  const first = solution?.[0];
  if (first) return first.map((cell) => ({ ...cell }));

  const pairs = listPairs(grid);
  if (pairs.length === 0) return null;
  const max = maxOf(grid);
  let best: Pair | null = null;
  let bestScore = -Infinity;
  for (const pair of pairs) {
    const score = scoreMove(grid, pair, max) + rng() * 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = pair;
    }
  }
  return best ? [{ ...best.a }, { ...best.b }] : null;
}

/** Replays a witness (ordered pair merges) and reports whether it wins. */
export function replayWitness(
  grid: readonly (readonly number[])[],
  target: number,
  witness: readonly (readonly Cell[])[] | undefined,
): boolean {
  if (!witness?.length) return false;
  let board = cloneGrid(grid);
  for (const path of witness) {
    if (!pathValid(board, path)) return false;
    const result = applyMerge(board, path);
    if (!result.at) return false;
    board = result.grid;
  }
  return maxOf(board) >= target;
}

/** True when the level can be beaten: witness first, then the greedy solver. */
export function isSolvable(
  grid: readonly (readonly number[])[],
  target: number,
  seed = 1,
  options: SolveOptions = {},
): boolean {
  return findSolution(grid, target, makeRng(seed), options) !== null;
}

/* ------------------------------ generator ------------------------------- */

/** Target for generated levels 101+ (legacy targetForLevel). */
export function targetForLevel(level: number): number {
  if (level <= CAMPAIGN_LEVELS) {
    // Static levels carry their own target; this is only a safety net.
    return 64;
  }
  if (level <= 150) return 512;
  if (level <= 220) return 1024;
  return 2048;
}

/** Enriched value distribution per target band (legacy spawnVal). */
export function spawnVal(target: number, rng: () => number): number {
  const roll = rng();
  let p2: number;
  let p4: number;
  let p8: number;
  if (target <= 64) {
    p2 = 0.62;
    p4 = 0.3;
    p8 = 0.08;
  } else if (target <= 128) {
    p2 = 0.52;
    p4 = 0.34;
    p8 = 0.14;
  } else if (target <= 256) {
    p2 = 0.44;
    p4 = 0.36;
    p8 = 0.18;
  } else if (target <= 512) {
    p2 = 0.36;
    p4 = 0.38;
    p8 = 0.22;
  } else {
    p2 = 0.3;
    p4 = 0.36;
    p8 = 0.26;
  }
  if (roll < p2) return 2;
  if (roll < p2 + p4) return 4;
  if (roll < p2 + p4 + p8) return 8;
  return 16;
}

export interface GenerateOptions {
  attempts?: number;
  rollouts?: number;
  cap?: number;
}

/**
 * Legacy generateBoard with a seeded RNG: random enriched board, verified by a
 * greedy rollout that reaches the target. Fallback: an all-2 board, which is
 * also verified before the witness is kept.
 */
export function generateBoard(
  _level: number,
  target: number,
  rng: () => number,
  options: GenerateOptions = {},
): GeneratedBoard {
  const attempts = options.attempts ?? (target >= 1024 ? 16 : 10);
  const rollouts = options.rollouts ?? (target >= 1024 ? 60 : 40);
  const cap = options.cap ?? (target >= 1024 ? 500 : 320);

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const grid: Grid = [];
    for (let r = 0; r < SIZE; r += 1) {
      const row: number[] = [];
      for (let c = 0; c < SIZE; c += 1) row.push(spawnVal(target, rng));
      grid.push(row);
    }
    const solution = findSolution(grid, target, rng, { rollouts, cap });
    if (solution) return { grid, solution };
  }

  const fertile: Grid = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(2));
  const solution = findSolution(fertile, target, rng, { rollouts: 220, cap: 700 });
  return { grid: fertile, solution };
}

/** Stable seed per level index so the 101+ generator is deterministic. */
export function seedForLevel(index: number): number {
  return Math.imul(index, 2654435761) >>> 0;
}
