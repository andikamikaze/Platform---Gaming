/*
 * Pure pipe-connect rules: direction masks, rotation, water flow, the path
 * solver and the deterministic level generator. No Phaser, no DOM.
 *
 * Direction bits follow the legacy game: N=1, E=2, S=4, W=8. A cell value is a
 * bitmask of open arms, 0 for empty and -1 for a locked waste block.
 */

export const SIZE = 6;
export const MOVE_LIMIT = 60;

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export type DirectionBit = 1 | 2 | 4 | 8;
export type Side = "L" | "R" | "T" | "B";
export type Point = readonly [number, number];

export const ALL_DIRECTIONS: readonly DirectionBit[] = [NORTH, EAST, SOUTH, WEST];

/** [direction bit, row delta, column delta] */
export const DIRECTIONS: ReadonlyArray<readonly [DirectionBit, number, number]> = [
  [NORTH, -1, 0],
  [EAST, 0, 1],
  [SOUTH, 1, 0],
  [WEST, 0, -1],
];

/** External connector bit drawn outside the board for each side. */
export const OUT_BIT: Readonly<Record<Side, number>> = { L: WEST, R: EAST, T: NORTH, B: SOUTH };

export interface PipeBoard {
  grid: number[][];
  sol: number[][];
  src: Point;
  dst: Point;
  srcSide: Side;
  dstSide: Side;
}

export interface CellMove {
  r: number;
  c: number;
}

export function opposite(bit: number): number {
  if (bit === NORTH) return SOUTH;
  if (bit === SOUTH) return NORTH;
  if (bit === EAST) return WEST;
  if (bit === WEST) return EAST;
  return 0;
}

export function deltaFor(bit: number): Point {
  for (const [direction, rowDelta, colDelta] of DIRECTIONS) {
    if (direction === bit) return [rowDelta, colDelta];
  }
  return [0, 0];
}

/** Clockwise rotation of an arm mask (legacy bit order). */
export function rotate(mask: number, times: number): number {
  let value = mask & 15;
  for (let step = 0; step < (times & 3); step += 1) {
    value = ((value << 1) | (value >>> 3)) & 15;
  }
  return value;
}

/** Clockwise steps (0-3) that turn `from` into `to`, or -1 when impossible. */
export function orientationSteps(from: number, to: number): number {
  for (let steps = 0; steps < 4; steps += 1) {
    if (rotate(from, steps) === to) return steps;
  }
  return -1;
}

/** True when some rotation of `mask` contains every bit of `needed`. */
export function canOrient(mask: number, needed: number): boolean {
  if (needed === 0) return mask > 0;
  for (let steps = 0; steps < 4; steps += 1) {
    if ((rotate(mask, steps) & needed) === needed) return true;
  }
  return false;
}

/** Raw cell value (-1 waste, 0 empty, 1-15 arms). */
export function cellAt(grid: readonly (readonly number[])[], row: number, col: number): number {
  return grid[row]?.[col] ?? 0;
}

/** Playable arm mask: waste and empty cells count as 0. */
export function maskAt(grid: readonly (readonly number[])[], row: number, col: number): number {
  const value = cellAt(grid, row, col);
  return value > 0 ? value : 0;
}

export function setCell(grid: number[][], row: number, col: number, value: number): void {
  const line = grid[row];
  if (line) line[col] = value;
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && col >= 0 && row < SIZE && col < SIZE;
}

/** Direction from point `a` to an orthogonal neighbour `b`. */
export function dirFromTo(a: Point, b: Point): number {
  if (b[0] === a[0] - 1) return NORTH;
  if (b[1] === a[1] + 1) return EAST;
  if (b[0] === a[0] + 1) return SOUTH;
  return WEST;
}

/** Every cell reachable by the water flowing out of START. */
export function flowCells(board: Pick<PipeBoard, "grid" | "src">): Set<number> {
  const { grid, src } = board;
  const seen = new Set<number>([src[0] * SIZE + src[1]]);
  const queue: Point[] = [src];

  while (queue.length > 0) {
    const cell = queue.shift();
    if (!cell) break;
    const [row, col] = cell;
    const mask = maskAt(grid, row, col);
    for (const [bit, rowDelta, colDelta] of DIRECTIONS) {
      if ((mask & bit) === 0) continue;
      const nextRow = row + rowDelta;
      const nextCol = col + colDelta;
      if (!inBounds(nextRow, nextCol)) continue;
      if ((maskAt(grid, nextRow, nextCol) & opposite(bit)) === 0) continue;
      const key = nextRow * SIZE + nextCol;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([nextRow, nextCol]);
    }
  }
  return seen;
}

