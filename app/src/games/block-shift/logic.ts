/*
 * Pure Block Shift rules, solver and level generator, ported from
 * Gaming/block-shift.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 *
 * Board is 4x5. The orange target (a 2x2 block in Classic, two 1x2 bars in
 * Pro) has to reach the exit zone in the bottom-middle. Every other piece is
 * only an obstacle; pieces slide in straight lines and never rotate.
 */

export const ROWS = 5;
export const COLS = 4;
export const CELL_COUNT = ROWS * COLS;

export interface Cell {
  r: number;
  c: number;
}

/** Exit anchors: bottom-middle cell, plus the second row for the Pro mode. */
export const GOAL: Cell = { r: 3, c: 1 };
export const GOAL2: Cell = { r: 4, c: 1 };
export const GOAL_INDEX = GOAL.r * COLS + GOAL.c;
export const GOAL_INDEX2 = GOAL2.r * COLS + GOAL2.c;

export type BlockShiftMode = "classic" | "pro";
export type PieceKind = "R" | "O" | "V" | "H" | "S";

/** Piece-id to top-left anchor. Ids are stable per level ("R", "O1", "V2"...). */
export type Board = Record<string, Cell>;

export interface Move {
  id: string;
  dr: number;
  dc: number;
}

export interface PieceDef {
  id: string;
  kind: PieceKind;
  w: number;
  h: number;
  color: string;
  shape: string;
  name: string;
}

export interface GeneratedPuzzle {
  pieces: PieceDef[];
  start: Board;
  solution: Move[];
  /** Optimal move count when the BFS found the puzzle, null for scrambled fallbacks. */
  par: number | null;
}

interface KindDef {
  w: number;
  h: number;
  color: string;
  shape: string;
  name: string;
}

/** Piece kinds are fixed (no rotation). Palette matches the legacy promo art. */
export const KINDS: Record<PieceKind, KindDef> = {
  R: { w: 2, h: 2, color: "#ff6b2c", shape: "tri", name: "Orange 2x2 block" },
  O: { w: 2, h: 1, color: "#ff6b2c", shape: "tri", name: "Orange bar" },
  V: { w: 1, h: 2, color: "#7a5af5", shape: "vbar", name: "Purple bar" },
  H: { w: 2, h: 1, color: "#7a5af5", shape: "hbar", name: "Purple bar" },
  S: { w: 1, h: 1, color: "#ffd43b", shape: "dot", name: "Yellow square" },
};

export const PIECE_KINDS: readonly PieceKind[] = ["R", "O", "V", "H", "S"];

export const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

export function isPro(mode: BlockShiftMode): boolean {
  return mode === "pro";
}

export function targetIds(mode: BlockShiftMode): string[] {
  return isPro(mode) ? ["O1", "O2"] : ["R"];
}

export function defaultSelection(mode: BlockShiftMode): string {
  return isPro(mode) ? "O1" : "R";
}

export function pieceKind(id: string): PieceKind {
  const kind = id.charAt(0);
  if (kind === "R" || kind === "O" || kind === "V" || kind === "H" || kind === "S") return kind;
  throw new Error(`Unknown block-shift piece: ${id}`);
}

export function makePiece(id: string): PieceDef {
  const kind = pieceKind(id);
  return { id, kind, ...KINDS[kind] };
}

/* ------------------------------- board rules ------------------------------- */

export function cloneBoard(board: Board): Board {
  const out: Board = {};
  for (const [id, cell] of Object.entries(board)) out[id] = { r: cell.r, c: cell.c };
  return out;
}

export function isWin(board: Board | null, mode: BlockShiftMode): boolean {
  if (!board) return false;
  if (!isPro(mode)) {
    const target = board.R;
    return Boolean(target && target.r === GOAL.r && target.c === GOAL.c);
  }
  const a = board.O1;
  const b = board.O2;
  if (!a || !b) return false;
  return (
    (a.r === GOAL.r && a.c === GOAL.c && b.r === GOAL2.r && b.c === GOAL2.c) ||
    (b.r === GOAL.r && b.c === GOAL.c && a.r === GOAL2.r && a.c === GOAL2.c)
  );
}

