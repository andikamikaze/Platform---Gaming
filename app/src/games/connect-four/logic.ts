/*
 * Pure Connect Four rules and AI. No Phaser, no DOM: shared by the scene,
 * the campaign validator and unit tests. Ported from Gaming/connect-four.js.
 */
export const ROWS = 6;
export const COLS = 7;

/** 1 = Red (human), 2 = Blue (AI). */
export type Player = 1 | 2;
export type Cell = 0 | Player;
export type Grid = Cell[][];
export type CellRef = readonly [number, number];
export type RandomFn = () => number;

/** Center-first move preference, same as the legacy AI. */
export const MOVE_ORDER = [3, 2, 4, 1, 5, 0, 6] as const;

export function emptyGrid(): Grid {
  return Array.from({ length: ROWS }, () => new Array<Cell>(COLS).fill(0));
}

export function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => row.slice());
}

export function cellAt(grid: Grid, row: number, col: number): Cell {
  return grid[row]?.[col] ?? 0;
}

export function setCell(grid: Grid, row: number, col: number, value: Cell): void {
  const line = grid[row];
  if (line) line[col] = value;
}

/** Lowest empty row of a column, or -1 when the column is full. */
export function lowRow(grid: Grid, col: number): number {
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    if (!cellAt(grid, row, col)) return row;
  }
  return -1;
}

export function legalColumns(grid: Grid): number[] {
  return MOVE_ORDER.filter((col) => !cellAt(grid, 0, col));
}

/**
 * Winning line through (row, col), including the whole contiguous run.
 * Returns null when that cell is empty or not part of four in a row.
 */
export function winCellsAt(grid: Grid, row: number, col: number): CellRef[] | null {
  const player = cellAt(grid, row, col);
  if (!player) return null;
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ] as const;
  for (const [dr, dc] of directions) {
    const cells: Array<[number, number]> = [[row, col]];
    for (let step = 1; step < 4; step += 1) {
      const rr = row + dr * step;
      const cc = col + dc * step;
      if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || cellAt(grid, rr, cc) !== player) break;
      cells.push([rr, cc]);
    }
    for (let step = 1; step < 4; step += 1) {
      const rr = row - dr * step;
      const cc = col - dc * step;
      if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || cellAt(grid, rr, cc) !== player) break;
      cells.unshift([rr, cc]);
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}

export function winnerOf(grid: Grid): 0 | Player {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS - 3; col += 1) {
      const player = cellAt(grid, row, col);
      if (
        player &&
        cellAt(grid, row, col + 1) === player &&
        cellAt(grid, row, col + 2) === player &&
        cellAt(grid, row, col + 3) === player
      ) {
        return player;
      }
    }
  }
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS - 3; row += 1) {
      const player = cellAt(grid, row, col);
      if (
        player &&
        cellAt(grid, row + 1, col) === player &&
        cellAt(grid, row + 2, col) === player &&
        cellAt(grid, row + 3, col) === player
      ) {
        return player;
      }
    }
  }
  for (let row = 0; row < ROWS - 3; row += 1) {
    for (let col = 0; col < COLS - 3; col += 1) {
      const player = cellAt(grid, row, col);
      if (
        player &&
        cellAt(grid, row + 1, col + 1) === player &&
        cellAt(grid, row + 2, col + 2) === player &&
        cellAt(grid, row + 3, col + 3) === player
      ) {
        return player;
      }
      const other = cellAt(grid, row + 3, col);
      if (
        other &&
        cellAt(grid, row + 2, col + 1) === other &&
        cellAt(grid, row + 1, col + 2) === other &&
        cellAt(grid, row, col + 3) === other
      ) {
        return other;
      }
    }
  }
  return 0;
}

export interface DiscCount {
  red: number;
  blue: number;
  filled: number;
}

export function countDiscs(grid: Grid): DiscCount {
  let red = 0;
  let blue = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell === 1) red += 1;
      else if (cell === 2) blue += 1;
    }
  }
  return { red, blue, filled: red + blue };
}

/** True when every column is a solid stack from the bottom up. */
export function isGravityValid(grid: Grid): boolean {
  for (let col = 0; col < COLS; col += 1) {
    let seenEmpty = false;
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      if (!cellAt(grid, row, col)) seenEmpty = true;
      else if (seenEmpty) return false;
    }
  }
  return true;
}

