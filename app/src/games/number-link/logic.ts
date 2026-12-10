/*
 * Pure Number Link rules, solver and level generator, ported from
 * Gaming/number-link.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

/** Handcrafted levels shipped before the endless generator takes over. */
export const CAMPAIGN_LEVEL_COUNT = 100;

/** A board coordinate: [row, column], zero-based (legacy format). */
export type Cell = readonly [number, number];

export type LevelTier = "easy" | "medium" | "hard" | "endless";

export interface NumberLinkPair {
  number: number;
  a: Cell;
  b: Cell;
}

/** Paths keyed by pair number. Each path is an ordered list of cells. */
export type Paths = Record<number, Cell[]>;

export interface NumberLinkLevel extends PuzzleLevelData {
  size: number;
  tier: LevelTier;
  blocked: Cell[];
  pairs: NumberLinkPair[];
  /** Legacy witness solution, kept for hints and the solver fast path. */
  solution: Record<string, Cell[]>;
  targetTimeSec: number;
}

const DIRECTIONS: readonly Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function sameCell(a: Cell, b: Cell): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

export function cellKey(cell: Cell): string {
  return `${cell[0]},${cell[1]}`;
}

export function inBounds(size: number, cell: Cell): boolean {
  return cell[0] >= 0 && cell[1] >= 0 && cell[0] < size && cell[1] < size;
}

export function blockedKeys(blocked: readonly Cell[]): Set<string> {
  return new Set(blocked.map(cellKey));
}

export function clonePaths(paths: Paths): Paths {
  const next: Paths = {};
  for (const [number, path] of Object.entries(paths)) {
    next[Number(number)] = path.map((cell): Cell => [cell[0], cell[1]]);
  }
  return next;
}

export function endpointAt(pairs: readonly NumberLinkPair[], cell: Cell): NumberLinkPair | null {
  for (const pair of pairs) {
    if (sameCell(pair.a, cell) || sameCell(pair.b, cell)) return pair;
  }
  return null;
}

export function ownerAt(paths: Paths, cell: Cell, exceptNumber?: number): number | null {
  for (const [number, path] of Object.entries(paths)) {
    const value = Number(number);
    if (value === exceptNumber) continue;
    if (path.some((entry) => sameCell(entry, cell))) return value;
  }
  return null;
}

export function pathIndex(path: readonly Cell[], cell: Cell): number {
  return path.findIndex((entry) => sameCell(entry, cell));
}

export function isPairComplete(pair: NumberLinkPair, path: readonly Cell[] | undefined): boolean {
  if (!path || path.length < 2) return false;
  const first = path[0];
  const last = path[path.length - 1];
  if (!first || !last) return false;
  return (
    (sameCell(first, pair.a) && sameCell(last, pair.b)) ||
    (sameCell(first, pair.b) && sameCell(last, pair.a))
  );
}

export function linkedCount(pairs: readonly NumberLinkPair[], paths: Paths): number {
  return pairs.filter((pair) => isPairComplete(pair, paths[pair.number])).length;
}

export function allLinked(pairs: readonly NumberLinkPair[], paths: Paths): boolean {
  return pairs.every((pair) => isPairComplete(pair, paths[pair.number]));
}

/** Legacy cutPath: drawing over another path removes everything from the hit cell on. */
export function cutPath(paths: Paths, number: number, cell: Cell): Paths {
  const path = paths[number];
  if (!path) return paths;
  const index = pathIndex(path, cell);
  if (index < 0) return paths;
  const next = clonePaths(paths);
  if (index <= 0) {
    delete next[number];
    return next;
  }
  const trimmed = path.slice(0, index);
  if (trimmed.length < 2) delete next[number];
  else next[number] = trimmed;
  return next;
}

export interface BeginPathResult {
  paths: Paths;
  active: number;
}