/** Canonical 20-char key: anchor kind letter, covered cells "-", empty ".". */
export function isWinKey(key: string, mode: BlockShiftMode): boolean {
  return isPro(mode)
    ? key.charAt(GOAL_INDEX) === "O" && key.charAt(GOAL_INDEX2) === "O"
    : key.charAt(GOAL_INDEX) === "R";
}

export function redDistance(board: Board | null, mode: BlockShiftMode): number {
  if (!board) return 99;
  const distance = (from: Cell, to: Cell): number => Math.abs(from.r - to.r) + Math.abs(from.c - to.c);
  if (!isPro(mode)) {
    const target = board.R;
    return target ? distance(target, GOAL) : 99;
  }
  const a = board.O1;
  const b = board.O2;
  if (!a || !b) return 99;
  return Math.min(
    Math.max(distance(a, GOAL), distance(b, GOAL2)),
    Math.max(distance(a, GOAL2), distance(b, GOAL)),
  );
}

/** Row-major grid of piece ids, "." when empty. */
export function occupancy(board: Board, pieces: readonly PieceDef[]): string[][] {
  const grid: string[][] = Array.from({ length: ROWS }, () => new Array<string>(COLS).fill("."));
  for (const piece of pieces) {
    const at = board[piece.id];
    if (!at) continue;
    for (let r = 0; r < piece.h; r += 1) {
      const row = grid[at.r + r];
      if (!row) continue;
      for (let c = 0; c < piece.w; c += 1) {
        if (at.c + c < COLS) row[at.c + c] = piece.id;
      }
    }
  }
  return grid;
}

export function canStep(
  board: Board,
  pieces: readonly PieceDef[],
  id: string,
  dr: number,
  dc: number,
): boolean {
  const piece = pieces.find((entry) => entry.id === id);
  const at = board[id];
  if (!piece || !at) return false;
  const nr = at.r + dr;
  const nc = at.c + dc;
  if (nr < 0 || nc < 0 || nr + piece.h > ROWS || nc + piece.w > COLS) return false;
  const grid = occupancy(board, pieces);
  for (let r = 0; r < piece.h; r += 1) {
    for (let c = 0; c < piece.w; c += 1) {
      const value = grid[nr + r]?.[nc + c] ?? ".";
      if (value !== "." && value !== id) return false;
    }
  }
  return true;
}

export function stepPiece(board: Board, id: string, dr: number, dc: number): void {
  const at = board[id];
  if (!at) return;
  at.r += dr;
  at.c += dc;
}

export function allMoves(board: Board, pieces: readonly PieceDef[]): Move[] {
  const out: Move[] = [];
  for (const piece of pieces) {
    for (const [dr, dc] of DIRS) {
      if (canStep(board, pieces, piece.id, dr, dc)) out.push({ id: piece.id, dr, dc });
    }
  }
  return out;
}

export interface Anchor extends Cell {
  dr: number;
  dc: number;
}

/** Every position the piece can reach by sliding in a straight line. */
export function anchors(board: Board, pieces: readonly PieceDef[], id: string): Anchor[] {
  const out: Anchor[] = [];
  for (const [dr, dc] of DIRS) {
    const trial = cloneBoard(board);
    while (canStep(trial, pieces, id, dr, dc)) {
      stepPiece(trial, id, dr, dc);
      const at = trial[id];
      if (at) out.push({ r: at.r, c: at.c, dr, dc });
    }
  }
  return out;
}

/** Replays a move list; returns the final board or null when a move is illegal. */
export function replaySolution(
  start: Board,
  pieces: readonly PieceDef[],
  solution: readonly Move[],
): Board | null {
  const board = cloneBoard(start);
  for (const move of solution) {
    if (!canStep(board, pieces, move.id, move.dr, move.dc)) return null;
    stepPiece(board, move.id, move.dr, move.dc);
  }
  return board;
}