/* ------------------------------- evaluation ------------------------------- */

function score4(a: Cell, b: Cell, c: Cell, d: Cell): number {
  let mine = 0;
  let yours = 0;
  for (const value of [a, b, c, d]) {
    if (value === 2) mine += 1;
    else if (value === 1) yours += 1;
  }
  if (mine && yours) return 0;
  if (mine === 4) return 100000;
  if (yours === 4) return -100000;
  if (mine === 3) return 60;
  if (yours === 3) return -80;
  if (mine === 2) return 9;
  if (yours === 2) return -10;
  return 0;
}

/** Static score from Blue's (seat 2) point of view. */
export function evaluate(grid: Grid): number {
  let total = 0;
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      total += score4(
        cellAt(grid, row, col),
        cellAt(grid, row, col + 1),
        cellAt(grid, row, col + 2),
        cellAt(grid, row, col + 3),
      );
    }
  }
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < 3; row += 1) {
      total += score4(
        cellAt(grid, row, col),
        cellAt(grid, row + 1, col),
        cellAt(grid, row + 2, col),
        cellAt(grid, row + 3, col),
      );
    }
  }
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      total += score4(
        cellAt(grid, row, col),
        cellAt(grid, row + 1, col + 1),
        cellAt(grid, row + 2, col + 2),
        cellAt(grid, row + 3, col + 3),
      );
      total += score4(
        cellAt(grid, row + 3, col),
        cellAt(grid, row + 2, col + 1),
        cellAt(grid, row + 1, col + 2),
        cellAt(grid, row, col + 3),
      );
    }
  }
  for (let row = 0; row < ROWS; row += 1) {
    if (cellAt(grid, row, 3) === 2) total += 4;
    else if (cellAt(grid, row, 3) === 1) total -= 4;
  }
  return total;
}

