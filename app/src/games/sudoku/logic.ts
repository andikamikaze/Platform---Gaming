/*
 * Pure Sudoku rules, solver and seeded generator, ported from
 * Gaming/sudoku.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export const SIZE = 9;
export const CELLS = SIZE * SIZE;
export const ALL_DIGITS_MASK = 0x3fe; // bits 1..9

/** Row-major 81-cell grid; 0 means empty. */
export type Grid = number[];

export type SudokuDifficulty = "easy" | "medium" | "hard";

export function rowOf(index: number): number {
  return Math.floor(index / SIZE);
}

export function colOf(index: number): number {
  return index % SIZE;
}

export function boxOf(index: number): number {
  return Math.floor(index / 27) * 3 + Math.floor((index % 9) / 3);
}

export function emptyGrid(): Grid {
  return new Array<number>(CELLS).fill(0);
}

/** Legacy grid strings: one character per cell, "0" or "." for empty. */
export function parseGrid(text: string): Grid {
  const grid = emptyGrid();
  for (let index = 0; index < CELLS; index += 1) {
    const code = text.charCodeAt(index) - 48;
    grid[index] = code >= 1 && code <= 9 ? code : 0;
  }
  return grid;
}

export function gridToText(grid: readonly number[]): string {
  let text = "";
  for (let index = 0; index < CELLS; index += 1) {
    const value = grid[index] ?? 0;
    text += value >= 1 && value <= 9 ? String(value) : "0";
  }
  return text;
}

/** True when no row, column or box repeats a digit (empty cells ignored). */
export function isValidGrid(grid: readonly number[]): boolean {
  if (grid.length !== CELLS) return false;
  const rows = new Array<number>(SIZE).fill(0);
  const cols = new Array<number>(SIZE).fill(0);
  const boxes = new Array<number>(SIZE).fill(0);
  for (let index = 0; index < CELLS; index += 1) {
    const value = grid[index] ?? 0;
    if (value === 0) continue;
    if (!Number.isInteger(value) || value < 1 || value > 9) return false;
    const bit = 1 << value;
    const row = rowOf(index);
    const col = colOf(index);
    const box = boxOf(index);
    if (((rows[row] ?? 0) | (cols[col] ?? 0) | (boxes[box] ?? 0)) & bit) return false;
    rows[row] = (rows[row] ?? 0) | bit;
    cols[col] = (cols[col] ?? 0) | bit;
    boxes[box] = (boxes[box] ?? 0) | bit;
  }
  return true;
}

/** True when every cell is filled with a valid complete solution. */
export function isSolvedGrid(grid: readonly number[]): boolean {
  if (grid.length !== CELLS) return false;
  for (let index = 0; index < CELLS; index += 1) {
    const value = grid[index] ?? 0;
    if (value < 1 || value > 9) return false;
  }
  return isValidGrid(grid);
}

/** Bitmask of digits still possible at a cell; 0 when the cell is filled. */
export function candidateMask(grid: readonly number[], index: number): number {
  if ((grid[index] ?? 0) !== 0) return 0;
  const row = rowOf(index);
  const col = colOf(index);
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  let used = 0;
  for (let step = 0; step < SIZE; step += 1) {
    used |= 1 << (grid[row * SIZE + step] ?? 0);
    used |= 1 << (grid[step * SIZE + col] ?? 0);
  }
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      used |= 1 << (grid[(boxRow + r) * SIZE + boxCol + c] ?? 0);
    }
  }
  return ~used & ALL_DIGITS_MASK;
}

export function candidateDigits(grid: readonly number[], index: number): number[] {
  const mask = candidateMask(grid, index);
  const digits: number[] = [];
  for (let digit = 1; digit <= 9; digit += 1) {
    if (mask & (1 << digit)) digits.push(digit);
  }
  return digits;
}

/** Every cell sharing a row, column or box with `index` (index excluded). */
export function peerIndexes(index: number): number[] {
  const peers = new Set<number>();
  const row = rowOf(index);
  const col = colOf(index);
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let step = 0; step < SIZE; step += 1) {
    peers.add(row * SIZE + step);
    peers.add(step * SIZE + col);
    peers.add((boxRow + Math.floor(step / 3)) * SIZE + boxCol + (step % 3));
  }
  peers.delete(index);
  return [...peers];
}

function popcount(value: number): number {
  let rest = value;
  let count = 0;
  while (rest) {
    count += 1;
    rest &= rest - 1;
  }
  return count;
}

interface Masks {
  rows: number[];
  cols: number[];
  boxes: number[];
}

function initMasks(grid: readonly number[]): Masks | null {
  const masks: Masks = {
    rows: new Array<number>(SIZE).fill(0),
    cols: new Array<number>(SIZE).fill(0),
    boxes: new Array<number>(SIZE).fill(0),
  };
  for (let index = 0; index < CELLS; index += 1) {
    const value = grid[index] ?? 0;
    if (!value) continue;
    const bit = 1 << value;
    const row = rowOf(index);
    const col = colOf(index);
    const box = boxOf(index);
    if (((masks.rows[row] ?? 0) | (masks.cols[col] ?? 0) | (masks.boxes[box] ?? 0)) & bit) return null;
    masks.rows[row] = (masks.rows[row] ?? 0) | bit;
    masks.cols[col] = (masks.cols[col] ?? 0) | bit;
    masks.boxes[box] = (masks.boxes[box] ?? 0) | bit;
  }
  return masks;
}

