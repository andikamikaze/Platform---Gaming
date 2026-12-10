/*
 * Pure maze-escape rules, ported from Gaming/maze-escape.js. No Phaser, no DOM:
 * shared by the scene, the campaign validator and unit tests.
 *
 * A maze is a grid of walls and floor. The player starts at P, must grab the
 * golden key K (and any gems *) and then reach the exit door E while ghosts
 * roam the corridors.
 */

export const PREDEFINED_COUNT = 100;
/** Milliseconds between two player steps (legacy STEP_MS). */
export const STEP_MS = 105;
/** Legacy fog-of-war sight radius, squared (dx*dx + dy*dy <= 6.25). */
export const SIGHT_RADIUS_SQ = 6.25;

export type Direction = "up" | "down" | "left" | "right";

/** Legacy `for (const d in DIRS)` order: up, down, left, right. */
export const DIRECTION_ORDER: readonly Direction[] = ["up", "down", "left", "right"];

export const DIRS: Record<Direction, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export const OPPOSITE: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

export interface Point {
  x: number;
  y: number;
}

/** Plain serialisable level payload (rows of `# . P K E * 1-9`). */
export interface MazeLevelDef {
  name: string;
  /** Countdown seconds for the level. */
  time: number;
  /** Milliseconds per ghost step. */
  ghostMs: number;
  map: readonly string[];
}

export interface ParsedMaze {
  name: string;
  time: number;
  ghostMs: number;
  cols: number;
  rows: number;
  /** 1 = wall, 0 = floor, row-major. */
  grid: number[][];
  start: Point;
  key: Point;
  exit: Point;
  gems: Point[];
  ghosts: Point[];
}

export interface BfsResult {
  dist: number[][];
  prev: (Point | null)[][];
}

const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function stepPoint(point: Point, direction: Direction): Point {
  const [dx, dy] = DIRS[direction];
  return { x: point.x + dx, y: point.y + dy };
}

export function directionBetween(from: Point, to: Point): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === -1) return "up";
  if (dx === 0 && dy === 1) return "down";
  if (dx === -1 && dy === 0) return "left";
  if (dx === 1 && dy === 0) return "right";
  return null;
}

export function isFloor(grid: readonly (readonly number[])[], x: number, y: number): boolean {
  return grid[y]?.[x] === 0;
}

/**
 * Parses and validates one fixed level, exactly like the legacy parseLevel:
 * throws when the map is ragged, misses entities or has unreachable floor.
 */
export function parseMaze(def: MazeLevelDef): ParsedMaze {
  const rows = def.map.length;
  const cols = def.map[0]?.length ?? 0;
  if (rows === 0 || cols === 0) throw new Error(`${def.name}: empty map`);

  const grid: number[][] = [];
  let start: Point | null = null;
  let key: Point | null = null;
  let exit: Point | null = null;
  const gems: Point[] = [];
  const ghostSlots: (Point | null)[] = [];

  for (let y = 0; y < rows; y += 1) {
    const line = def.map[y] ?? "";
    if (line.length !== cols) throw new Error(`${def.name}: ragged map`);
    const row: number[] = [];
    for (let x = 0; x < cols; x += 1) {
      const char = line[x] ?? "#";
      row.push(char === "#" ? 1 : 0);
      if (char === "P") start = { x, y };
      else if (char === "K") key = { x, y };
      else if (char === "E") exit = { x, y };
      else if (char === "*") gems.push({ x, y });
      else if (char >= "1" && char <= "9") ghostSlots[Number(char) - 1] = { x, y };
    }
    grid.push(row);
  }

  if (!start || !key || !exit || gems.length === 0) {
    throw new Error(`${def.name}: missing entities`);
  }
  const ghosts: Point[] = [];
  for (let index = 0; index < ghostSlots.length; index += 1) {
    const ghost = ghostSlots[index];
    if (!ghost) throw new Error(`${def.name}: missing ghost ${index + 1}`);
    ghosts.push(ghost);
  }

  const parsedStart = start;
  const { dist } = bfs(grid, parsedStart.x, parsedStart.y);
  const reachable = (point: Point): boolean => (dist[point.y]?.[point.x] ?? -1) >= 0;
  if (!reachable(key)) throw new Error(`${def.name}: key unreachable`);
  if (!reachable(exit)) throw new Error(`${def.name}: exit unreachable`);
  if (!gems.every(reachable)) throw new Error(`${def.name}: gem unreachable`);
  if (!ghosts.every(reachable)) throw new Error(`${def.name}: ghost unreachable`);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (grid[y]?.[x] === 0 && (dist[y]?.[x] ?? -1) < 0) {
        throw new Error(`${def.name}: disconnected floor`);
      }
    }
  }

  return {
    name: def.name,
    time: def.time,
    ghostMs: def.ghostMs,
    cols,
    rows,
    grid,
    start: parsedStart,
    key,
    exit,
    gems,
    ghosts,
  };
}

