/*
 * Pure Block Paint rules, solver and endless generator, ported from
 * Gaming/block-paint.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 *
 * The puck slides until it hits a wall or the arena edge and paints every
 * cell it crosses. A level is cleared once every open cell is painted.
 */

export type Direction = "up" | "down" | "left" | "right";

export const DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"];

const DELTAS: Record<Direction, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export interface Cell {
  x: number;
  y: number;
}

/** Serializable board shared by level data, session and solver. */
export interface BlockPaintBoard {
  width: number;
  height: number;
  /** Row-major wall cells. */
  walls: readonly number[];
  /** Puck start cell (row-major). */
  start: number;
  /** Number of open cells (the paint target). */
  free: number;
}

/** Live position/paint state used by hints and the route solver. */
export interface PaintState {
  board: BlockPaintBoard;
  puck: Cell;
  /** Row-major 1 = painted, 0 = still open. */
  painted: readonly number[];
}

export interface SlideResult {
  stop: Cell;
  path: Cell[];
  moved: boolean;
}

export interface SolveBudget {
  left: number;
}

export interface SolveResult {
  ok: boolean;
  abort?: boolean;
}

/** One slide of a solution route: arrow at (x, y) pointing `dir`. */
export interface RouteStep {
  dir: Direction;
  x: number;
  y: number;
}

export interface MoveSuggestion {
  dir: Direction;
  gain: number;
}

export function cellIndex(cell: Cell, width: number): number {
  return cell.y * width + cell.x;
}

export function cellFromIndex(index: number, width: number): Cell {
  return { x: index % width, y: Math.floor(index / width) };
}

export function inBounds(x: number, y: number, width: number, height: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height;
}

/** 2D wall matrix (1 = wall) used by the legacy slide/BFS code. */
export function boardCells(board: Pick<BlockPaintBoard, "width" | "height" | "walls">): number[][] {
  const cells: number[][] = [];
  for (let y = 0; y < board.height; y += 1) cells.push(new Array<number>(board.width).fill(0));
  for (const wall of board.walls) {
    if (!Number.isInteger(wall) || wall < 0 || wall >= board.width * board.height) continue;
    const row = cells[Math.floor(wall / board.width)];
    if (row) row[wall % board.width] = 1;
  }
  return cells;
}

/** Builds serializable board data from a wall matrix and an optional start. */
export function boardFromCells(
  width: number,
  height: number,
  cells: readonly (readonly number[])[],
  start?: Cell | null,
): BlockPaintBoard {
  const walls: number[] = [];
  let free = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (cells[y]?.[x]) walls.push(y * width + x);
      else free += 1;
    }
  }
  let resolved: Cell | null = null;
  if (start && inBounds(start.x, start.y, width, height) && !cells[start.y]?.[start.x]) {
    resolved = { x: start.x, y: start.y };
  }
  if (!resolved) {
    for (let y = 0; y < height && !resolved; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!cells[y]?.[x]) {
          resolved = { x, y };
          break;
        }
      }
    }
  }
  return {
    width,
    height,
    walls,
    start: resolved ? cellIndex(resolved, width) : 0,
    free,
  };
}

export interface BoardSpec {
  width: number;
  height: number;
  start?: Cell | null;
  walls: readonly Cell[];
}

/** Legacy buildLevelFromSpec: drops out-of-bounds/duplicate walls, fixes the start. */
export function boardFromSpec(spec: BoardSpec): BlockPaintBoard {
  const cells: number[][] = [];
  for (let y = 0; y < spec.height; y += 1) cells.push(new Array<number>(spec.width).fill(0));
  for (const wall of spec.walls) {
    if (!inBounds(wall.x, wall.y, spec.width, spec.height)) continue;
    const row = cells[wall.y];
    if (!row || row[wall.x]) continue;
    row[wall.x] = 1;
  }
  return boardFromCells(spec.width, spec.height, cells, spec.start ?? null);
}