/* ------------------------------- seeded RNG -------------------------------- */

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Legacy mulberry32 (mkRng). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(random: () => number, size: number): number {
  return Math.floor(random() * size);
}

export function pickOne<T>(random: () => number, items: readonly T[]): T | undefined {
  return items[randomInt(random, items.length)];
}

export function shuffleInPlace<T>(random: () => number, items: T[]): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swap = randomInt(random, index + 1);
    const a = items[index];
    const b = items[swap];
    if (a === undefined || b === undefined) continue;
    items[index] = b;
    items[swap] = a;
  }
  return items;
}

/* --------------------------------- solver ---------------------------------- */

/** [kind, anchor index, dr, dc] - enough to replay a BFS path. */
export type KeyMove = readonly [kind: string, from: number, dr: number, dc: number];

export type SolveResult = { path: KeyMove[]; length: number } | { unsolvable: true } | null;

export interface SolveBudget {
  nodes: number;
  /** Optional wall-clock guard. Omitted by the level generator to stay deterministic. */
  ms?: number;
}

export function stateKey(board: Board, pieces: readonly PieceDef[]): string {
  const cells = new Array<string>(CELL_COUNT).fill(".");
  for (const piece of pieces) {
    const at = board[piece.id];
    if (!at) continue;
    const start = at.r * COLS + at.c;
    cells[start] = piece.kind;
    for (let rr = 0; rr < piece.h; rr += 1) {
      for (let cc = 0; cc < piece.w; cc += 1) {
        const index = start + rr * COLS + cc;
        if (index !== start) cells[index] = "-";
      }
    }
  }
  return cells.join("");
}

export function moveKey(key: string, index: number, kind: string, dr: number, dc: number): string | null {
  const shape = KINDS[kind as PieceKind];
  if (!shape) return null;
  const { w, h } = shape;
  const row = Math.floor(index / COLS);
  const col = index % COLS;
  const nr = row + dr;
  const nc = col + dc;
  if (nr < 0 || nc < 0 || nr + h > ROWS || nc + w > COLS) return null;
  if (dr === -1) {
    for (let t = 0; t < w; t += 1) if (key.charAt(index - COLS + t) !== ".") return null;
  } else if (dr === 1) {
    for (let t = 0; t < w; t += 1) if (key.charAt(index + h * COLS + t) !== ".") return null;
  } else if (dc === -1) {
    for (let t = 0; t < h; t += 1) if (key.charAt(index - 1 + t * COLS) !== ".") return null;
  } else {
    for (let t = 0; t < h; t += 1) if (key.charAt(index + w + t * COLS) !== ".") return null;
  }
  const target = index + dr * COLS + dc;
  const cells = key.split("");
  for (let rr = 0; rr < h; rr += 1) {
    for (let cc = 0; cc < w; cc += 1) cells[index + rr * COLS + cc] = ".";
  }
  cells[target] = kind;
  for (let rr = 0; rr < h; rr += 1) {
    for (let cc = 0; cc < w; cc += 1) {
      const at = target + rr * COLS + cc;
      if (at !== target) cells[at] = "-";
    }
  }
  return cells.join("");
}

/**
 * Breadth-first search over canonical keys. Returns the shortest path, an
 * "unsolvable" marker when the state space is exhausted, or null when the
 * node budget runs out.
 */
