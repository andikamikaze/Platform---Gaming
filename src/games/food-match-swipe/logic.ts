/*
 * Pure Food Match Swipe rules, greedy solver and level generator, ported from
 * Gaming/food-match-swipe.js. No Phaser, no DOM: reused by the scene, the
 * session, the level campaign and the unit tests.
 *
 * The legacy code mixed Math.random() into refills and reshuffles. The port is
 * fully deterministic: every random draw comes from a seeded mulberry32 stream.
 */

export const SIZE = 7;
export const TYPES = 5;
export const MATCH_MIN = 3;
export const MAX_CASCADES = 40;

export type FoodShape = "circle" | "diamond" | "triangle" | "square" | "pentagon";

export interface FoodInfo {
  readonly name: string;
  readonly color: string;
  readonly shape: FoodShape;
}

/** Legacy treat palette: cherry, lemon, grape, leaf, orange. */
export const FOODS: readonly FoodInfo[] = [
  { name: "Cherry", color: "#f87171", shape: "circle" },
  { name: "Lemon", color: "#facc15", shape: "diamond" },
  { name: "Grape", color: "#a78bfa", shape: "triangle" },
  { name: "Leaf", color: "#34d399", shape: "square" },
  { name: "Orange", color: "#fb923c", shape: "pentagon" },
];

export function foodAt(type: number): FoodInfo {
  return FOODS[type] ?? FOODS[0]!;
}

export interface Tile {
  /** Food type, 0..TYPES-1. */
  t: number;
  /** Stable identity used by the view to animate moves. */
  id: number;
}

export type Cell = Tile | null;
/** Row-major play board; every cell is filled during play. */
export type TileGrid = Cell[][];
/** Row-major simulation grid used by the solver (null = cleared). */
export type Grid = (number | null)[][];
/** Anything the shared helpers can read: a type number or a tile. */
export type CellValue = number | Tile | null;

export interface Move {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

/** Explicit mulberry32 state so sessions and tests can persist it. */
export interface RngState {
  a: number;
}

export function createRngState(seed: number): RngState {
  return { a: seed >>> 0 };
}

/** One mulberry32 step (identical to the legacy `rng(seed)` closure). */
export function nextRandom(rng: RngState): number {
  let a = rng.a | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  rng.a = a >>> 0;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Legacy closure-style RNG for generators and simulators. */
export function createRandom(seed: number): () => number {
  const state = createRngState(seed);
  return () => nextRandom(state);
}

/** Reads a cell whether it stores a plain type number or a tile. */
export function typeOf(value: CellValue | undefined): number | null {
  if (value === null || value === undefined) return null;
  return typeof value === "number" ? value : value.t;
}

/* ---------------------------------- board ---------------------------------- */

export function emptyGrid(): Grid {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => null as number | null));
}

export function cloneGrid(grid: readonly (readonly (number | null)[])[]): Grid {
  return grid.map((row) => [...row]);
}

export function cloneTiles(board: readonly (readonly Cell[])[]): TileGrid {
  return board.map((row) => row.map((cell) => (cell ? { t: cell.t, id: cell.id } : null)));
}

/** Legacy `makeBoard`: no starting matches and at least one legal swap. */
export function makeBoard(random: () => number): Grid {
  let board: Grid = emptyGrid();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    board = [];
    for (let r = 0; r < SIZE; r += 1) {
      const row: (number | null)[] = [];
      for (let c = 0; c < SIZE; c += 1) {
        let type = 0;
        let guard = 0;
        do {
          type = Math.floor(random() * TYPES);
          guard += 1;
        } while (
          guard < 50 &&
          ((c >= 2 && row[c - 1] === type && row[c - 2] === type) ||
            (r >= 2 && board[r - 1]?.[c] === type && board[r - 2]?.[c] === type))
        );
        row.push(type);
      }
      board.push(row);
    }
    if (findMatches(board).length === 0 && hasAnyMove(board)) return board;
  }
  return board;
}

