/*
 * Pure nonogram rules, line solver and seeded picture generator, ported from
 * Gaming/nonogram.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

/** Row-major 0/1 picture (the hidden solution). */
export type Solution = number[][];
/** Player marks: 0 blank, 1 filled, 2 crossed (X). */
export type Marks = number[][];
/** Solver state: -1 unknown, 0 empty, 1 filled. */
export type SolveCell = -1 | 0 | 1;

export const UNKNOWN: SolveCell = -1;
export const EMPTY: SolveCell = 0;
export const FILLED: SolveCell = 1;

/**
 * Run-length encoder, same semantics as the legacy game: 1 counts as filled,
 * anything else as empty. Returns e.g. [1, 2] or [] for an empty line.
 */
export function cluesFrom(line: readonly number[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const value of line) {
    if (value === 1) run += 1;
    else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out;
}

/** True when the filled pattern of `line` has exactly the given runs. */
export function matchesClue(line: readonly number[], clues: readonly number[]): boolean {
  const actual = cluesFrom(line);
  if (actual.length !== clues.length) return false;
  return actual.every((value, index) => value === clues[index]);
}

/** Legacy grid strings ("1" filled, "0" empty) to a 0/1 picture. */
export function gridToSolution(grid: readonly string[]): Solution {
  return grid.map((row) => [...row].map((char) => (char === "1" ? 1 : 0)));
}

export function solutionToGrid(solution: readonly (readonly number[])[]): string[] {
  return solution.map((row) => row.map((value) => (value === 1 ? "1" : "0")).join(""));
}

/** Row and column clue sets for a complete picture. */
export function cluesOf(solution: readonly (readonly number[])[]): { rows: number[][]; cols: number[][] } {
  const height = solution.length;
  const width = solution[0]?.length ?? 0;
  const rows = solution.map((row) => cluesFrom(row));
  const cols: number[][] = [];
  for (let x = 0; x < width; x += 1) {
    const column: number[] = [];
    for (let y = 0; y < height; y += 1) column.push(solution[y]?.[x] === 1 ? 1 : 0);
    cols.push(cluesFrom(column));
  }
  return { rows, cols };
}

/** Seeded RNG (mulberry32), identical to the legacy endless generator. */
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

/** Endless board size by level, ported from the legacy game. */
export function endlessSize(level: number): [number, number] {
  const tier = Math.max(0, level - 101);
  if (tier < 20) return [9, 9];
  if (tier < 50) return [10, 10];
  if (tier < 100) return [11, 11];
  return [12, 12];
}

/**
 * Legacy picture generator: ~55% density with horizontal mirror symmetry,
 * retried until the picture is between 20% and 90% filled. Deterministic
 * when `random` is a seeded RNG.
 */
export function genSolutionSeeded(width: number, height: number, random: () => number): Solution {
  for (;;) {
    const half = Math.ceil(width / 2);
    const solution: Solution = [];
    let filled = 0;
    for (let y = 0; y < height; y += 1) {
      const row = new Array<number>(width).fill(0);
      for (let x = 0; x < half; x += 1) {
        const value = random() < 0.55 ? 1 : 0;
        row[x] = value;
        row[width - 1 - x] = value;
      }
      for (let x = 0; x < width; x += 1) filled += row[x] ?? 0;
      solution.push(row);
    }
    if (filled >= width * height * 0.2 && filled <= width * height * 0.9) return solution;
  }
}

/* --------------------------------- solver --------------------------------- */

/**
 * Every placement of `clues` in a line of `length` cells that agrees with the
 * known cells. Returns 0/1 arrays; an empty list means the line contradicts.
 */
function lineOptions(length: number, clues: readonly number[], known: readonly SolveCell[]): SolveCell[][] {
  const options: SolveCell[][] = [];
  const line = new Array<SolveCell>(length).fill(EMPTY);

  const place = (clueIndex: number, position: number): void => {
    if (clueIndex === clues.length) {
      for (let index = position; index < length; index += 1) {
        if (known[index] === FILLED) return;
      }
      options.push(line.slice());
      return;
    }

    const run = clues[clueIndex] ?? 0;
    let tail = clues.length - clueIndex - 1;
    for (let index = clueIndex + 1; index < clues.length; index += 1) tail += clues[index] ?? 0;
    const lastStart = length - run - tail;

    for (let start = position; start <= lastStart; start += 1) {
      let fits = true;
      for (let index = position; index < start; index += 1) {
        if (known[index] === FILLED) {
          fits = false;
          break;
        }
      }
      if (!fits) continue;
      for (let index = start; index < start + run; index += 1) {
        if (known[index] === EMPTY) {
          fits = false;
          break;
        }
      }
      if (!fits) continue;
      const separator = clueIndex < clues.length - 1 ? start + run : -1;
      if (separator >= 0 && known[separator] === FILLED) continue;

      for (let index = start; index < start + run; index += 1) line[index] = FILLED;
      place(clueIndex + 1, separator >= 0 ? separator + 1 : start + run);
      for (let index = start; index < start + run; index += 1) line[index] = EMPTY;
    }
  };

  place(0, 0);
  return options;
}

interface ChangeFlag {
  changed: boolean;
}

/** One line of the constraint propagation: returns false on a contradiction. */
function applyLine(
  state: SolveCell[],
  offset: number,
  stride: number,
  length: number,
  clues: readonly number[],
  flag: ChangeFlag,
): boolean {
  const known: SolveCell[] = [];
  for (let index = 0; index < length; index += 1) known.push(state[offset + index * stride] ?? UNKNOWN);
  const options = lineOptions(length, clues, known);
  if (options.length === 0) return false;

  for (let index = 0; index < length; index += 1) {
    const first = options[0]?.[index];
    if (first === undefined) continue;
    let agreed = true;
    for (const option of options) {
      if (option[index] !== first) {
        agreed = false;
        break;
      }
    }
    if (agreed && known[index] !== first) {
      state[offset + index * stride] = first;
      flag.changed = true;
    }
  }
  return true;
}

/** Repeated row/column propagation until stable. False means contradiction. */
export function propagate(
  state: SolveCell[],
  width: number,
  height: number,
  rowsClues: readonly (readonly number[])[],
  colsClues: readonly (readonly number[])[],
): boolean {
  const flag: ChangeFlag = { changed: true };
  while (flag.changed) {
    flag.changed = false;
    for (let y = 0; y < height; y += 1) {
      if (!applyLine(state, y * width, 1, width, rowsClues[y] ?? [], flag)) return false;
    }
    for (let x = 0; x < width; x += 1) {
      if (!applyLine(state, x, width, height, colsClues[x] ?? [], flag)) return false;
    }
  }
  return true;
}

function toSolution(state: readonly SolveCell[], width: number, height: number): Solution {
  const solution: Solution = [];
  for (let y = 0; y < height; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < width; x += 1) row.push(state[y * width + x] === FILLED ? 1 : 0);
    solution.push(row);
  }
  return solution;
}

