/*
 * Pure Tetris rules, piece/bag geometry and campaign helpers, ported from
 * Gaming/tetris.js. No Phaser, no DOM: shared by the scene, the campaign
 * validator and the unit tests.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

export const COLS = 10;
export const ROWS = 20;
export const LINE_POINTS = [0, 100, 300, 500, 800] as const;
/** Lines needed to win a VS Bot duel (legacy BATTLE_TARGET). */
export const BATTLE_TARGET = 12;
/** Line-clear animation duration in ms (legacy CLEAR_MS). */
export const CLEAR_MS = 230;
/** Hard-drop animation duration in ms (legacy DROP_MS). */
export const DROP_MS = 95;

export type PieceType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";
export type CellType = PieceType | "G";
export type Matrix = number[][];

export interface PieceDef {
  readonly color: string;
  readonly matrix: Matrix;
}

/* Legacy insertion order matters: the 7-bag shuffles this exact roster. */
export const PIECES: Record<PieceType, PieceDef> = {
  I: { color: "#7dd3fc", matrix: [[1, 1, 1, 1]] },
  O: { color: "#fde68a", matrix: [[1, 1], [1, 1]] },
  T: { color: "#c4b5fd", matrix: [[0, 1, 0], [1, 1, 1]] },
  S: { color: "#86efac", matrix: [[0, 1, 1], [1, 1, 0]] },
  Z: { color: "#fca5a5", matrix: [[1, 1, 0], [0, 1, 1]] },
  J: { color: "#93c5fd", matrix: [[1, 0, 0], [1, 1, 1]] },
  L: { color: "#fdba74", matrix: [[0, 0, 1], [1, 1, 1]] },
};
export const PIECE_TYPES: readonly PieceType[] = ["I", "O", "T", "S", "Z", "J", "L"];
export const GARBAGE_COLOR = "#55607a";

export function isPieceType(value: string): value is PieceType {
  return (PIECE_TYPES as readonly string[]).includes(value);
}

export function colorOf(type: CellType): string {
  return type === "G" ? GARBAGE_COLOR : PIECES[type].color;
}

/* ------------------------------- geometry --------------------------------- */

export function cloneMatrix(matrix: Matrix): Matrix {
  return matrix.map((row) => row.slice());
}

export function rotateCW(matrix: Matrix): Matrix {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  const out: Matrix = [];
  for (let x = 0; x < cols; x += 1) {
    const row: number[] = [];
    for (let y = 0; y < rows; y += 1) row.push(matrix[rows - 1 - y]?.[x] ?? 0);
    out.push(row);
  }
  return out;
}

export function rotateCCW(matrix: Matrix): Matrix {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  const out: Matrix = [];
  for (let x = 0; x < cols; x += 1) {
    const row: number[] = [];
    for (let y = 0; y < rows; y += 1) row.push(matrix[y]?.[cols - 1 - x] ?? 0);
    out.push(row);
  }
  return out;
}

/** Matrix after `turns` clockwise quarter turns. */
export function rotated(matrix: Matrix, turns: number): Matrix {
  let out = cloneMatrix(matrix);
  const count = ((turns % 4) + 4) % 4;
  for (let turn = 0; turn < count; turn += 1) out = rotateCW(out);
  return out;
}

export interface Cell {
  t: CellType;
}

export type Row = Array<Cell | null>;
export type Board = Row[];

export function emptyRow(): Row {
  return new Array<Cell | null>(COLS).fill(null);
}

export function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () => emptyRow());
}

export function collide(board: Board, matrix: Matrix, px: number, py: number): boolean {
  for (let y = 0; y < matrix.length; y += 1) {
    const row = matrix[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x += 1) {
      if (!row[x]) continue;
      const bx = px + x;
      const by = py + y;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && board[by]?.[bx]) return true;
    }
  }
  return false;
}