export function solveKey(
  key0: string,
  budget: SolveBudget,
  mode: BlockShiftMode,
  now: () => number = () => performance.now(),
): SolveResult {
  if (isWinKey(key0, mode)) return { path: [], length: 0 };
  const keys: string[] = [key0];
  const previous: number[] = [-1];
  const moveOf: (KeyMove | null)[] = [null];
  const seen = new Map<string, number>([[key0, 0]]);
  let head = 0;
  const started = budget.ms === undefined ? 0 : now();
  while (head < keys.length) {
    if (keys.length > budget.nodes) return null;
    if (budget.ms !== undefined && (head & 1023) === 0 && now() - started > budget.ms) return null;
    const current = keys[head];
    if (current === undefined) {
      head += 1;
      continue;
    }
    for (let index = 0; index < CELL_COUNT; index += 1) {
      const kind = current.charAt(index);
      if (kind === "." || kind === "-") continue;
      for (const [dr, dc] of DIRS) {
        const next = moveKey(current, index, kind, dr, dc);
        if (!next || seen.has(next)) continue;
        const nextIndex = keys.length;
        seen.set(next, nextIndex);
        keys.push(next);
        previous.push(head);
        moveOf.push([kind, index, dr, dc]);
        if (isWinKey(next, mode)) {
          const path: KeyMove[] = [];
          let cursor = nextIndex;
          while ((previous[cursor] ?? -1) !== -1) {
            const entry = moveOf[cursor];
            if (entry) path.push(entry);
            cursor = previous[cursor] ?? -1;
          }
          path.reverse();
          return { path, length: path.length };
        }
      }
    }
    head += 1;
  }
  return { unsolvable: true };
}

/** Turns key-space moves into concrete piece moves from a known start board. */
export function concretize(
  path: readonly KeyMove[],
  start: Board,
  pieces: readonly PieceDef[],
): Move[] {
  const current = cloneBoard(start);
  const moves: Move[] = [];
  for (const [kind, from, dr, dc] of path) {
    const piece = pieces.find((entry) => {
      const at = current[entry.id];
      return entry.kind === kind && at !== undefined && at.r * COLS + at.c === from;
    });
    if (!piece) throw new Error("block-shift: BFS move does not match any piece");
    stepPiece(current, piece.id, dr, dc);
    moves.push({ id: piece.id, dr, dc });
  }
  return moves;
}

/** Shortest solution from any board, or null when unsolvable / over budget. */
export function solveBoard(
  start: Board,
  pieces: readonly PieceDef[],
  mode: BlockShiftMode,
  budget: SolveBudget = { nodes: 200_000 },
): Move[] | null {
  const result = solveKey(stateKey(start, pieces), budget, mode);
  if (!result || "unsolvable" in result) return null;
  return concretize(result.path, start, pieces);
}

/* ------------------------- tier profiles and modes ------------------------- */

/** [purple vertical bars, purple horizontal bars, yellow squares] pool entry. */
export type Composition = readonly [number, number, number];

export interface TierConfig {
  comps: readonly Composition[];
  /** Accepted PAR (optimal solution length) range. */
  band: readonly [number, number];
  /** Extra moves allowed on top of PAR. */
  slack: number;
  bfs: SolveBudget;
}

export const CLASSIC_TIERS: readonly TierConfig[] = [
  { comps: [[0, 1, 10], [1, 0, 10], [0, 2, 8], [1, 1, 8]], band: [2, 8], slack: 8, bfs: { nodes: 60000 } },
  { comps: [[1, 1, 8], [2, 0, 8], [1, 2, 6], [2, 1, 6]], band: [4, 11], slack: 10, bfs: { nodes: 60000 } },
  { comps: [[2, 1, 6], [1, 2, 6], [2, 2, 4], [3, 1, 4]], band: [6, 14], slack: 12, bfs: { nodes: 60000 } },
  { comps: [[3, 1, 4], [2, 2, 4], [3, 0, 6], [2, 1, 6]], band: [8, 18], slack: 14, bfs: { nodes: 120000 } },
  { comps: [[3, 1, 4], [4, 1, 2], [3, 2, 2], [2, 2, 4]], band: [10, 22], slack: 16, bfs: { nodes: 120000 } },
  { comps: [[4, 1, 4], [3, 2, 4], [4, 0, 4], [2, 3, 4]], band: [14, 30], slack: 18, bfs: { nodes: 120000 } },
  { comps: [[4, 1, 4], [5, 0, 4], [3, 2, 4], [4, 2, 2]], band: [20, 45], slack: 22, bfs: { nodes: 140000 } },
  { comps: [[4, 1, 4], [5, 1, 2], [5, 0, 4], [4, 2, 2], [6, 0, 2]], band: [30, 80], slack: 26, bfs: { nodes: 160000 } },
];