export function isSolved(board: Pick<PipeBoard, "grid" | "src" | "dst">): boolean {
  return flowCells(board).has(board.dst[0] * SIZE + board.dst[1]);
}

/**
 * Exact path solver: can START be connected to FINISH by rotating pipes?
 * A cell may be oriented to any rotation of its mask, so a depth-first search
 * looks for a simple path where every cell can carry the incoming and
 * outgoing directions at the same time. START and FINISH are locked.
 */
export function hasSolution(board: Pick<PipeBoard, "grid" | "src" | "dst">): boolean {
  const { grid, src, dst } = board;
  const [srcRow, srcCol] = src;
  const [dstRow, dstCol] = dst;
  const srcMask = maskAt(grid, srcRow, srcCol);
  if (srcMask === 0 || maskAt(grid, dstRow, dstCol) === 0) return false;

  const visited = new Set<number>([srcRow * SIZE + srcCol]);

  function search(row: number, col: number, inBit: number): boolean {
    const mask = maskAt(grid, row, col);
    for (let steps = 0; steps < 4; steps += 1) {
      const oriented = rotate(mask, steps);
      if (inBit !== 0 && (oriented & inBit) === 0) continue;
      for (const outBit of ALL_DIRECTIONS) {
        if (outBit === inBit || (oriented & outBit) === 0) continue;
        const [rowDelta, colDelta] = deltaFor(outBit);
        const nextRow = row + rowDelta;
        const nextCol = col + colDelta;
        if (!inBounds(nextRow, nextCol)) continue;
        if (maskAt(grid, nextRow, nextCol) === 0) continue;
        if (tryEnter(nextRow, nextCol, opposite(outBit))) return true;
      }
    }
    return false;
  }

  function tryEnter(row: number, col: number, inBit: number): boolean {
    if (row === dstRow && col === dstCol) return (maskAt(grid, row, col) & inBit) !== 0;
    const key = row * SIZE + col;
    if (visited.has(key)) return false;
    visited.add(key);
    const found = search(row, col, inBit);
    visited.delete(key);
    return found;
  }

  for (const outBit of ALL_DIRECTIONS) {
    if ((srcMask & outBit) === 0) continue;
    const [rowDelta, colDelta] = deltaFor(outBit);
    const nextRow = srcRow + rowDelta;
    const nextCol = srcCol + colDelta;
    if (!inBounds(nextRow, nextCol)) continue;
    if (maskAt(grid, nextRow, nextCol) === 0) continue;
    if (tryEnter(nextRow, nextCol, opposite(outBit))) return true;
  }
  return false;
}

/** Verifies the stored solution: every path pipe can reach `sol`, which connects. */
export function isSolutionReachable(board: PipeBoard): boolean {
  const { grid, sol, src, dst } = board;
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const target = cellAt(sol, row, col);
      if (target <= 0) continue;
      const mask = cellAt(grid, row, col);
      if (mask <= 0) return false;
      const isEnd = (row === src[0] && col === src[1]) || (row === dst[0] && col === dst[1]);
      if (isEnd ? mask !== target : !canOrient(mask, target)) return false;
    }
  }
  const witness: PipeBoard = {
    grid: grid.map((line) => line.slice()),
    sol: sol.map((line) => line.slice()),
    src,
    dst,
    srcSide: board.srcSide,
    dstSide: board.dstSide,
  };
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      if (cellAt(sol, row, col) > 0) setCell(witness.grid, row, col, cellAt(sol, row, col));
    }
  }
  return isSolved(witness);
}

export function cloneBoard(board: PipeBoard): PipeBoard {
  return {
    grid: board.grid.map((line) => line.slice()),
    sol: board.sol.map((line) => line.slice()),
    src: [board.src[0], board.src[1]],
    dst: [board.dst[0], board.dst[1]],
    srcSide: board.srcSide,
    dstSide: board.dstSide,
  };
}

