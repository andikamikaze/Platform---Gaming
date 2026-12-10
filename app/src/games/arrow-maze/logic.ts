/*
 * Pure arrow-maze rules. A winding arrow only leaves when the straight lane
 * ahead of its head is empty (other arrows AND its own body block it). Also
 * hosts the greedy solver and the rail-slicing math used by the exit
 * animation. No Phaser, no DOM.
 */

/** 0 up, 1 right, 2 down, 3 left. */
export const DIR_VECTORS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export type Direction = 0 | 1 | 2 | 3;

/** Legacy arrow palette (five neon inks). */
export const PALETTE = [0xff2e97, 0x2ea8ff, 0x3ef07a, 0xffd21f, 0xb44dff] as const;

export interface ArrowSpec {
  /** Row-major cell indexes walking from tail to head. */
  cells: number[];
  /** Direction of the straight exit lane in front of the head. */
  dir: Direction;
  /** Index into PALETTE. */
  palette: number;
}

export interface ArrowBoardData {
  w: number;
  h: number;
  arrows: readonly ArrowSpec[];
}

export interface BoardArrow {
  id: number;
  cells: number[];
  dir: Direction;
  palette: number;
}

export interface Board {
  w: number;
  h: number;
  /** Arrow id per cell, 0 when empty. */
  grid: number[];
  arrows: Map<number, BoardArrow>;
}

export interface Point {
  x: number;
  y: number;
}

export function createBoard(data: ArrowBoardData): Board {
  const grid = new Array<number>(data.w * data.h).fill(0);
  const arrows = new Map<number, BoardArrow>();
  data.arrows.forEach((spec, index) => {
    const id = index + 1;
    for (const cell of spec.cells) grid[cell] = id;
    arrows.set(id, { id, cells: [...spec.cells], dir: spec.dir, palette: spec.palette });
  });
  return { w: data.w, h: data.h, grid, arrows };
}

export function cloneBoard(board: Board): Board {
  const arrows = new Map<number, BoardArrow>();
  for (const [id, arrow] of board.arrows) arrows.set(id, { ...arrow, cells: [...arrow.cells] });
  return { w: board.w, h: board.h, grid: [...board.grid], arrows };
}

/**
 * True when the straight lane from the head to the board edge is free.
 * The arrow's own body always blocks; `ignoreId` lets the arrow ignore the
 * grid entries it already occupies.
 */
export function laneClear(
  grid: readonly number[],
  w: number,
  h: number,
  cells: readonly number[],
  dir: Direction,
  ignoreId: number,
): boolean {
  const head = cells[cells.length - 1];
  if (head === undefined) return true;
  const own = new Set(cells);
  const [dx, dy] = DIR_VECTORS[dir];
  let x = head % w;
  let y = Math.floor(head / w);
  for (;;) {
    x += dx;
    y += dy;
    if (x < 0 || x >= w || y < 0 || y >= h) return true;
    const index = y * w + x;
    if (own.has(index)) return false;
    const occupant = grid[index] ?? 0;
    if (occupant !== 0 && occupant !== ignoreId) return false;
  }
}

export function isRemovable(board: Board, id: number): boolean {
  const arrow = board.arrows.get(id);
  if (!arrow) return false;
  return laneClear(board.grid, board.w, board.h, arrow.cells, arrow.dir, id);
}

export function removableIds(board: Board): number[] {
  const ids: number[] = [];
  for (const id of board.arrows.keys()) if (isRemovable(board, id)) ids.push(id);
  return ids.sort((a, b) => a - b);
}

export function removeArrow(board: Board, id: number): BoardArrow | null {
  const arrow = board.arrows.get(id);
  if (!arrow) return null;
  for (const cell of arrow.cells) board.grid[cell] = 0;
  board.arrows.delete(id);
  return arrow;
}

export type FireOutcome =
  | { kind: "empty" }
  | { kind: "blocked"; id: number }
  | {
      kind: "removed";
      id: number;
      cells: number[];
      dir: Direction;
      palette: number;
      cleared: boolean;
    };