/* Pro: no yellow squares, target is two orange 1x2 bars filling the exit. */
export const PRO_TIERS: readonly TierConfig[] = [
  { comps: [[0, 1, 0], [1, 0, 0], [0, 2, 0], [1, 1, 0]], band: [4, 14], slack: 14, bfs: { nodes: 120000 } },
  { comps: [[1, 1, 0], [2, 0, 0], [0, 2, 0], [1, 2, 0]], band: [8, 22], slack: 16, bfs: { nodes: 120000 } },
  { comps: [[2, 1, 0], [1, 2, 0], [3, 0, 0], [0, 3, 0]], band: [14, 32], slack: 18, bfs: { nodes: 140000 } },
  { comps: [[3, 1, 0], [2, 2, 0], [4, 0, 0], [1, 3, 0]], band: [20, 45], slack: 20, bfs: { nodes: 140000 } },
  { comps: [[4, 1, 0], [3, 2, 0], [5, 0, 0], [2, 3, 0]], band: [28, 60], slack: 22, bfs: { nodes: 160000 } },
  { comps: [[5, 1, 0], [4, 2, 0], [6, 0, 0], [3, 3, 0]], band: [35, 80], slack: 24, bfs: { nodes: 160000 } },
];

export interface ModeConfig {
  label: string;
  tiers: readonly TierConfig[];
  /** Puzzle count per tier (legacy library size). */
  counts: readonly number[];
  total: number;
}

export const MODES: Record<BlockShiftMode, ModeConfig> = {
  classic: { label: "Classic", tiers: CLASSIC_TIERS, counts: Array.from({ length: 8 }, () => 70), total: 560 },
  pro: { label: "Pro", tiers: PRO_TIERS, counts: [74, 74, 73, 73, 73, 73], total: 440 },
};

export const CAMPAIGN_LEVEL_COUNT = 100;

/* -------------------------------- generator -------------------------------- */

export interface Layout {
  board: Board;
  pieces: PieceDef[];
}

/**
 * Random 4x5 tiling (randomised backtracking) with the tier's piece
 * multiset. `fixedTarget` pins the orange target on the exit (solved layout).
 */