/** Seeded RNG (mulberry32-style, same constants as the legacy game). */
export function createSeededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------- board orientation helpers ------------------------ */

function identityPoint(row: number, col: number): Point {
  return [row, col];
}
function transposePoint(row: number, col: number): Point {
  return [col, row];
}
function mirrorPoint(row: number, col: number): Point {
  return [row, SIZE - 1 - col];
}
function antiTransposePoint(row: number, col: number): Point {
  return [SIZE - 1 - col, row];
}

const POINT_TRANSFORMS: readonly ((row: number, col: number) => Point)[] = [
  identityPoint,
  transposePoint,
  mirrorPoint,
  antiTransposePoint,
];

const IDENTITY_DIRECTION_MAP: Readonly<Record<number, number>> = { 1: 1, 2: 2, 4: 4, 8: 8 };
const DIRECTION_MAPS: readonly Readonly<Record<number, number>>[] = [
  IDENTITY_DIRECTION_MAP,
  { 1: 8, 2: 4, 4: 2, 8: 1 },
  { 1: 1, 2: 8, 4: 4, 8: 2 },
  { 1: 8, 2: 1, 4: 2, 8: 4 },
];
const SIDE_PAIRS: ReadonlyArray<readonly [Side, Side]> = [
  ["L", "R"],
  ["T", "B"],
  ["R", "L"],
  ["B", "T"],
];

/** Re-maps an arm mask when the board is rotated/transposed. */
export function tmask(mask: number, mode: number): number {
  const map = DIRECTION_MAPS[mode] ?? IDENTITY_DIRECTION_MAP;
  let out = 0;
  for (const bit of ALL_DIRECTIONS) {
    if (mask & bit) out |= map[bit] ?? bit;
  }
  return out;
}

const ROW_STEPS = [-2, -1, -1, 0, 0, 1, 1, 2] as const;

/**
 * Ported legacy generator: build a guaranteed solution path first, widen some
 * path pipes into T/cross pieces, scramble the path pipes, sprinkle locked
 * waste and filler pipes off the path, then rotate the whole board.
 * Callers must pass a seeded RNG so generated levels stay deterministic.
 */