/** Legacy BFS over floor cells (0 = floor). */
export function bfs(grid: readonly (readonly number[])[], sx: number, sy: number): BfsResult {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const dist = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
  const prev = Array.from({ length: rows }, () => new Array<Point | null>(cols).fill(null));

  if (sx < 0 || sy < 0 || sx >= cols || sy >= rows || grid[sy]?.[sx] !== 0) {
    return { dist, prev };
  }

  const startRow = dist[sy];
  if (!startRow) return { dist, prev };
  startRow[sx] = 0;
  const queue: Point[] = [{ x: sx, y: sy }];

  for (let index = 0; index < queue.length; index += 1) {
    const cell = queue[index];
    if (!cell) continue;
    const current = dist[cell.y]?.[cell.x] ?? 0;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = cell.x + dx;
      const ny = cell.y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny]?.[nx] !== 0) continue;
      if ((dist[ny]?.[nx] ?? -1) >= 0) continue;
      const row = dist[ny];
      if (row) row[nx] = current + 1;
      const prevRow = prev[ny];
      if (prevRow) prevRow[nx] = { x: cell.x, y: cell.y };
      queue.push({ x: nx, y: ny });
    }
  }

  return { dist, prev };
}

export function tracePath(
  prev: ReadonlyArray<ReadonlyArray<Point | null>>,
  x: number,
  y: number,
): Point[] {
  const path: Point[] = [{ x, y }];
  let cursor = prev[y]?.[x] ?? null;
  let guard = 0;
  while (cursor && guard < 5000) {
    path.push(cursor);
    cursor = prev[cursor.y]?.[cursor.x] ?? null;
    guard += 1;
  }
  return path;
}

/** Shortest floor path from `from` to `to`, inclusive of both ends. */
export function shortestPath(
  grid: readonly (readonly number[])[],
  from: Point,
  to: Point,
): Point[] | null {
  if (grid[to.y]?.[to.x] !== 0) return null;
  const { dist, prev } = bfs(grid, from.x, from.y);
  if ((dist[to.y]?.[to.x] ?? -1) < 0) return null;
  return tracePath(prev, to.x, to.y).reverse();
}

/**
 * A maze is solvable when the key and every gem are reachable from the start
 * and the exit is reachable from the key.
 */
export function isSolvable(maze: ParsedMaze): boolean {
  const fromStart = bfs(maze.grid, maze.start.x, maze.start.y);
  const reachable = (point: Point): boolean => (fromStart.dist[point.y]?.[point.x] ?? -1) >= 0;
  if (!reachable(maze.key) || !reachable(maze.exit)) return false;
  if (!maze.gems.every(reachable) || !maze.ghosts.every(reachable)) return false;
  const fromKey = bfs(maze.grid, maze.key.x, maze.key.y);
  return (fromKey.dist[maze.exit.y]?.[maze.exit.x] ?? -1) >= 0;
}

/** Non-throwing structural check used by the campaign validator. */
export function validateMaze(def: MazeLevelDef): string[] {
  const problems: string[] = [];
  if (!def.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(def.time) || def.time <= 0) problems.push(`Invalid time ${def.time}.`);
  if (!Number.isFinite(def.ghostMs) || def.ghostMs <= 0) problems.push(`Invalid ghost speed ${def.ghostMs}.`);
  try {
    const maze = parseMaze(def);
    if (!isSolvable(maze)) problems.push("Maze is not solvable.");
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  return problems;
}

export interface GhostState {
  x: number;
  y: number;
  dir: Direction | null;
  /** Milliseconds accumulated toward the next step. */
  acc: number;
  stepMs: number;
}

/**
 * One random ghost step, ported from the legacy stepGhost: never reverses
 * unless it is a dead end, and keeps its direction 55% of the time.
 */
export function stepGhost(
  ghost: GhostState,
  grid: readonly (readonly number[])[],
  random: () => number,
): boolean {
  const options: Direction[] = [];
  for (const direction of DIRECTION_ORDER) {
    const next = stepPoint(ghost, direction);
    if (isFloor(grid, next.x, next.y)) options.push(direction);
  }
  if (options.length === 0) return false;

  const forward = ghost.dir ? OPPOSITE[ghost.dir] : null;
  let pool = options.filter((direction) => direction !== forward);
  if (pool.length === 0) pool = options;

  const keep = ghost.dir !== null && pool.includes(ghost.dir) && random() < 0.55;
  const direction = keep && ghost.dir ? ghost.dir : pool[Math.floor(random() * pool.length)];
  if (!direction) return false;

  ghost.dir = direction;
  const next = stepPoint(ghost, direction);
  ghost.x = next.x;
  ghost.y = next.y;
  return true;
}

/** Deterministic mulberry32 RNG (same sequence as the legacy generator). */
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

/** Stable per-level seed for ghost AI and endless generation. */
export function levelSeed(index: number): number {
  return (Math.imul(index, 2654435761) + 0x9e3779b9) >>> 0;
}