/** Taps a cell: empties are ignored, blocked arrows bump, free arrows leave. */
export function fireAt(board: Board, cell: number): FireOutcome {
  const id = board.grid[cell] ?? 0;
  if (id === 0) return { kind: "empty" };
  const arrow = board.arrows.get(id);
  if (!arrow) return { kind: "empty" };
  if (!isRemovable(board, id)) return { kind: "blocked", id };
  const removed = removeArrow(board, id);
  if (!removed) return { kind: "empty" };
  return {
    kind: "removed",
    id,
    cells: [...removed.cells],
    dir: removed.dir,
    palette: removed.palette,
    cleared: board.arrows.size === 0,
  };
}

/** Best hint: the longest removable arrow, lowest id on ties. */
export function bestArrow(board: Board): number | null {
  let best: number | null = null;
  let bestLength = -1;
  for (const id of removableIds(board)) {
    const length = board.arrows.get(id)?.cells.length ?? 0;
    if (length > bestLength) {
      best = id;
      bestLength = length;
    }
  }
  return best;
}

/**
 * Greedy solver. Removability is monotone (removing an arrow never blocks
 * another), so pulling every free arrow repeatedly is complete: a null result
 * means the board is stuck.
 */
export function solveBoard(board: Board): number[] | null {
  const work = cloneBoard(board);
  const order: number[] = [];
  let progress = true;
  while (work.arrows.size > 0 && progress) {
    progress = false;
    for (const id of removableIds(work)) {
      if (removeArrow(work, id)) {
        order.push(id);
        progress = true;
      }
    }
  }
  return work.arrows.size === 0 ? order : null;
}

export function isSolvable(board: Board): boolean {
  return solveBoard(board) !== null;
}

/** Direction between two adjacent row-major cells. */
export function dirBetween(from: number, to: number, w: number): Direction {
  const dx = (to % w) - (from % w);
  const dy = Math.floor(to / w) - Math.floor(from / w);
  if (dy === -1) return 0;
  if (dx === 1) return 1;
  if (dy === 1) return 2;
  return 3;
}

export function dirOfVector(from: Point, to: Point): Direction {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  if (dy === -1) return 0;
  if (dx === 1) return 1;
  if (dy === 1) return 2;
  return 3;
}

/* ------------------------------- rail math ------------------------------- */

export function railCumulative(rail: readonly Point[]): number[] {
  if (rail.length === 0) return [];
  const cum: number[] = [0];
  for (let i = 1; i < rail.length; i += 1) {
    const previous = rail[i - 1];
    const point = rail[i];
    if (!previous || !point) continue;
    cum.push((cum[i - 1] ?? 0) + Math.hypot(point.x - previous.x, point.y - previous.y));
  }
  return cum;
}

export function pointAt(rail: readonly Point[], cum: readonly number[], distance: number): Point {
  const total = cum[cum.length - 1] ?? 0;
  const s = Math.max(0, Math.min(distance, total));
  for (let i = 0; i < rail.length - 1; i += 1) {
    const from = rail[i];
    const to = rail[i + 1];
    const fromCum = cum[i] ?? 0;
    const toCum = cum[i + 1] ?? fromCum;
    if (!from || !to) continue;
    if (s <= toCum || i === rail.length - 2) {
      const segment = toCum - fromCum || 1;
      const t = (s - fromCum) / segment;
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
  }
  return rail[rail.length - 1] ?? { x: 0, y: 0 };
}

/** The visible piece of the snake between two arc-length positions. */
export function railSlice(
  rail: readonly Point[],
  cum: readonly number[],
  from: number,
  to: number,
): Point[] {
  const total = cum[cum.length - 1] ?? 0;
  const start = Math.max(0, Math.min(from, total));
  const end = Math.max(start, Math.min(to, total));
  if (end - start < 1e-4) return [pointAt(rail, cum, start)];

  const points: Point[] = [pointAt(rail, cum, start)];
  for (let i = 1; i < rail.length - 1; i += 1) {
    const distance = cum[i] ?? 0;
    const point = rail[i];
    if (point && distance > start + 1e-4 && distance < end - 1e-4) points.push(point);
  }
  points.push(pointAt(rail, cum, end));

  return points.filter((point, index) => {
    if (index === 0) return true;
    const previous = points[index - 1];
    return !previous || Math.hypot(point.x - previous.x, point.y - previous.y) > 1e-4;
  });
}

/* --------------------------------- random --------------------------------- */

/** Legacy mulberry32-style RNG. Deterministic for a given seed. */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