export function makeLevel(rnd: () => number): PipeBoard {
  const pick = <T>(items: readonly T[]): T | undefined => items[Math.floor(rnd() * items.length)];

  const mode = Math.floor(rnd() * 4);
  const rows: number[] = [Math.floor(rnd() * SIZE)];
  for (let col = 1; col < SIZE - 1; col += 1) {
    const step = pick(ROW_STEPS) ?? 0;
    const previous = rows[col - 1] ?? 0;
    rows.push(Math.max(0, Math.min(SIZE - 1, previous + step)));
  }
  rows.push(Math.floor(rnd() * SIZE));

  const cells: Array<[number, number]> = [[rows[0] ?? 0, 0]];
  for (let col = 1; col < SIZE; col += 1) {
    const from = rows[col - 1] ?? 0;
    const to = rows[col] ?? 0;
    const step = to > from ? 1 : -1;
    for (let row = from; row !== to; row += step) cells.push([row, col]);
    cells.push([to, col]);
  }

  const seen = new Set<number>();
  const path = cells.filter(([row, col]) => {
    const key = row * SIZE + col;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const sol: number[][] = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
  path.forEach(([row, col], index) => {
    let mask = 0;
    const previous = path[index - 1];
    const next = path[index + 1];
    if (previous) mask |= dirFromTo([row, col], previous);
    if (next) mask |= dirFromTo([row, col], next);
    setCell(sol, row, col, mask);
  });

  /* Widen some path pipes into T/cross supersets; still solvable. */
  for (let index = 1; index < path.length - 1; index += 1) {
    const cell = path[index];
    if (!cell) continue;
    const [row, col] = cell;
    const mask = cellAt(sol, row, col);
    if (mask === 0 || (mask & (mask - 1)) === 0 || mask === 15) continue;
    const bits = ALL_DIRECTIONS.filter((bit) => mask & bit);
    if (bits.length !== 2) continue;
    const roll = rnd();
    if (roll < 0.08) {
      setCell(sol, row, col, 15);
    } else if (roll < 0.26) {
      const missing: number[] = [];
      for (const [bit, rowDelta, colDelta] of DIRECTIONS) {
        if (mask & bit) continue;
        const nextRow = row + rowDelta;
        const nextCol = col + colDelta;
        if (inBounds(nextRow, nextCol)) missing.push(bit);
      }
      if (missing.length > 0) setCell(sol, row, col, mask | (pick(missing) ?? NORTH));
    }
  }

  const src: [number, number] = path[0] ?? [0, 0];
  const dst: [number, number] = path[path.length - 1] ?? [SIZE - 1, SIZE - 1];

  const grid: number[][] = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const mask = cellAt(sol, row, col);
      if (mask === 0) continue;
      const isEnd = (row === src[0] && col === src[1]) || (row === dst[0] && col === dst[1]);
      if (isEnd) {
        setCell(grid, row, col, mask);
        continue;
      }
      const rotations = [1, 2, 3].filter((steps) => rotate(mask, steps) !== mask);
      setCell(grid, row, col, rotations.length > 0 ? rotate(mask, pick(rotations) ?? 1) : mask);
    }
  }

  /* Off-path cells: locked waste plus decorative filler pipes. */
  const offPath: Array<[number, number]> = [];
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      if (cellAt(sol, row, col) === 0) offPath.push([row, col]);
    }
  }
  for (let index = offPath.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rnd() * (index + 1));
    const a = offPath[index];
    const b = offPath[swap];
    if (!a || !b) continue;
    offPath[index] = b;
    offPath[swap] = a;
  }
  const wasteCount = 4 + Math.floor(rnd() * 3);
  offPath.forEach(([row, col], index) => {
    if (index < wasteCount) {
      setCell(grid, row, col, -1);
      return;
    }
    const roll = rnd();
    const base = roll < 0.34 ? 5 : roll < 0.64 ? 3 : roll < 0.8 ? 7 : roll < 0.9 ? 1 : 15;
    setCell(grid, row, col, rotate(base, Math.floor(rnd() * 4)));
  });

  /* Rotate the whole board so START can sit on any side. */
  const pointOf = POINT_TRANSFORMS[mode] ?? identityPoint;
  const rotatedGrid: number[][] = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
  const rotatedSol: number[][] = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const [nextRow, nextCol] = pointOf(row, col);
      const value = cellAt(grid, row, col);
      setCell(rotatedGrid, nextRow, nextCol, value < 0 ? -1 : tmask(value, mode));
      setCell(rotatedSol, nextRow, nextCol, tmask(cellAt(sol, row, col), mode));
    }
  }

  const sidePair = SIDE_PAIRS[mode] ?? SIDE_PAIRS[0];
  return {
    grid: rotatedGrid,
    sol: rotatedSol,
    src: pointOf(src[0], src[1]),
    dst: pointOf(dst[0], dst[1]),
    srcSide: sidePair?.[0] ?? "L",
    dstSide: sidePair?.[1] ?? "R",
  };
}

/**
 * Legacy bot: 65% of the time rotate the pipe closest to its solved
 * orientation, otherwise rotate a random movable pipe.
 */
export function botPick(board: PipeBoard, rnd: () => number = Math.random): CellMove | null {
  const { grid, sol } = board;
  const candidates: Array<[number, number, number]> = [];
  const free: Array<[number, number]> = [];

  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const isEnd = (row === board.src[0] && col === board.src[1]) || (row === board.dst[0] && col === board.dst[1]);
      const mask = cellAt(grid, row, col);
      if (isEnd || mask <= 0) continue;
      free.push([row, col]);
      const target = cellAt(sol, row, col);
      if (target > 0 && mask !== target) {
        let steps = 9;
        for (let turn = 1; turn <= 3; turn += 1) {
          if (rotate(mask, turn) === target) {
            steps = turn;
            break;
          }
        }
        candidates.push([steps, row, col]);
      }
    }
  }

  if (candidates.length > 0 && rnd() < 0.65) {
    const best = Math.min(...candidates.map(([steps]) => steps));
    const pool = candidates.filter(([steps]) => steps === best);
    const choice = pool[Math.floor(rnd() * pool.length)];
    if (choice) return { r: choice[1], c: choice[2] };
  }

  const cell = free[Math.floor(rnd() * free.length)];
  return cell ? { r: cell[0], c: cell[1] } : null;
}