/** Minimax with alpha-beta pruning; Blue (2) maximises, Red (1) minimises. */
export function minimax(
  grid: Grid,
  depth: number,
  alpha: number,
  beta: number,
  maxing: boolean,
): number {
  const winner = winnerOf(grid);
  if (winner === 2) return 100000 + depth * 10;
  if (winner === 1) return -100000 - depth * 10;

  const columns = legalColumns(grid);
  if (!columns.length) return 0;
  if (depth === 0) return evaluate(grid);

  if (maxing) {
    let best = Number.NEGATIVE_INFINITY;
    for (const col of columns) {
      const row = lowRow(grid, col);
      if (row < 0) continue;
      setCell(grid, row, col, 2);
      const value = minimax(grid, depth - 1, alpha, beta, false);
      setCell(grid, row, col, 0);
      if (value > best) best = value;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  let best = Number.POSITIVE_INFINITY;
  for (const col of columns) {
    const row = lowRow(grid, col);
    if (row < 0) continue;
    setCell(grid, row, col, 1);
    const value = minimax(grid, depth - 1, alpha, beta, true);
    setCell(grid, row, col, 0);
    if (value < best) best = value;
    if (best < beta) beta = best;
    if (alpha >= beta) break;
  }
  return best;
}

/* ------------------------------ forced wins ------------------------------- */

/**
 * Can `seat` force a win within `moves` of its own drops while the opponent
 * answers every legal column? Mutates and restores `grid`.
 */
export function forcedWinFrom(grid: Grid, seat: Player, moves: number): boolean {
  if (moves <= 0) return false;
  const columns = legalColumns(grid);
  if (!columns.length) return false;
  for (const col of columns) {
    const row = lowRow(grid, col);
    if (row < 0) continue;
    setCell(grid, row, col, seat);
    let ok = Boolean(winCellsAt(grid, row, col));
    if (!ok && moves > 1) ok = canForceWinAfter(grid, seat, moves - 1);
    setCell(grid, row, col, 0);
    if (ok) return true;
  }
  return false;
}

function canForceWinAfter(grid: Grid, seat: Player, moves: number): boolean {
  const columns = legalColumns(grid);
  if (!columns.length) return false;
  const foe: Player = seat === 1 ? 2 : 1;
  for (const col of columns) {
    const row = lowRow(grid, col);
    if (row < 0) continue;
    setCell(grid, row, col, foe);
    const foeWins = Boolean(winCellsAt(grid, row, col));
    const ok = !foeWins && forcedWinFrom(grid, seat, moves);
    setCell(grid, row, col, 0);
    if (!ok) return false;
  }
  return true;
}

/** Public immutable wrapper used by levels and tests. */
export function canForceWin(grid: Grid, seat: Player, moves: number): boolean {
  return forcedWinFrom(cloneGrid(grid), seat, moves);
}

/** Soonest forced win (in own drops) after playing `col`; 0 means none. */
export function winPliesForColumn(
  grid: Grid,
  col: number,
  seat: Player,
  maxMoves = 3,
): number {
  const row = lowRow(grid, col);
  if (row < 0) return 0;
  setCell(grid, row, col, seat);
  if (winCellsAt(grid, row, col)) {
    setCell(grid, row, col, 0);
    return 1;
  }
  setCell(grid, row, col, 0);
  for (let moves = 2; moves <= maxMoves; moves += 1) {
    setCell(grid, row, col, seat);
    const ok = canForceWinAfter(grid, seat, moves - 1);
    setCell(grid, row, col, 0);
    if (ok) return moves;
  }
  return 0;
}

export type ThreatMap = Record<Player, Map<number, number>>;

/** Column -> drops needed to force a win, for both seats. Mutates nothing. */
export function analyzeThreats(grid: Grid, maxMoves = 3): ThreatMap {
  const work = cloneGrid(grid);
  const map: ThreatMap = { 1: new Map(), 2: new Map() };
  for (const seat of [1, 2] as const) {
    for (const col of legalColumns(work)) {
      const plies = winPliesForColumn(work, col, seat, maxMoves);
      if (plies) map[seat].set(col, plies);
    }
  }
  return map;
}

/**
 * Best column for `seat`. The forced-win scan runs first: take the fastest
 * win, otherwise block the rival's fastest one; minimax with a random
 * tie-break is the fallback. `smart = false` keeps Easy AI simple.
 */
export function bestColumn(
  grid: Grid,
  seat: Player,
  depth: number,
  smart = true,
  random: RandomFn = Math.random,
): number {
  const columns = legalColumns(grid);
  if (!columns.length) return -1;

  if (smart) {
    const threats = analyzeThreats(grid, 3);
    for (const owner of [seat, (3 - seat) as Player] as const) {
      const hits = threats[owner];
      if (!hits.size) continue;
      const fastest = Math.min(...hits.values());
      const picks = [...hits].filter(([, plies]) => plies === fastest).map(([col]) => col);
      return picks[Math.floor(random() * picks.length)] ?? picks[0] ?? -1;
    }
  }

  const work = cloneGrid(grid);
  let best = seat === 2 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  let picks: number[] = [];
  for (const col of columns) {
    const row = lowRow(work, col);
    if (row < 0) continue;
    setCell(work, row, col, seat);
    const value = minimax(work, depth - 1, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, seat !== 2);
    setCell(work, row, col, 0);
    const better = seat === 2 ? value > best : value < best;
    if (better) {
      best = value;
      picks = [col];
    } else if (value === best) {
      picks.push(col);
    }
  }
  return picks[Math.floor(random() * picks.length)] ?? picks[0] ?? -1;
}

/* --------------------------------- drops ---------------------------------- */

export interface DropOutcome {
  grid: Grid;
  row: number;
  col: number;
  player: Player;
  winCells: CellRef[] | null;
  draw: boolean;
}

/** Immutable drop: returns the next grid plus what happened, or null. */
export function dropDisc(grid: Grid, col: number, player: Player): DropOutcome | null {
  if (!Number.isInteger(col) || col < 0 || col >= COLS) return null;
  const row = lowRow(grid, col);
  if (row < 0) return null;
  const next = cloneGrid(grid);
  setCell(next, row, col, player);
  const winCells = winCellsAt(next, row, col);
  const draw = !winCells && countDiscs(next).filled >= ROWS * COLS;
  return { grid: next, row, col, player, winCells, draw };
}

/* --------------------------------- random --------------------------------- */

/** Mulberry32: the same seeded RNG the legacy campaign generator used. */
export function createSeededRandom(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), 1 | value);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