/** Legacy pointerdown: start at an endpoint, or resume from the middle of a path. */
export function beginPath(
  paths: Paths,
  pairs: readonly NumberLinkPair[],
  cell: Cell,
): BeginPathResult | null {
  const endpoint = endpointAt(pairs, cell);
  if (endpoint) {
    const next = clonePaths(paths);
    next[endpoint.number] = [[cell[0], cell[1]]];
    return { paths: next, active: endpoint.number };
  }
  const owner = ownerAt(paths, cell);
  if (owner === null) return null;
  const path = paths[owner];
  if (!path) return null;
  const index = pathIndex(path, cell);
  if (index < 0) return null;
  const next = clonePaths(paths);
  const target = next[owner];
  if (!target) return null;
  target.length = index + 1;
  return { paths: next, active: owner };
}

export type StepKind = "invalid" | "moved" | "backtracked" | "connected";

export interface StepResult {
  kind: StepKind;
  paths: Paths;
  /** Pair whose path was cut by this step, if any. */
  cut: number | null;
}

/** Legacy tryStep: one orthogonal step of the active path. */
export function tryStep(
  paths: Paths,
  pairs: readonly NumberLinkPair[],
  active: number,
  cell: Cell,
  size: number,
  blocked: readonly Cell[],
): StepResult {
  const current = paths[active];
  if (!current || current.length === 0) return { kind: "invalid", paths, cut: null };
  if (!inBounds(size, cell) || blockedKeys(blocked).has(cellKey(cell))) {
    return { kind: "invalid", paths, cut: null };
  }
  const endpoint = endpointAt(pairs, cell);
  if (endpoint && endpoint.number !== active) return { kind: "invalid", paths, cut: null };

  const own = pathIndex(current, cell);
  if (own >= 0) {
    const next = clonePaths(paths);
    const path = next[active];
    if (!path) return { kind: "invalid", paths, cut: null };
    path.length = own + 1;
    return { kind: "backtracked", paths: next, cut: null };
  }

  let next = clonePaths(paths);
  let cut: number | null = null;
  const other = ownerAt(paths, cell, active);
  if (other !== null) {
    next = cutPath(next, other, cell);
    cut = other;
  }
  const path = next[active];
  if (!path) return { kind: "invalid", paths, cut: null };
  path.push([cell[0], cell[1]]);
  if (endpoint && endpoint.number === active) return { kind: "connected", paths: next, cut };
  return { kind: "moved", paths: next, cut };
}

export interface WalkResult {
  paths: Paths;
  connected: boolean;
  invalidAt: Cell | null;
  /** Cells appended by this walk (legacy move counter). */
  extended: number;
}

/** Legacy stepToward: walks cell by cell toward the pointer target. */
export function stepToward(
  paths: Paths,
  pairs: readonly NumberLinkPair[],
  active: number,
  target: Cell,
  size: number,
  blocked: readonly Cell[],
): WalkResult {
  let current = paths;
  let guard = size * 3;
  let invalidAt: Cell | null = null;
  let extended = 0;
  while (guard-- > 0) {
    const path = current[active];
    if (!path || path.length === 0) break;
    const last = path[path.length - 1];
    if (!last) break;
    if (sameCell(last, target)) break;
    const targetIndex = pathIndex(path, target);
    if (targetIndex >= 0) {
      const next = clonePaths(current);
      const trimmed = next[active];
      if (!trimmed) break;
      trimmed.length = targetIndex + 1;
      current = next;
      continue;
    }
    const dr = target[0] - last[0];
    const dc = target[1] - last[1];
    const vertical: Cell = [last[0] + Math.sign(dr), last[1]];
    const horizontal: Cell = [last[0], last[1] + Math.sign(dc)];
    const candidates: Cell[] =
      dr !== 0 && dc !== 0
        ? Math.abs(dr) >= Math.abs(dc)
          ? [vertical, horizontal]
          : [horizontal, vertical]
        : dr !== 0
          ? [vertical]
          : [horizontal];
    let moved = false;
    for (const candidate of candidates) {
      const result = tryStep(current, pairs, active, candidate, size, blocked);
      if (result.kind === "invalid") continue;
      current = result.paths;
      moved = true;
      if (result.kind === "moved" || result.kind === "connected") extended += 1;
      if (result.kind === "connected") {
        return { paths: current, connected: true, invalidAt: null, extended };
      }
      break;
    }
    if (!moved) {
      invalidAt = target;
      break;
    }
  }
  return { paths: current, connected: false, invalidAt, extended };
}