/** Matched cells (row-major keys): horizontal + vertical runs of 3+. */
export function findMatches(board: readonly (readonly CellValue[])[]): number[] {
  const matched = new Set<number>();

  for (let r = 0; r < SIZE; r += 1) {
    let run = 1;
    for (let c = 1; c <= SIZE; c += 1) {
      const cur = c < SIZE ? typeOf(board[r]?.[c]) : null;
      const prev = typeOf(board[r]?.[c - 1]);
      const same = c < SIZE && cur !== null && cur === prev;
      if (same) {
        run += 1;
      } else {
        if (run >= MATCH_MIN && prev !== null) {
          for (let k = c - run; k < c; k += 1) matched.add(r * SIZE + k);
        }
        run = 1;
      }
    }
  }

  for (let c = 0; c < SIZE; c += 1) {
    let run = 1;
    for (let r = 1; r <= SIZE; r += 1) {
      const cur = r < SIZE ? typeOf(board[r]?.[c]) : null;
      const prev = typeOf(board[r - 1]?.[c]);
      const same = r < SIZE && cur !== null && cur === prev;
      if (same) {
        run += 1;
      } else {
        if (run >= MATCH_MIN && prev !== null) {
          for (let k = r - run; k < r; k += 1) matched.add(k * SIZE + c);
        }
        run = 1;
      }
    }
  }

  return [...matched].sort((a, b) => a - b);
}

export function swapped<T extends CellValue>(
  board: readonly (readonly T[])[],
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): T[][] {
  const next = board.map((row) => [...row]);
  const row1 = next[r1];
  const row2 = next[r2];
  if (!row1 || !row2) return next;
  const first = row1[c1];
  const second = row2[c2];
  if (first === undefined || second === undefined) return next;
  row1[c1] = second;
  row2[c2] = first;
  return next;
}

export function hasAnyMove(board: readonly (readonly CellValue[])[]): boolean {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (c + 1 < SIZE && findMatches(swapped(board, r, c, r, c + 1)).length > 0) return true;
      if (r + 1 < SIZE && findMatches(swapped(board, r, c, r + 1, c)).length > 0) return true;
    }
  }
  return false;
}

export function clearCells<T extends CellValue>(
  board: readonly (readonly T[])[],
  cells: readonly number[],
): (T | null)[][] {
  const next: (T | null)[][] = board.map((row) => [...row]);
  for (const key of cells) {
    const row = next[Math.floor(key / SIZE)];
    if (row) row[key % SIZE] = null;
  }
  return next;
}

/** Gravity down, then refill the empty top slots with `fill()`. */
export function fallFill<T extends CellValue>(
  board: readonly (readonly T[])[],
  fill: () => T,
): T[][] {
  const next = board.map((row) => [...row]);
  for (let c = 0; c < SIZE; c += 1) {
    let write = SIZE - 1;
    for (let r = SIZE - 1; r >= 0; r -= 1) {
      const value = next[r]?.[c];
      if (value !== null && value !== undefined) {
        const target = next[write];
        if (target) target[c] = value;
        write -= 1;
      }
    }
    for (; write >= 0; write -= 1) {
      const target = next[write];
      if (target) target[c] = fill();
    }
  }
  return next;
}

/* --------------------------------- resolve --------------------------------- */

export interface ResolveResult {
  board: Grid;
  cleared: number;
  byType: number[];
  cascades: number;
}

/** Full cascade resolution on a numeric grid (used by the solvability simulator). */
export function resolveBoard(board: Grid, random: () => number): ResolveResult {
  let current: Grid = cloneGrid(board);
  let cleared = 0;
  let cascades = 0;
  const byType = new Array<number>(TYPES).fill(0);

  for (let step = 0; step < MAX_CASCADES; step += 1) {
    const matches = findMatches(current);
    if (matches.length === 0) break;
    cascades += 1;
    for (const key of matches) {
      const type = typeOf(current[Math.floor(key / SIZE)]?.[key % SIZE]);
      if (type !== null) byType[type] = (byType[type] ?? 0) + 1;
    }
    current = clearCells(current, matches);
    current = fallFill(current, () => Math.floor(random() * TYPES));
    cleared += matches.length;
  }

  return { board: current, cleared, byType, cascades };
}

/* ---------------------------------- solver --------------------------------- */