interface SearchOutcome {
  count: number;
  solved: Grid | null;
}

/**
 * MRV backtracking, ported from the legacy `search`: the empty cell with the
 * fewest candidates is filled first. Counts solutions up to `limit` and keeps
 * the first solution found. `random` only shuffles the digit order, so a
 * seeded RNG makes generation deterministic.
 */
function searchSolutions(
  input: readonly number[],
  limit: number,
  random: (() => number) | null,
): SearchOutcome {
  const grid = input.slice();
  const masks = initMasks(grid);
  if (!masks) return { count: 0, solved: null };

  let count = 0;
  let solved: Grid | null = null;

  const visit = (): void => {
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let index = 0; index < CELLS; index += 1) {
      if ((grid[index] ?? 0) !== 0) continue;
      const mask =
        ~(
          (masks.rows[rowOf(index)] ?? 0) |
          (masks.cols[colOf(index)] ?? 0) |
          (masks.boxes[boxOf(index)] ?? 0)
        ) & ALL_DIGITS_MASK;
      const options = popcount(mask);
      if (options === 0) return;
      if (options < bestCount) {
        bestCount = options;
        best = index;
        bestMask = mask;
        if (options === 1) break;
      }
    }

    if (best < 0) {
      if (count === 0) solved = grid.slice();
      count += 1;
      return;
    }

    const digits: number[] = [];
    for (let digit = 1; digit <= 9; digit += 1) {
      if (bestMask & (1 << digit)) digits.push(digit);
    }
    if (random) shuffleWith(digits, random);

    const row = rowOf(best);
    const col = colOf(best);
    const box = boxOf(best);
    for (const digit of digits) {
      const bit = 1 << digit;
      grid[best] = digit;
      masks.rows[row] = (masks.rows[row] ?? 0) | bit;
      masks.cols[col] = (masks.cols[col] ?? 0) | bit;
      masks.boxes[box] = (masks.boxes[box] ?? 0) | bit;
      visit();
      grid[best] = 0;
      masks.rows[row] = (masks.rows[row] ?? 0) ^ bit;
      masks.cols[col] = (masks.cols[col] ?? 0) ^ bit;
      masks.boxes[box] = (masks.boxes[box] ?? 0) ^ bit;
      if (count >= limit) return;
    }
  };

  visit();
  return { count, solved };
}

/** Counts solutions up to `limit` (2 is enough for uniqueness checks). */
export function countSolutions(grid: readonly number[], limit = 2): number {
  const capped = Math.max(1, Math.floor(limit) || 2);
  return searchSolutions(grid, capped, null).count;
}

/** First solution found for the grid, or null when it is unsolvable. */
export function solveGrid(grid: readonly number[]): Grid | null {
  return searchSolutions(grid, 1, null).solved;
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

/* ------------------------------- generator ------------------------------- */

export interface GeneratedSudoku {
  puzzle: Grid;
  solution: Grid;
  givens: number;
}

/** A complete valid board, filled with randomized backtracking. */
export function generateSolution(random: () => number): Grid {
  const outcome = searchSolutions(emptyGrid(), 1, random);
  if (outcome.solved) return outcome.solved;
  // The empty grid always has a solution; this keeps the type honest.
  return [
    5, 3, 4, 6, 7, 8, 9, 1, 2,
    6, 7, 2, 1, 9, 5, 3, 4, 8,
    1, 9, 8, 3, 4, 2, 5, 6, 7,
    8, 5, 9, 7, 6, 1, 4, 2, 3,
    4, 2, 6, 8, 5, 3, 7, 9, 1,
    7, 1, 3, 9, 2, 4, 8, 5, 6,
    9, 6, 1, 5, 3, 7, 2, 8, 4,
    2, 8, 7, 4, 1, 9, 6, 3, 5,
    3, 4, 5, 2, 8, 6, 1, 7, 9,
  ];
}

/**
 * Legacy puzzle generator: fill a random solution, then remove symmetric
 * cell pairs while the puzzle keeps exactly one solution. The legacy 2.5s
 * time budget is gone on purpose - a fixed pass over all anchors keeps the
 * result deterministic for a given seed.
 */
export function generatePuzzle(seed: number, targetGivens = 26): GeneratedSudoku {
  const random = createSeededRandom(seed);
  const solution = generateSolution(random);
  const puzzle = solution.slice();
  let givens = CELLS;

  const anchors: number[] = [];
  for (let position = 0; position <= 40; position += 1) anchors.push(position);
  const order = shuffleWith(anchors, random);

  for (const position of order) {
    if (givens <= targetGivens) break;
    const mirror = CELLS - 1 - position;
    const first = puzzle[position] ?? 0;
    const second = puzzle[mirror] ?? 0;
    if (!first && !second) continue;
    puzzle[position] = 0;
    puzzle[mirror] = 0;
    if (countSolutions(puzzle, 2) === 1) {
      givens -= position === mirror ? 1 : (first ? 1 : 0) + (second ? 1 : 0);
    } else {
      puzzle[position] = first;
      puzzle[mirror] = second;
    }
  }

  return { puzzle, solution, givens };
}