/* -------------------------------------------------------------------------- */
/* Witness validation and solver                                              */
/* -------------------------------------------------------------------------- */

export interface SolutionCheck {
  ok: boolean;
  errors: string[];
}

/** Validates a stored witness: every pair connected by a legal path, no shared cells. */
export function validateSolution(level: NumberLinkLevel): SolutionCheck {
  const errors: string[] = [];
  const blocked = blockedKeys(level.blocked);
  const used = new Map<string, number>();
  const numbers = new Set(level.pairs.map((pair) => pair.number));
  const solution = level.solution;

  for (const number of numbers) {
    if (!solution[String(number)]) errors.push(`pair ${number} has no solution path`);
  }
  for (const key of Object.keys(solution)) {
    if (!numbers.has(Number(key))) errors.push(`solution for unknown pair ${key}`);
  }

  for (const pair of level.pairs) {
    const path = solution[String(pair.number)];
    if (!Array.isArray(path) || path.length < 2) {
      errors.push(`pair ${pair.number} has no valid path`);
      continue;
    }
    path.forEach((cell, index) => {
      if (!Number.isInteger(cell[0]) || !Number.isInteger(cell[1])) {
        errors.push(`pair ${pair.number} has an invalid coordinate at ${index}`);
        return;
      }
      if (!inBounds(level.size, cell)) errors.push(`pair ${pair.number} leaves the grid at ${cellKey(cell)}`);
      if (blocked.has(cellKey(cell))) errors.push(`pair ${pair.number} enters blocked cell ${cellKey(cell)}`);
      const previous = path[index - 1];
      if (previous) {
        const distance = Math.abs(cell[0] - previous[0]) + Math.abs(cell[1] - previous[1]);
        if (distance !== 1) errors.push(`pair ${pair.number} has a non-orthogonal step`);
      }
      const owner = used.get(cellKey(cell));
      if (owner !== undefined) errors.push(`cell ${cellKey(cell)} shared by pairs ${owner} and ${pair.number}`);
      else used.set(cellKey(cell), pair.number);
    });
    const first = path[0];
    const last = path[path.length - 1];
    const endpointsOk =
      first !== undefined &&
      last !== undefined &&
      ((sameCell(first, pair.a) && sameCell(last, pair.b)) ||
        (sameCell(first, pair.b) && sameCell(last, pair.a)));
    if (!endpointsOk) errors.push(`pair ${pair.number} endpoints are not its a/b pair`);
  }

  return { ok: errors.length === 0, errors };
}

function solutionPaths(level: NumberLinkLevel): Paths {
  const paths: Paths = {};
  for (const pair of level.pairs) {
    const path = level.solution[String(pair.number)];
    if (path) paths[pair.number] = path.map((cell): Cell => [cell[0], cell[1]]);
  }
  return paths;
}

/** Budget of path-search nodes before the solver gives up on a level. */
const SOLVER_NODE_LIMIT = 2_000_000;

/**
 * Finds one complete set of pair paths. The legacy witness is checked first
 * (every shipped level has one); otherwise an exhaustive DFS runs.
 * Number Link here is free-form (paths need not cover empty cells), so a
 * solution count is not meaningful and is intentionally not provided.
 */
export function solvePuzzle(level: NumberLinkLevel): Paths | null {
  if (level.pairs.length === 0) return null;
  if (validateSolution(level).ok) return solutionPaths(level);
  return searchPuzzle(level);
}