/** A slide stops at a wall or the arena edge; `path` includes the start cell. */
export function slide(
  cells: readonly (readonly number[])[],
  pos: Cell,
  dir: Direction,
  block?: Cell | null,
): SlideResult {
  const height = cells.length;
  const width = cells[0]?.length ?? 0;
  const delta = DELTAS[dir];
  let x = pos.x;
  let y = pos.y;
  const path: Cell[] = [{ x, y }];
  if (!delta) return { stop: { x, y }, path, moved: false };
  for (;;) {
    const nx = x + delta[0];
    const ny = y + delta[1];
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) break;
    if (cells[ny]?.[nx]) break;
    if (block && block.x === nx && block.y === ny) break;
    x = nx;
    y = ny;
    path.push({ x, y });
  }
  return { stop: { x, y }, path, moved: path.length > 1 };
}

export function paintedCount(painted: readonly number[]): number {
  let count = 0;
  for (const value of painted) if (value === 1) count += 1;
  return count;
}

/**
 * BFS over (position, paint bitmask) proving a level is solvable. The legacy
 * safety budget is shared between attempts so the generator always terminates.
 */
export function solveBoard(board: BlockPaintBoard, budget?: SolveBudget): SolveResult {
  const { width: w, height: h } = board;
  const cells = boardCells(board);
  const bit = new Int32Array(w * h).fill(-1);
  let n = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) if (!cells[y]?.[x]) bit[y * w + x] = n++;
  }
  const start = cellFromIndex(board.start, w);
  if (!n || cells[start.y]?.[start.x]) return { ok: false };
  if (n === 1) return { ok: true };
  const full = (1 << n) - 1;
  const span = full + 1;
  const startMask = 1 << (bit[start.y * w + start.x] ?? 0);
  if (startMask === full) return { ok: true };

  let cap = budget ? Math.min(budget.left, 200000) : 200000;
  const seen = new Set<number>([(start.y * w + start.x) * span + startMask]);
  const queue: Array<{ p: number; m: number }> = [{ p: start.y * w + start.x, m: startMask }];
  let head = 0;
  while (head < queue.length) {
    if (cap <= 0) {
      if (budget) budget.left = 0;
      return { ok: false, abort: true };
    }
    cap -= 1;
    if (budget) budget.left -= 1;
    const current = queue[head++];
    if (!current) continue;
    const px = current.p % w;
    const py = Math.floor(current.p / w);
    for (const dir of DIRECTIONS) {
      const result = slide(cells, { x: px, y: py }, dir);
      if (!result.moved) continue;
      let mask = current.m;
      for (const cell of result.path) mask |= 1 << (bit[cell.y * w + cell.x] ?? 0);
      if (mask === full) return { ok: true };
      const key = (result.stop.y * w + result.stop.x) * span + mask;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ p: result.stop.y * w + result.stop.x, m: mask });
    }
  }
  return { ok: false };
}

/** True when every open cell is reachable from the start (legacy `connected`). */
export function connected(
  cells: readonly (readonly number[])[],
  width: number,
  height: number,
  start: Cell,
  free: number,
): boolean {
  const seen = new Uint8Array(width * height);
  const seed = start.y * width + start.x;
  if (start.x < 0 || start.y < 0 || start.x >= width || start.y >= height) return false;
  seen[seed] = 1;
  const stack = [seed];
  let count = 0;
  while (stack.length) {
    const position = stack.pop();
    if (position === undefined) continue;
    count += 1;
    const x = position % width;
    const y = Math.floor(position / width);
    for (const dir of DIRECTIONS) {
      const delta = DELTAS[dir];
      const nx = x + delta[0];
      const ny = y + delta[1];
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (cells[ny]?.[nx] || seen[ny * width + nx]) continue;
      seen[ny * width + nx] = 1;
      stack.push(ny * width + nx);
    }
  }
  return count === free;
}

/** Construction-guaranteed solvable fallback: a boustrophedon corridor. */
export function corridorLevel(width: number, height: number): BlockPaintBoard {
  const cells: number[][] = [];
  for (let y = 0; y < height; y += 1) cells.push(new Array<number>(width).fill(1));
  for (let y = 0; y < height; y += 2) {
    const row = cells[y];
    if (!row) continue;
    for (let x = 0; x < width; x += 1) row[x] = 0;
  }
  for (let y = 1; y < height; y += 2) {
    const row = cells[y];
    if (!row) continue;
    row[((y - 1) / 2) % 2 === 0 ? width - 1 : 0] = 0;
  }
  return boardFromCells(width, height, cells, { x: 0, y: 0 });
}

