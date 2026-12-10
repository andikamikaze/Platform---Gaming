/*
 * Pure minesweeper rules, ported from Gaming/minesweeper.js. No Phaser, no
 * DOM: reused by the scene, the session, the level validator and unit tests.
 *
 * Grids are row-major `grid[y][x]`; 1 means mine/flagged/revealed, 0 means not.
 */
export type MineGrid = number[][];

export interface MineState {
  cols: number;
  rows: number;
  mines: MineGrid;
  revealed: MineGrid;
  flags: MineGrid;
}

/** Minimal level shape the rules need (levels.ts extends it). */
export interface MinesweeperLevelSpec {
  cols: number;
  rows: number;
  mines: number;
  seed: number;
}

export interface Cell {
  x: number;
  y: number;
}

/** Legacy seeded RNG, ported verbatim. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function rand(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function blankGrid(cols: number, rows: number): MineGrid {
  const grid: MineGrid = [];
  for (let y = 0; y < rows; y += 1) grid.push(new Array<number>(cols).fill(0));
  return grid;
}

export function cloneGrid(grid: MineGrid): MineGrid {
  return grid.map((row) => row.slice());
}

/** Number of mines in the 8 neighbours of (x, y). */
export function neighborCount(grid: MineGrid, x: number, y: number): number {
  let n = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (ny < 0 || ny >= grid.length || nx < 0 || nx >= (grid[0]?.length ?? 0)) continue;
      if (grid[ny]?.[nx]) n += 1;
    }
  }
  return n;
}

/**
 * Mine grid guaranteeing a mine-free 3x3 zone around (safeX, safeY). If the
 * board is too small for that, at least the safe cell itself stays clear.
 * `rng` defaults to Math.random but campaign boards always pass a seeded one.
 */
export function placeMines(
  cols: number,
  rows: number,
  count: number,
  safeX: number,
  safeY: number,
  rng: () => number = Math.random,
): MineGrid {
  const grid = blankGrid(cols, rows);
  const inSafe = (x: number, y: number): boolean => Math.abs(x - safeX) <= 1 && Math.abs(y - safeY) <= 1;

  let pool: Array<[number, number]> = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) if (!inSafe(x, y)) pool.push([x, y]);
  }
  if (pool.length < count) {
    // tiny board fallback: protect only the clicked cell
    pool = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) if (!(x === safeX && y === safeY)) pool.push([x, y]);
    }
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const t = pool[i] as [number, number];
    pool[i] = pool[j] as [number, number];
    pool[j] = t;
  }
  const n = Math.max(0, Math.min(count, pool.length));
  for (let i = 0; i < n; i += 1) {
    const cell = pool[i];
    if (cell) grid[cell[1]]![cell[0]] = 1;
  }
  return grid;
}

/** Blank state: `{ cols, rows, mines, revealed, flags }`. */
export function makeState(cols: number, rows: number, mines?: MineGrid): MineState {
  return {
    cols,
    rows,
    mines: mines ?? blankGrid(cols, rows),
    revealed: blankGrid(cols, rows),
    flags: blankGrid(cols, rows),
  };
}

/**
 * Pure state transition: reveal (x, y) and BFS-flood every zero-neighbour
 * chain. The input state is never mutated; returns a NEW state (or the same
 * object when nothing can be revealed: flagged, already open, or a mine).
 */
export function floodReveal(state: MineState, x: number, y: number): MineState {
  if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return state;
  if (state.revealed[y]?.[x] || state.flags[y]?.[x] || state.mines[y]?.[x]) return state;

  const revealed = cloneGrid(state.revealed);
  const queue: Array<[number, number]> = [[x, y]];
  let head = 0;
  revealed[y]![x] = 1;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    if (!current) continue;
    const [cx, cy] = current;
    if (neighborCount(state.mines, cx, cy) !== 0) continue;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) continue;
        if (revealed[ny]?.[nx] || state.flags[ny]?.[nx] || state.mines[ny]?.[nx]) continue;
        revealed[ny]![nx] = 1;
        queue.push([nx, ny]);
      }
    }
  }
  return { cols: state.cols, rows: state.rows, mines: state.mines, flags: state.flags, revealed };
}

export function countCells(grid: MineGrid): number {
  let n = 0;
  for (const row of grid) for (const value of row) if (value) n += 1;
  return n;
}

/** Legacy first-click seed: the level seed mixed with the clicked cell. */
export function firstClickSeed(levelSeed: number, x: number, y: number): number {
  return ((levelSeed >>> 0) ^ (((y * 131 + x) * 0x9e3779b1) >>> 0)) >>> 0;
}