/** Backtracking solver with line propagation. Returns one solution or null. */
export function solvePuzzle(
  rowsClues: readonly (readonly number[])[],
  colsClues: readonly (readonly number[])[],
  width: number,
  height: number,
  budget = 400000,
): Solution | null {
  const state = new Array<SolveCell>(width * height).fill(UNKNOWN);
  let nodes = 0;

  const search = (): boolean => {
    nodes += 1;
    if (nodes > budget) return false;
    if (!propagate(state, width, height, rowsClues, colsClues)) return false;
    const index = state.indexOf(UNKNOWN);
    if (index < 0) return true;

    const snapshot = state.slice();
    for (const value of [FILLED, EMPTY] as const) {
      state[index] = value;
      if (search()) return true;
      for (let cell = 0; cell < state.length; cell += 1) state[cell] = snapshot[cell] ?? UNKNOWN;
    }
    return false;
  };

  return search() ? toSolution(state, width, height) : null;
}

/**
 * Counts solutions up to `limit` with the same search. Returns at most
 * `limit`; 0 means the clues contradict.
 */
export function countSolutions(
  rowsClues: readonly (readonly number[])[],
  colsClues: readonly (readonly number[])[],
  width: number,
  height: number,
  limit = 2,
  budget = 400000,
): number {
  const state = new Array<SolveCell>(width * height).fill(UNKNOWN);
  let found = 0;
  let nodes = 0;

  const search = (): void => {
    if (found >= limit) return;
    nodes += 1;
    if (nodes > budget) return;
    if (!propagate(state, width, height, rowsClues, colsClues)) return;
    const index = state.indexOf(UNKNOWN);
    if (index < 0) {
      found += 1;
      return;
    }

    const snapshot = state.slice();
    for (const value of [FILLED, EMPTY] as const) {
      state[index] = value;
      search();
      for (let cell = 0; cell < state.length; cell += 1) state[cell] = snapshot[cell] ?? UNKNOWN;
      if (found >= limit) return;
    }
  };

  search();
  return found;
}