/** Seeded mulberry32 RNG, identical to the legacy generator. */
export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random walls + random start, retried until BFS proves the level solvable.
 * Falls back to the corridor, which is solvable by construction.
 */
export function generateLevel(
  width: number,
  height: number,
  wallCount: number,
  rng: () => number = mulberry32(1),
): BlockPaintBoard {
  const size = width * height;
  let count = Math.max(0, Math.min(Math.floor(wallCount) || 0, size - 8));
  if (size - count > 20) count = size - 20; // keep the bitmask state space small
  const budget: SolveBudget = { left: 700000 };
  for (let attempt = 0; attempt < 400; attempt += 1) {
    if (budget.left <= 0) break;
    const cells: number[][] = [];
    for (let y = 0; y < height; y += 1) cells.push(new Array<number>(width).fill(0));
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 300) {
      guard += 1;
      const flat = Math.floor(rng() * size);
      const fy = Math.floor(flat / width);
      const fx = flat % width;
      const row = cells[fy];
      if (!row || row[fx]) continue;
      row[fx] = 1;
      placed += 1;
    }
    const open: Cell[] = [];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) if (!cells[y]?.[x]) open.push({ x, y });
    }
    if (open.length < 2 || open.length > 20) continue;
    const start = open[Math.floor(rng() * open.length)] ?? open[0];
    if (!start) continue;
    const board = boardFromCells(width, height, cells, start);
    if (!connected(cells, width, height, start, board.free)) continue;
    if (solveBoard(board, budget).ok) return board;
  }
  return corridorLevel(width, height);
}

/** Legacy endless difficulty curve (level 101 = first endless level). */
export function endlessConfig(level: number): { w: number; h: number; walls: number } {
  const tier = Math.max(0, level - 100 - 1);
  return {
    w: tier % 4 < 2 ? 5 : 6,
    h: tier % 3 === 0 ? 5 : 6,
    walls: Math.min(8, 4 + Math.floor(tier / 8)),
  };
}

/** Deterministic endless level, ported 1:1 from the legacy generator. */
export function generateEndlessLevel(level: number): BlockPaintBoard {
  const rng = mulberry32(0xb10c * level + 0x5a17);
  const config = endlessConfig(level);
  return generateLevel(config.w, config.h, config.walls, rng);
}

/**
 * True when some reachable slide would paint an unpainted cell. Explores all
 * reachable puck positions (multi-slide), not only the current one.
 */
export function canPaint(state: PaintState): boolean {
  const { board, puck, painted } = state;
  const cells = boardCells(board);
  const width = board.width;
  const seen = new Set<number>([puck.y * width + puck.x]);
  const stack: Cell[] = [puck];
  while (stack.length) {
    const position = stack.pop();
    if (!position) continue;
    for (const dir of DIRECTIONS) {
      const result = slide(cells, position, dir);
      for (const cell of result.path) if (painted[cell.y * width + cell.x] === 0) return true;
      if (result.moved) {
        const key = result.stop.y * width + result.stop.x;
        if (!seen.has(key)) {
          seen.add(key);
          stack.push(result.stop);
        }
      }
    }
  }
  return false;
}

/**
 * Best greedy painting slide; when none paints anything, the shortest path
 * towards a painting slide (used by hint and the "best move" cheat).
 * Deterministic: ties keep the first direction in reading order.
 */