export function randomLayout(
  comp: Composition,
  fixedTarget: boolean,
  random: () => number,
  mode: BlockShiftMode,
): Layout | null {
  const [countV, countH, countS] = comp;
  const pro = isPro(mode);
  const empties = CELL_COUNT - 4 - 2 * countV - 2 * countH - countS;
  const grid = new Array<number>(CELL_COUNT).fill(0);
  const counts: Record<PieceKind, number> = {
    R: pro || fixedTarget ? 0 : 1,
    O: pro && !fixedTarget ? 2 : 0,
    V: countV,
    H: countH,
    S: countS,
  };
  const placed: Array<{ kind: PieceKind; index: number }> = [];
  let emptyLeft = empties;
  const codes: Record<PieceKind, number> = { R: 1, O: 5, V: 2, H: 3, S: 4 };

  const fits = (kind: PieceKind, index: number): boolean => {
    const { w, h } = KINDS[kind];
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    if (row + h > ROWS || col + w > COLS) return false;
    for (let rr = 0; rr < h; rr += 1) {
      for (let cc = 0; cc < w; cc += 1) {
        if (grid[index + rr * COLS + cc] !== 0) return false;
      }
    }
    return true;
  };
  const put = (kind: PieceKind, index: number): void => {
    const { w, h } = KINDS[kind];
    for (let rr = 0; rr < h; rr += 1) {
      for (let cc = 0; cc < w; cc += 1) grid[index + rr * COLS + cc] = codes[kind];
    }
    placed.push({ kind, index });
  };
  const lift = (): void => {
    const last = placed.pop();
    if (!last) return;
    const { w, h } = KINDS[last.kind];
    for (let rr = 0; rr < h; rr += 1) {
      for (let cc = 0; cc < w; cc += 1) grid[last.index + rr * COLS + cc] = 0;
    }
  };

  if (fixedTarget) {
    if (pro) {
      put("O", GOAL_INDEX);
      put("O", GOAL_INDEX2);
    } else {
      put("R", GOAL_INDEX);
    }
  }

  const dfs = (from: number): boolean => {
    let index = from;
    while (index < CELL_COUNT && (grid[index] ?? 0) !== 0) index += 1;
    if (index === CELL_COUNT) {
      return emptyLeft === 0 && PIECE_KINDS.every((kind) => counts[kind] === 0);
    }
    const options: Array<"E" | PieceKind> = [];
    if (emptyLeft > 0) options.push("E");
    for (const kind of PIECE_KINDS) {
      if (counts[kind] > 0 && fits(kind, index)) options.push(kind);
    }
    shuffleInPlace(random, options);
    for (const option of options) {
      if (option === "E") {
        grid[index] = -1;
        emptyLeft -= 1;
        if (dfs(index + 1)) return true;
        emptyLeft += 1;
        grid[index] = 0;
      } else {
        put(option, index);
        counts[option] -= 1;
        if (dfs(index + 1)) return true;
        counts[option] += 1;
        lift();
      }
    }
    return false;
  };
  if (!dfs(0)) return null;

  const board: Board = {};
  const pieces: PieceDef[] = [];
  const seen: Record<string, number> = { O: 0, V: 0, H: 0, S: 0 };
  for (const { kind, index } of placed) {
    let id = kind as string;
    if (kind !== "R") {
      seen[kind] = (seen[kind] ?? 0) + 1;
      id = `${kind}${seen[kind]}`;
    }
    board[id] = { r: Math.floor(index / COLS), c: index % COLS };
    pieces.push(makePiece(id));
  }
  pieces.sort((a, b) => {
    const targetA = a.kind === "R" || a.kind === "O";
    const targetB = b.kind === "R" || b.kind === "O";
    if (targetA === targetB) return a.id.localeCompare(b.id);
    return targetA ? -1 : 1;
  });
  return { board, pieces };
}

export interface ScrambleResult {
  board: Board;
  path: Move[];
  last: Move | null;
}

/** Guaranteed-solvable scramble: random legal moves from a solved layout. */
export function scramble(
  from: Board,
  pieces: readonly PieceDef[],
  steps: number,
  random: () => number,
): ScrambleResult {
  const board = cloneBoard(from);
  const path: Move[] = [];
  let last: Move | null = null;
  for (let index = 0; index < steps; index += 1) {
    const pool = allMoves(board, pieces).filter(
      (move) => !(last && move.id === last.id && move.dr === -last.dr && move.dc === -last.dc),
    );
    if (pool.length === 0) break;
    const move = pickOne(random, pool);
    if (!move) break;
    stepPiece(board, move.id, move.dr, move.dc);
    path.push(move);
    last = move;
  }
  return { board, path, last };
}

/**
 * Deterministic puzzle for a (mode, tier, index) slot. Same seed => same
 * puzzle on every machine. The BFS search only ever gets a node budget (no
 * wall-clock guard) so a slow machine cannot change the result.
 */