/** Best adjacent swap for a goal type (goal-weighted, ties broken by `random`). */
export function bestMove(
  board: readonly (readonly CellValue[])[],
  target: number,
  random: () => number,
): Move | null {
  let best = -1;
  let picks: Move[] = [];

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const neighbours = [
        [r, c + 1],
        [r + 1, c],
      ] as const;
      for (const [r2, c2] of neighbours) {
        if (r2 >= SIZE || c2 >= SIZE) continue;
        const next = swapped(board, r, c, r2, c2);
        const matches = findMatches(next);
        if (matches.length === 0) continue;
        let goal = 0;
        for (const key of matches) {
          if (typeOf(next[Math.floor(key / SIZE)]?.[key % SIZE]) === target) goal += 1;
        }
        const score = goal * 6 + matches.length;
        if (score > best) {
          best = score;
          picks = [{ r1: r, c1: c, r2, c2 }];
        } else if (score === best) {
          picks.push({ r1: r, c1: c, r2, c2 });
        }
      }
    }
  }

  if (picks.length === 0) return null;
  return picks[Math.floor(random() * picks.length)] ?? null;
}

/** Greedy play-through: how many goal treats can this board reach in `moves`? */
export function simulateGoal(
  grid: Grid,
  target: number,
  goal: number,
  moves: number,
  random: () => number,
): number {
  let board: Grid = cloneGrid(grid);
  let got = 0;

  for (let i = 0; i < moves; i += 1) {
    const move = bestMove(board, target, random);
    if (!move) break;
    const resolved = resolveBoard(swapped(board, move.r1, move.c1, move.r2, move.c2), random);
    got += resolved.byType[target] ?? 0;
    board = resolved.board;
    if (got >= goal) return got;
    if (!hasAnyMove(board)) break;
  }

  return got;
}

/** Legacy verified generator: best of eight seeded boards for a goal. */
export function generateSolvableLevel(seed: number, target: number, goal: number, moves: number): Grid {
  let best: Grid | null = null;
  let bestGot = -1;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const random = createRandom((seed + attempt * 7919) >>> 0);
    const grid = makeBoard(random);
    const got = simulateGoal(
      grid,
      target,
      goal,
      moves,
      createRandom((seed ^ (0x9e3779b9 + attempt * 2654435761)) >>> 0),
    );
    if (got > bestGot) {
      bestGot = got;
      best = grid;
    }
    if (got >= goal) break;
  }

  return best ?? makeBoard(createRandom(seed >>> 0));
}

export interface DealtLevel {
  grid: Grid;
  /** Seed that actually dealt the board (legacy loadLevel search). */
  seed: number;
  /** Goal treats the greedy solver reached on this board. */
  reached: number;
}

/**
 * Legacy `loadLevel` board search: try the level seed, then seed + k*7919,
 * until the greedy solver reaches the goal. Deterministic for a given seed.
 */
export function dealLevel(seed: number, target: number, goal: number, moves: number): DealtLevel {
  let fallback: Grid | null = null;
  let fallbackReached = -1;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const attemptSeed = (seed + attempt * 7919) >>> 0;
    const grid = generateSolvableLevel(attemptSeed, target, goal, moves);
    const reached = simulateGoal(
      grid,
      target,
      goal,
      moves,
      createRandom((attemptSeed ^ 0x9e3779b9) >>> 0),
    );
    if (reached >= goal) return { grid, seed: attemptSeed, reached };
    if (!fallback) {
      fallback = grid;
      fallbackReached = reached;
    }
  }

  return { grid: fallback ?? makeBoard(createRandom(seed >>> 0)), seed: seed >>> 0, reached: fallbackReached };
}

/** Wraps a numeric grid into playable tiles with stable ids. */
export function gridToTiles(
  grid: readonly (readonly (number | null)[])[],
  startId = 1,
): { board: TileGrid; nextId: number } {
  let id = startId;
  const board: TileGrid = grid.map((row) =>
    row.map((value) => {
      if (value === null) return null;
      const tile: Tile = { t: value, id };
      id += 1;
      return tile;
    }),
  );
  return { board, nextId: id };
}