export function bestMove(state: PaintState): MoveSuggestion | null {
  const { board, puck, painted } = state;
  const cells = boardCells(board);
  const width = board.width;
  let best: Direction | null = null;
  let bestGain = 0;
  for (const dir of DIRECTIONS) {
    const result = slide(cells, puck, dir);
    if (!result.moved) continue;
    let gain = 0;
    for (const cell of result.path) if (painted[cell.y * width + cell.x] === 0) gain += 1;
    if (gain > bestGain) {
      bestGain = gain;
      best = dir;
    }
  }
  if (best) return { dir: best, gain: bestGain };

  const startKey = puck.y * width + puck.x;
  const prev = new Map<number, { key: number; dir: Direction }>();
  prev.set(startKey, { key: startKey, dir: "up" });
  const queue: Cell[] = [puck];
  let head = 0;
  while (head < queue.length) {
    const position = queue[head++];
    if (!position) continue;
    for (const dir of DIRECTIONS) {
      const result = slide(cells, position, dir);
      if (!result.moved) continue;
      let gain = 0;
      for (const cell of result.path) if (painted[cell.y * width + cell.x] === 0) gain += 1;
      if (gain > 0) {
        let key = position.y * width + position.x;
        let first = dir;
        for (;;) {
          const entry = prev.get(key);
          if (!entry || entry.key === key) break;
          first = entry.dir;
          key = entry.key;
        }
        return { dir: first, gain: 0 };
      }
      const key = result.stop.y * width + result.stop.x;
      if (!prev.has(key)) {
        prev.set(key, { key: position.y * width + position.x, dir });
        queue.push(result.stop);
      }
    }
  }
  return null;
}

/**
 * Full route from the current position/paint mask to a cleared board.
 * BFS over (position, paint bitmask) - same as the level verifier, but keeps
 * the parent chain so each slide start and direction can be drawn.
 */
export function solveRoute(state: PaintState): RouteStep[] | null {
  const { board, puck, painted } = state;
  const { width: w, height: h } = board;
  const cells = boardCells(board);
  const bit = new Int32Array(w * h).fill(-1);
  let n = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) if (!cells[y]?.[x]) bit[y * w + x] = n++;
  }
  const full = (1 << n) - 1;
  const span = full + 1;
  let mask = 0;
  for (let k = 0; k < painted.length; k += 1) {
    const slot = bit[k] ?? -1;
    if (painted[k] === 1 && slot >= 0) mask |= 1 << slot;
  }
  if (mask === full) return [];
  if (cells[puck.y]?.[puck.x]) return null;

  interface Node {
    key: number;
    dir: Direction;
    x: number;
    y: number;
  }
  const startKey = puck.y * w + puck.x;
  const nodes = new Map<number, Node | null>();
  nodes.set(startKey * span + mask, null);
  const queue: Array<{ p: number; m: number }> = [{ p: startKey, m: mask }];
  let head = 0;
  let cap = 200000;
  while (head < queue.length && cap > 0) {
    cap -= 1;
    const current = queue[head++];
    if (!current) continue;
    const x = current.p % w;
    const y = Math.floor(current.p / w);
    for (const dir of DIRECTIONS) {
      const result = slide(cells, { x, y }, dir);
      if (!result.moved) continue;
      let nextMask = current.m;
      for (const cell of result.path) nextMask |= 1 << (bit[cell.y * w + cell.x] ?? 0);
      const nextPosition = result.stop.y * w + result.stop.x;
      const nextKey = nextPosition * span + nextMask;
      if (nextMask === full) {
        const steps: RouteStep[] = [{ dir, x, y }];
        let key = current.p * span + current.m;
        for (;;) {
          const entry = nodes.get(key);
          if (!entry) break;
          steps.push({ dir: entry.dir, x: entry.x, y: entry.y });
          key = entry.key;
        }
        return steps.reverse();
      }
      if (nodes.has(nextKey)) continue;
      nodes.set(nextKey, { key: current.p * span + current.m, dir, x, y });
      queue.push({ p: nextPosition, m: nextMask });
    }
  }
  return null;
}

/** Applies one slide to a paint state (used by the session and by tests). */
export function applySlide(
  state: PaintState,
  dir: Direction,
): { state: PaintState; path: number[] } | null {
  const cells = boardCells(state.board);
  const result = slide(cells, state.puck, dir);
  if (!result.moved) return null;
  const painted = [...state.painted];
  const path: number[] = [];
  for (const cell of result.path) {
    const index = cell.y * state.board.width + cell.x;
    path.push(index);
    painted[index] = 1;
  }
  return {
    state: { board: state.board, puck: result.stop, painted },
    path,
  };
}