/** Deterministic mine layout for a level and a first click (legacy behaviour). */
export function buildBoard(level: MinesweeperLevelSpec, safeX: number, safeY: number): MineGrid {
  const rng = mulberry32(firstClickSeed(level.seed, safeX, safeY));
  return placeMines(level.cols, level.rows, level.mines, safeX, safeY, rng);
}

export function isCleared(state: MineState): boolean {
  return countCells(state.revealed) === state.cols * state.rows - countCells(state.mines);
}

/* ------------------------------- solver ---------------------------------- */

export interface Deduction {
  safe: Cell[];
  mines: Cell[];
}

/**
 * One logical deduction pass: every revealed number constrains its hidden
 * neighbours, plus the global "mines left" count. Repeats until stable.
 */
export function deduce(state: MineState, totalMines: number): Deduction {
  const flags = cloneGrid(state.flags);
  const safe = new Map<string, Cell>();
  const mines = new Map<string, Cell>();
  let changed = true;

  while (changed) {
    changed = false;
    const flagged = countCells(flags);

    for (let y = 0; y < state.rows; y += 1) {
      for (let x = 0; x < state.cols; x += 1) {
        if (!state.revealed[y]?.[x]) continue;
        const number = neighborCount(state.mines, x, y);
        if (number === 0) continue;

        const hidden: Cell[] = [];
        let flaggedAround = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) continue;
            if (state.revealed[ny]?.[nx]) continue;
            if (flags[ny]?.[nx]) flaggedAround += 1;
            else hidden.push({ x: nx, y: ny });
          }
        }
        const remaining = number - flaggedAround;
        if (remaining === 0) {
          for (const cell of hidden) {
            if (mines.has(key(cell))) continue;
            if (!safe.has(key(cell))) {
              safe.set(key(cell), cell);
              changed = true;
            }
          }
        } else if (remaining === hidden.length) {
          for (const cell of hidden) {
            if (safe.has(key(cell))) continue;
            if (!mines.has(key(cell))) {
              mines.set(key(cell), cell);
              changed = true;
            }
            if (!flags[cell.y]?.[cell.x]) {
              flags[cell.y]![cell.x] = 1;
              changed = true;
            }
          }
        }
      }
    }

    const hidden: Cell[] = [];
    for (let y = 0; y < state.rows; y += 1) {
      for (let x = 0; x < state.cols; x += 1) {
        if (!state.revealed[y]?.[x] && !flags[y]?.[x]) hidden.push({ x, y });
      }
    }
    const minesLeft = totalMines - flagged;
    if (minesLeft === 0) {
      for (const cell of hidden) {
        if (!safe.has(key(cell))) {
          safe.set(key(cell), cell);
          changed = true;
        }
      }
    } else if (minesLeft === hidden.length) {
      for (const cell of hidden) {
        if (safe.has(key(cell))) continue;
        if (!mines.has(key(cell))) {
          mines.set(key(cell), cell);
          changed = true;
        }
        if (!flags[cell.y]?.[cell.x]) {
          flags[cell.y]![cell.x] = 1;
          changed = true;
        }
      }
    }
  }

  return { safe: [...safe.values()], mines: [...mines.values()] };
}

export interface SolveResult {
  solved: boolean;
  revealedSafe: number;
  totalSafe: number;
}

/**
 * No-guess solver: clears the board only with cells it has proven safe.
 * Used to validate generated boards and to power the hint.
 */
export function logicalSolve(level: MinesweeperLevelSpec, safeX: number, safeY: number): SolveResult {
  return solveBoard(buildBoard(level, safeX, safeY), safeX, safeY);
}

/** No-guess solver over a concrete mine grid. */
export function solveBoard(mines: MineGrid, safeX: number, safeY: number): SolveResult {
  const rows = mines.length;
  const cols = mines[0]?.length ?? 0;
  const totalSafe = cols * rows - countCells(mines);
  let state = makeState(cols, rows, mines);
  state = floodReveal(state, safeX, safeY);

  for (;;) {
    if (isCleared(state)) {
      return { solved: true, revealedSafe: countCells(state.revealed), totalSafe };
    }
    const { safe } = deduce(state, countCells(mines));
    if (safe.length === 0) {
      return { solved: false, revealedSafe: countCells(state.revealed), totalSafe };
    }
    for (const cell of safe) {
      if (mines[cell.y]?.[cell.x]) {
        return { solved: false, revealedSafe: countCells(state.revealed), totalSafe };
      }
      state = floodReveal(state, cell.x, cell.y);
    }
  }
}

/** Hint: a proven-safe hidden cell, or null when the position needs a guess. */
export function hintCell(state: MineState, totalMines: number): Cell | null {
  const { safe } = deduce(state, totalMines);
  return safe[0] ?? null;
}

function key(cell: Cell): string {
  return `${cell.x},${cell.y}`;
}