export function eachCell(matrix: Matrix, px: number, py: number, fn: (x: number, y: number) => void): void {
  for (let y = 0; y < matrix.length; y += 1) {
    const row = matrix[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x += 1) {
      if (row[x]) fn(px + x, py + y);
    }
  }
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function boundsOf(matrix: Matrix): Bounds {
  let minX = COLS;
  let maxX = -1;
  let minY = ROWS;
  let maxY = -1;
  for (let y = 0; y < matrix.length; y += 1) {
    const row = matrix[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x += 1) {
      if (!row[x]) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return { minX, maxX, minY, maxY };
}

/** Lowest legal y for a piece at column x (legacy dropY). */
export function dropY(board: Board, matrix: Matrix, x: number, y: number): number {
  let out = y;
  while (!collide(board, matrix, x, out + 1)) out += 1;
  return out;
}

/* ------------------------------ pieces/bag -------------------------------- */

export interface ActivePiece {
  t: PieceType;
  m: Matrix;
  x: number;
  y: number;
  /** Monotonic id used by the bot plan and the view. */
  id: number;
}

export function spawnPiece(type: PieceType, id: number): ActivePiece {
  const matrix = cloneMatrix(PIECES[type].matrix);
  const width = matrix[0]?.length ?? 1;
  return { t: type, m: matrix, x: Math.floor((COLS - width) / 2), y: 0, id };
}

/** Deterministic mulberry32 RNG (legacy seedRng). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  state: number;
}

/** Stateful legacy rngNext: mutates `rng.state`. */
export function rngNext(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) | 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export interface Bag {
  rng: Rng;
  pieces: PieceType[];
  easy: boolean;
}

export function createBag(seed: number, opening = "", easy = false): Bag {
  const pieces = opening
    .split("")
    .filter(isPieceType)
    .reverse();
  return { rng: { state: seed >>> 0 }, pieces, easy };
}

/** Legacy drawBag: refill + Fisher-Yates shuffle when the bag runs out. */
export function drawBag(bag: Bag): PieceType {
  if (bag.pieces.length === 0) {
    bag.pieces = bag.easy ? ["I", "I", "O", "O", "T", "L", "J"] : [...PIECE_TYPES];
    for (let i = bag.pieces.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rngNext(bag.rng) * (i + 1));
      const a = bag.pieces[i];
      const b = bag.pieces[j];
      if (a !== undefined && b !== undefined) {
        bag.pieces[i] = b;
        bag.pieces[j] = a;
      }
    }
  }
  return bag.pieces.pop() ?? "I";
}

/* ------------------------------- scoring ---------------------------------- */

export function scoreFor(lines: number, level: number): number {
  const points = LINE_POINTS[Math.max(0, Math.min(LINE_POINTS.length - 1, lines))] ?? 0;
  return points * Math.max(1, Math.floor(level));
}

/** Gravity interval for a solo campaign level (legacy tickMsFor). */
export function tickMsFor(level: TetrisLevelDef, linesLevel: number): number {
  const ramp = Math.min(40, Math.floor(linesLevel / 4) * 4);
  return Math.max(75, Math.round(level.tick - ramp));
}

/* ------------------------------ level data -------------------------------- */

export interface TetrisMods {
  garbageEvery?: number;
}

export interface TetrisLevelDef extends PuzzleLevelData {
  name: string;
  /** uint32 seed for the deterministic 7-bag order. */
  seed: number;
  /** Optional opening pieces in play order (e.g. "IOT"). */
  opening?: string;
  /** Optional garbage rows, listed top -> bottom, applied at the bottom. */
  garbage: string[];
  /** Lines to clear to finish the level. */
  goal: number;
  /** Gravity interval in ms (lower = faster). */
  tick: number;
  mods?: TetrisMods;
  endless?: boolean;
}

/** Structural problems with one level definition (empty array = valid). */
export function levelProblems(level: TetrisLevelDef): string[] {
  const problems: string[] = [];
  if (!level.name?.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push(`Seed ${level.seed} must be a 32-bit unsigned integer.`);
  }
  if (level.opening !== undefined && level.opening.split("").some((ch) => !isPieceType(ch))) {
    problems.push(`Opening "${level.opening}" may only contain I O T S Z J L.`);
  }
  if (level.garbage.length > ROWS - 4) {
    problems.push(`Garbage has ${level.garbage.length} rows; at most ${ROWS - 4} fit.`);
  }
  for (const [index, row] of level.garbage.entries()) {
    if (row.length !== COLS) problems.push(`Garbage row ${index + 1} must be ${COLS} characters.`);
    if (/[^#.]/.test(row)) problems.push(`Garbage row ${index + 1} may only contain # and .`);
  }
  if (!Number.isInteger(level.goal) || level.goal < 1 || level.goal > 999) {
    problems.push(`Goal ${level.goal} must be an integer between 1 and 999.`);
  }
  if (!Number.isFinite(level.tick) || level.tick < 40 || level.tick > 5000) {
    problems.push(`Tick ${level.tick} must be between 40 and 5000 ms.`);
  }
  const every = level.mods?.garbageEvery;
  if (every !== undefined && (!Number.isInteger(every) || every < 1)) {
    problems.push("garbageEvery must be a positive integer.");
  }
  if (level.objective.type !== "clear") {
    problems.push(`Objective must be clear, got "${level.objective.type}".`);
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid, keeps spawn room, and
 * leaves one well column open through every garbage row: the deterministic
 * 7-bag always yields the pieces needed to fill and clear those rows.
 */
export function isLevelSolvable(level: TetrisLevelDef): boolean {
  if (levelProblems(level).length > 0) return false;
  if (level.garbage.length >= ROWS - 4) return false;
  return wellColumn(level.garbage) >= 0;
}

/** First column that is open in every garbage row, or -1 (empty rows -> 0). */
export function wellColumn(rows: readonly string[]): number {
  if (rows.length === 0) return 0;
  for (let x = 0; x < COLS; x += 1) {
    if (rows.every((row) => row[x] === ".")) return x;
  }
  return -1;
}

/** Writes the level garbage onto the bottom of a board (legacy applyLevelSetup). */
export function applyGarbageRows(board: Board, rows: readonly string[]): void {
  for (let i = 0; i < rows.length; i += 1) {
    const y = ROWS - rows.length + i;
    const row = board[y];
    if (!row) continue;
    const line = rows[i] ?? "";
    for (let x = 0; x < COLS; x += 1) {
      if (line[x] === "#") row[x] = { t: "G" };
    }
  }
}

/* --------------------------------- bot ------------------------------------ */

export interface SimResult {
  score: number;
}

/**
 * Legacy bot simulation: drop the piece at column x, score the resulting
 * height/holes/bumpiness/line-clear mix. `random` keeps the jitter testable.
 */
export function simulate(board: Board, matrix: Matrix, x: number, random: () => number): SimResult | null {
  let y = -4;
  if (collide(board, matrix, x, y)) return null;
  while (!collide(board, matrix, x, y + 1)) y += 1;
  const next = board.map((row) => row.slice());
  let dead = false;
  eachCell(matrix, x, y, (bx, by) => {
    if (by < 0) {
      dead = true;
      return;
    }
    const row = next[by];
    if (row) row[bx] = { t: "Z" };
  });
  if (dead) return null;

  const full: number[] = [];
  for (let r = 0; r < ROWS; r += 1) if (next[r]?.every((cell) => cell)) full.push(r);
  const kept = next.filter((_row, r) => !full.includes(r));
  while (kept.length < ROWS) kept.unshift(emptyRow());

  const heights = new Array<number>(COLS).fill(0);
  let holes = 0;
  for (let x2 = 0; x2 < COLS; x2 += 1) {
    let seen = false;
    for (let r = 0; r < ROWS; r += 1) {
      if (kept[r]?.[x2]) {
        if (!seen) heights[x2] = ROWS - r;
        seen = true;
      } else if (seen) holes += 1;
    }
  }
  const aggregate = heights.reduce((sum, value) => sum + value, 0);
  let bumpiness = 0;
  for (let x2 = 0; x2 < COLS - 1; x2 += 1) {
    bumpiness += Math.abs((heights[x2] ?? 0) - (heights[x2 + 1] ?? 0));
  }
  const score =
    0.76 * full.length -
    0.51 * aggregate -
    0.9 * holes -
    0.18 * bumpiness +
    (random() - 0.5) * 0.25;
  return { score };
}

export interface Plan {
  rot: number;
  x: number;
}

/** Legacy botPlan: try every distinct rotation/column and keep the best. */
export function botPlan(board: Board, piece: ActivePiece, random: () => number): Plan {
  let best: (Plan & { score: number }) | null = null;
  let matrix = cloneMatrix(piece.m);
  const seen = new Set<string>();
  for (let rotation = 0; rotation < 4; rotation += 1) {
    const signature = matrix.map((row) => row.join("")).join("|");
    if (!seen.has(signature)) {
      seen.add(signature);
      for (let x = -3; x < COLS; x += 1) {
        const result = simulate(board, matrix, x, random);
        if (result && (!best || result.score > best.score)) best = { rot: rotation, x, score: result.score };
      }
    }
    matrix = rotateCW(matrix);
  }
  if (!best) return { rot: 0, x: piece.x };
  return { rot: best.rot, x: best.x };
}