function searchPuzzle(level: NumberLinkLevel): Paths | null {
  const { size, pairs, blocked } = level;
  const blockedMask = blockedKeys(blocked);
  const endpoints = new Map<string, number>();
  for (const pair of pairs) {
    endpoints.set(cellKey(pair.a), pair.number);
    endpoints.set(cellKey(pair.b), pair.number);
  }

  const occupied = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const distance = (pair: NumberLinkPair): number =>
    Math.abs(pair.a[0] - pair.b[0]) + Math.abs(pair.a[1] - pair.b[1]);
  const order = [...pairs].sort((a, b) => distance(a) - distance(b));
  const chosen: Paths = {};
  let nodes = 0;
  let failed = false;

  const setOccupied = (cell: Cell, value: boolean): void => {
    const row = occupied[cell[0]];
    if (row) row[cell[1]] = value;
  };

  const free = (cell: Cell): boolean => {
    if (!inBounds(size, cell) || blockedMask.has(cellKey(cell)) || occupied[cell[0]]?.[cell[1]]) {
      return false;
    }
    return true;
  };

  const dfsPair = (depth: number): boolean => {
    if (depth === order.length) return true;
    if (failed) return false;
    const pair = order[depth];
    if (!pair) return false;
    const visited = new Set<string>([cellKey(pair.a)]);
    const path: Cell[] = [pair.a];
    setOccupied(pair.a, true);

    const dfsPath = (cell: Cell): boolean => {
      nodes += 1;
      if (nodes > SOLVER_NODE_LIMIT) {
        failed = true;
        return false;
      }
      if (sameCell(cell, pair.b)) {
        chosen[pair.number] = path.map((entryCell): Cell => [entryCell[0], entryCell[1]]);
        if (dfsPair(depth + 1)) return true;
        delete chosen[pair.number];
        return false;
      }
      for (const [dr, dc] of DIRECTIONS) {
        const next: Cell = [cell[0] + dr, cell[1] + dc];
        const key = cellKey(next);
        if (visited.has(key) || !free(next)) continue;
        const endpoint = endpoints.get(key);
        if (endpoint !== undefined && endpoint !== pair.number) continue;
        visited.add(key);
        path.push(next);
        const row = occupied[next[0]];
        if (row) row[next[1]] = true;
        if (dfsPath(next)) return true;
        if (row) row[next[1]] = false;
        path.pop();
        visited.delete(key);
      }
      return false;
    };

    const solved = dfsPath(pair.a);
    setOccupied(pair.a, false);
    return solved;
  };

  return dfsPair(0) ? chosen : null;
}

/* -------------------------------------------------------------------------- */
/* Deterministic generator (legacy RNG and endless algorithm)                 */
/* -------------------------------------------------------------------------- */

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

interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T | undefined;
  shuffle<T>(items: readonly T[]): T[];
}

function makeRng(seed: number): Rng {
  const next = mulberry32(seed);
  const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T | undefined => items[Math.floor(next() * items.length)];
  const shuffle = <T>(items: readonly T[]): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      const a = copy[i];
      const b = copy[j];
      if (a === undefined || b === undefined) continue;
      copy[i] = b;
      copy[j] = a;
    }
    return copy;
  };
  return { next, int, pick, shuffle };
}

const gridAt = (grid: readonly number[][], cell: Cell): number => grid[cell[0]]?.[cell[1]] ?? -2;

const gridSet = (grid: number[][], cell: Cell, value: number): void => {
  const row = grid[cell[0]];
  if (row) row[cell[1]] = value;
};

/**
 * Deterministic endless level (legacy generateEndlessLevel): random paths are
 * carved on the grid and the first `pairCount` paths become the puzzle, so a
 * witness always exists by construction.
 */