export function generatePuzzle(mode: BlockShiftMode, tier: number, idx: number): GeneratedPuzzle {
  const modeConfig = MODES[mode];
  const safeTier = Math.max(0, Math.min(tier, modeConfig.tiers.length - 1));
  const config = modeConfig.tiers[safeTier];
  if (!config) throw new Error(`block-shift: unknown tier ${tier} for ${mode}`);
  const random = mulberry32(hashString(`${mode}|${safeTier}|${idx}|bs-v1`));
  let best: { score: number; layout: Layout; length: number; path: KeyMove[] } | null = null;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const comp = pickOne(random, config.comps);
    if (!comp) continue;
    const layout = randomLayout(comp, false, random, mode);
    if (!layout) continue;
    if (isWin(layout.board, mode)) continue;
    const result = solveKey(stateKey(layout.board, layout.pieces), { nodes: config.bfs.nodes }, mode);
    if (!result || "unsolvable" in result) continue;
    if (result.length >= config.band[0] && result.length <= config.band[1]) {
      return {
        pieces: layout.pieces,
        start: layout.board,
        solution: concretize(result.path, layout.board, layout.pieces),
        par: result.length,
      };
    }
    const score = result.length < config.band[0] ? config.band[0] - result.length : result.length - config.band[1];
    if (!best || score < best.score) best = { score, layout, length: result.length, path: result.path };
  }

  if (best && best.length >= Math.max(2, config.band[0] - 6)) {
    return {
      pieces: best.layout.pieces,
      start: best.layout.board,
      solution: concretize(best.path, best.layout.board, best.layout.pieces),
      par: best.length,
    };
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const comp = pickOne(random, config.comps) ?? (isPro(mode) ? [2, 1, 0] : [2, 1, 2]);
    const layout =
      randomLayout(comp, true, random, mode) ??
      randomLayout(isPro(mode) ? [2, 1, 0] : [2, 1, 2], true, random, mode);
    if (!layout) continue;
    const scrambled = scramble(layout.board, layout.pieces, 20 + config.band[0], random);
    const board = scrambled.board;
    const path = scrambled.path;
    let last = scrambled.last;
    let guard = 0;
    while (redDistance(board, mode) < 1 && guard < 240) {
      guard += 1;
      const pool = allMoves(board, layout.pieces).filter(
        (move) => !(last && move.id === last.id && move.dr === -last.dr && move.dc === -last.dc),
      );
      if (pool.length === 0) break;
      const targets = targetIds(mode);
      const targetMoves = pool.filter((move) => targets.includes(move.id));
      const move = targetMoves.length > 0 && random() < 0.7 ? pickOne(random, targetMoves) : pickOne(random, pool);
      if (!move) break;
      stepPiece(board, move.id, move.dr, move.dc);
      path.push(move);
      last = move;
    }
    // A start where the target already sits on the exit is not a puzzle.
    if (redDistance(board, mode) < 1) continue;
    const solution = path
      .slice()
      .reverse()
      .map((move) => ({ id: move.id, dr: -move.dr, dc: -move.dc }));
    if (solution.length > config.band[0] * 2 + 20) continue;
    return { pieces: layout.pieces, start: cloneBoard(board), solution, par: null };
  }
  throw new Error("block-shift: could not build a fallback puzzle");
}

/** Legacy endless mapping for level 101+: alternates modes and escalates tiers. */
export function endlessSpec(level: number): { mode: BlockShiftMode; tier: number; idx: number } {
  const k = Math.max(1, Math.floor(level) - CAMPAIGN_LEVEL_COUNT);
  const mode: BlockShiftMode = k % 2 === 1 ? "classic" : "pro";
  const tiers = MODES[mode].tiers.length;
  const tier = Math.min(tiers - 1, Math.floor((k - 1) / 8));
  const count = MODES[mode].counts[tier] ?? 70;
  const idx = (k * 17 + 7) % count;
  return { mode, tier, idx };
}

/** Move limit: PAR + tier slack, or the tier band floor when PAR is unknown. */
export function moveLimitFor(mode: BlockShiftMode, tier: number, par: number | null): number {
  const tiers = MODES[mode].tiers;
  const config = tiers[Math.max(0, Math.min(tier, tiers.length - 1))];
  if (par !== null && config) return par + config.slack;
  return (config?.band[0] ?? 10) * 2 + 20;
}