export function generateEndlessLevel(levelNumber: number): NumberLinkLevel {
  const n = Math.max(101, Math.floor(levelNumber));
  const tier = n - CAMPAIGN_LEVEL_COUNT;
  const size = tier <= 20 ? 8 : 9;
  const pairCount = Math.min(size * 2 - 2, 9 + Math.floor(tier / 8));
  const blockedCount = Math.min(Math.floor(size * size * 0.18), 8 + Math.floor(tier / 10));
  const maxLen = Math.max(4, Math.floor(size * 1.4));
  const stopChance = 0.16;
  const targetTimeSec = 240 + Math.floor(tier * 3);

  for (let attempt = 0; attempt < 800; attempt += 1) {
    const rng = makeRng(((n * 2654435761) ^ (attempt * 1013904223)) >>> 0);
    const grid: number[][] = Array.from({ length: size }, () => Array<number>(size).fill(-1));
    const all: Cell[] = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) all.push([r, c]);
    }

    const blockedCells: Cell[] = [];
    for (const cell of rng.shuffle(all)) {
      if (blockedCells.length >= blockedCount) break;
      gridSet(grid, cell, -2);
      blockedCells.push([cell[0], cell[1]]);
    }

    const paths: Cell[][] = [];
    let pid = 0;
    const empties = rng.shuffle(all.filter((cell) => gridAt(grid, cell) === -1));
    for (const start of empties) {
      if (paths.length >= pairCount) break;
      if (gridAt(grid, start) !== -1) continue;
      const path: Cell[] = [[start[0], start[1]]];
      gridSet(grid, start, pid);
      let current = start;
      for (let step = 0; step < maxLen - 1; step += 1) {
        const freedom = (cell: Cell): number =>
          DIRECTIONS.filter(([dr, dc]) => {
            const next: Cell = [cell[0] + dr, cell[1] + dc];
            return inBounds(size, next) && gridAt(grid, next) === -1;
          }).length;
        let candidates = DIRECTIONS.map(([dr, dc]): Cell => [current[0] + dr, current[1] + dc]).filter(
          (cell) => inBounds(size, cell) && gridAt(grid, cell) === -1,
        );
        if (candidates.length === 0) break;
        candidates = rng.shuffle(candidates).sort((a, b) => freedom(a) - freedom(b));
        const picked = rng.next() < 0.35 ? rng.pick(candidates) : candidates[0];
        if (!picked) break;
        gridSet(grid, picked, pid);
        path.push(picked);
        current = picked;
        if (path.length >= 2 && rng.next() < stopChance) break;
      }
      if (path.length >= 2) {
        paths.push(path);
        pid += 1;
      } else {
        for (const cell of path) gridSet(grid, cell, -1);
      }
    }
    if (paths.length < pairCount) continue;

    const use = paths.slice(0, pairCount);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const row = grid[r];
        if (row && (row[c] ?? -1) >= pairCount) row[c] = -1;
      }
    }

    let ok = true;
    const seen = new Set<string>();
    for (const path of use) {
      for (const cell of path) {
        const key = cellKey(cell);
        if (seen.has(key) || gridAt(grid, cell) === -2) ok = false;
        seen.add(key);
      }
    }
    if (!ok) continue;
    for (const path of use) {
      for (let index = 1; index < path.length; index += 1) {
        const previous = path[index - 1];
        const cell = path[index];
        if (!previous || !cell) {
          ok = false;
          continue;
        }
        if (Math.abs(cell[0] - previous[0]) + Math.abs(cell[1] - previous[1]) !== 1) ok = false;
      }
    }
    if (!ok) continue;
    if (!use.some((path) => path.length >= 3)) continue;

    const pairs: NumberLinkPair[] = [];
    for (const [index, path] of use.entries()) {
      const first = path[0];
      const last = path[path.length - 1];
      if (!first || !last) continue;
      pairs.push({ number: index + 1, a: [first[0], first[1]], b: [last[0], last[1]] });
    }
    const solution: Record<string, Cell[]> = {};
    use.forEach((path, index) => {
      solution[String(index + 1)] = path.map((cell): Cell => [cell[0], cell[1]]);
    });

    return {
      size,
      tier: "endless",
      blocked: blockedCells.map((cell): Cell => [cell[0], cell[1]]),
      pairs,
      solution,
      targetTimeSec,
      objective: { type: "solve" },
    };
  }

  // Deterministic fallback: a simple two-pair board (legacy behaviour).
  return {
    size: 7,
    tier: "endless",
    blocked: [],
    pairs: [
      { number: 1, a: [0, 0], b: [0, 6] },
      { number: 2, a: [6, 0], b: [6, 6] },
    ],
    solution: {
      "1": [
        [0, 0],
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
        [0, 5],
        [0, 6],
      ],
      "2": [
        [6, 0],
        [6, 1],
        [6, 2],
        [6, 3],
        [6, 4],
        [6, 5],
        [6, 6],
      ],
    },
    targetTimeSec: 180,
    objective: { type: "solve" },
  };
}
