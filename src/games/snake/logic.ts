/*
 * Pure Snake rules, arena generation and level helpers, ported from
 * Gaming/snake.js. No Phaser, no DOM: shared by the scene, the campaign
 * validator and the unit tests.
 *
 * The arena is a square grid of walls. The snake eats food to grow and scores,
 * crashing into a wall, a block or any snake body ends the run. Campaign levels
 * are arena recipes (layout family + seed + food target + speed + modifiers)
 * and the generator is flood-fill verified so every free cell stays connected.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

export const START_LEN = 3;

export const SIZES = { compact: 21, classic: 27, grand: 33 } as const;
export type ArenaSize = keyof typeof SIZES;
export const ARENA_SIZES = Object.keys(SIZES) as ArenaSize[];

/** Milliseconds per tick. */
export const SPEEDS = { chill: 330, normal: 240, swift: 175 } as const;
export type SpeedKey = keyof typeof SPEEDS;
export const SPEED_KEYS = Object.keys(SPEEDS) as SpeedKey[];

export const MAP_IDS = ["open", "pillars", "cross", "ring", "lanes", "scatter", "maze", "wrap"] as const;
export type MapId = (typeof MAP_IDS)[number];
export const MAP_NAMES: Record<MapId, string> = {
  open: "Open Field",
  pillars: "Pillars",
  cross: "Crossroads",
  ring: "The Ring",
  lanes: "Lanes",
  scatter: "Rubble",
  maze: "Labyrinth",
  wrap: "Portal Field",
};

export type Mod = "rush" | "steady" | "wrap" | "double";
export const MODS: readonly Mod[] = ["rush", "steady", "wrap", "double"];

export type Dir = "U" | "D" | "L" | "R";
export const DIRS: readonly Dir[] = ["U", "D", "L", "R"];
export const DIR_VECTORS: Record<Dir, readonly [number, number]> = {
  U: [0, -1],
  D: [0, 1],
  L: [-1, 0],
  R: [1, 0],
};
export const OPPOSITE: Record<Dir, Dir> = { U: "D", D: "U", L: "R", R: "L" };

export type PadDirection = "up" | "down" | "left" | "right";
export const PAD_CONTROLS: readonly (readonly [PadDirection, Dir])[] = [
  ["up", "U"],
  ["down", "D"],
  ["left", "L"],
  ["right", "R"],
];

export interface SnakeArenaSpec {
  size: ArenaSize;
  layout: MapId;
  seed: number;
}

export interface SnakeTarget {
  /** Food pieces needed to win. */
  food: number;
  /** Reference score for the HUD/result summary. */
  score: number;
}

export interface SnakeLevelDef extends PuzzleLevelData {
  name: string;
  arena: SnakeArenaSpec;
  target: SnakeTarget;
  speed: SpeedKey;
  mods: Mod[];
}

/** Fully materialised arena. Runtime only: level data stays serialisable. */
export interface Arena {
  size: number;
  seed: number;
  walls: number[];
  wrap: boolean;
  name: string;
  /** True when generation gave up and used the guaranteed-open fallback. */
  fallback: boolean;
}

/** Legacy mulberry32 seeded RNG (deterministic everywhere). */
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

export interface Spawn {
  x: number;
  y: number;
  dir: Dir;
}

/** Spawn slot on one side of the arena (0 West, 1 East, 2 North, 3 South). */
export function spawnFor(size: number, side: number): Spawn {
  const mid = size >> 1;
  if (side === 0) return { x: 2, y: mid, dir: "R" };
  if (side === 1) return { x: size - 3, y: mid, dir: "L" };
  if (side === 2) return { x: mid, y: 2, dir: "D" };
  return { x: mid, y: size - 3, dir: "U" };
}

/** Sides used by a level. Solo keeps one snake; a duel uses the legacy pair. */
export function spawnSides(level: SnakeLevelDef, duel: boolean): number[] {
  const seed = level.arena.seed >>> 0;
  if (!duel) return [(seed >>> 3) & 3];
  const pair: [number, number] = (seed >>> 5) & 1 ? [0, 1] : [2, 3];
  return (seed >>> 7) & 1 ? [pair[1], pair[0]] : [pair[0], pair[1]];
}

/**
 * Builds the obstacle template for one layout family. Ported from the legacy
 * generator; `rng` keeps every shape deterministic per seed.
 */
export function templateWalls(
  size: number,
  template: MapId,
  rng: () => number,
): { walls: Set<number>; wrap: boolean } {
  const walls = new Set<number>();
  const add = (x: number, y: number): void => {
    if (x >= 0 && y >= 0 && x < size && y < size) walls.add(y * size + x);
  };
  const del = (x: number, y: number): void => {
    walls.delete(y * size + x);
  };

  if (template === "wrap") return { walls, wrap: true };
  if (template === "open") return { walls, wrap: false };

  if (template === "pillars") {
    for (let px = 4; px < size - 4; px += 5) {
      for (let py = 4; py < size - 4; py += 5) {
        const jx = ((rng() * 3) | 0) - 1;
        const jy = ((rng() * 3) | 0) - 1;
        for (let dx = 0; dx < 2; dx += 1) {
          for (let dy = 0; dy < 2; dy += 1) add(px + jx + dx, py + jy + dy);
        }
      }
    }
  } else if (template === "cross") {
    const mid = size >> 1;
    const q1 = size >> 2;
    const q3 = (3 * size) >> 2;
    for (let i = 0; i < size; i += 1) {
      add(i, mid);
      add(mid, i);
    }
    del(q1, mid);
    del(mid, q1);
    del(q3, mid);
    del(mid, q3);
    for (let d = -1; d <= 1; d += 1) {
      del(mid + d, mid);
      del(mid, mid + d);
    }
  } else if (template === "ring") {
    const margin = Math.max(4, size >> 2);
    const lo = margin;
    const hi = size - 1 - margin;
    const mid = size >> 1;
    for (let i = lo; i <= hi; i += 1) {
      add(i, lo);
      add(i, hi);
      add(lo, i);
      add(hi, i);
    }
    for (let d = 0; d <= 1; d += 1) {
      del(mid + d, lo);
      del(mid + d, hi);
      del(lo, mid + d);
      del(hi, mid + d);
    }
  } else if (template === "lanes") {
    const vertical = rng() < 0.5;
    for (let band = 5; band < size - 4; band += 5) {
      const gap = 2 + ((rng() * (size - 6)) | 0);
      for (let i = 2; i < size - 2; i += 1) {
        if (i >= gap && i <= gap + 2) continue;
        if (vertical) add(band, i);
        else add(i, band);
      }
    }
  } else if (template === "scatter") {
    const count = (size * 0.9) | 0;
    for (let k = 0; k < count; k += 1) {
      const x = 2 + ((rng() * (size - 4)) | 0);
      const y = 2 + ((rng() * (size - 4)) | 0);
      const shape = (rng() * 5) | 0;
      const cells: Array<[number, number]> = [[x, y]];
      if (shape === 1) cells.push([x + 1, y]);
      else if (shape === 2) cells.push([x, y + 1]);
      else if (shape === 3) cells.push([x + 1, y], [x, y + 1]);
      else if (shape === 4) cells.push([x + 1, y], [x, y + 1], [x + 1, y + 1]);
      // 180 degree symmetry keeps both spawn sides fair.
      for (const [cx, cy] of cells) {
        add(cx, cy);
        add(size - 1 - cx, size - 1 - cy);
      }
    }
  } else if (template === "maze") {
    const divide = (x: number, y: number, w: number, h: number): void => {
      const canH = h >= 7;
      const canV = w >= 7;
      if (!canH && !canV) return;
      const horizontal = canH && (!canV || (h === w ? rng() < 0.5 : h > w));
      if (horizontal) {
        let wy = y + 2 + 2 * ((rng() * (((h - 4) >> 1) + 1)) | 0);
        wy = Math.min(wy, y + h - 3);
        for (let i = x; i < x + w; i += 1) add(i, wy);
        del(x + ((rng() * w) | 0), wy);
        del(x + ((rng() * w) | 0), wy);
        divide(x, y, w, wy - y);
        divide(x, wy + 1, w, y + h - wy - 1);
      } else {
        let wx = x + 2 + 2 * ((rng() * (((w - 4) >> 1) + 1)) | 0);
        wx = Math.min(wx, x + w - 3);
        for (let i = y; i < y + h; i += 1) add(wx, i);
        del(wx, y + ((rng() * h) | 0));
        del(wx, y + ((rng() * h) | 0));
        divide(x, y, wx - x, h);
        divide(wx + 1, y, x + w - wx - 1, h);
      }
    };
    divide(0, 0, size, size);
  }

  return { walls, wrap: false };
}

/** Clears a safe corridor around a spawn, pointing into the arena. */
export function clearSpawn(walls: Set<number>, size: number, spawn: Spawn): void {
  const dv = DIR_VECTORS[spawn.dir];
  const px = -dv[1];
  const py = dv[0];
  for (let t = -2; t <= 4; t += 1) {
    const cx = spawn.x + dv[0] * t;
    const cy = spawn.y + dv[1] * t;
    const offsets: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [px, py],
      [-px, -py],
    ];
    for (const [ox, oy] of offsets) {
      const x = cx + ox;
      const y = cy + oy;
      if (x >= 0 && y >= 0 && x < size && y < size) walls.delete(y * size + x);
    }
  }
}

/** Flood fill over free cells, honouring wrapping arenas. */
export function floodFree(
  size: number,
  walls: ReadonlySet<number>,
  start: number,
  wrap: boolean,
): Set<number> {
  const seen = new Set<number>([start]);
  const queue = [start];
  let head = 0;
  const vectors = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];
  while (head < queue.length) {
    const cell = queue[head];
    head += 1;
    if (cell === undefined) continue;
    const cx = cell % size;
    const cy = (cell / size) | 0;
    for (const [dx, dy] of vectors) {
      let nx = cx + (dx ?? 0);
      let ny = cy + (dy ?? 0);
      if (wrap) {
        nx = (nx + size) % size;
        ny = (ny + size) % size;
      } else if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
        continue;
      }
      const next = ny * size + nx;
      if (walls.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

/**
 * Deterministic, always-solvable arena: template -> clear spawns -> flood fill
 * from the first spawn -> seal every unreachable pocket as wall. Retries with
 * fresh randomness when the arena is too cramped or a spawn is cut off.
 */
export function generateArena(level: SnakeLevelDef, sides: readonly number[]): Arena {
  const size = SIZES[level.arena.size];
  const rng = mulberry32(level.arena.seed >>> 0);
  const spawns = sides.map((side) => spawnFor(size, side));

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const { walls, wrap } = templateWalls(size, level.arena.layout, rng);
    for (const spawn of spawns) clearSpawn(walls, size, spawn);
    const first = spawns[0];
    if (!first) break;
    const reach = floodFree(size, walls, first.y * size + first.x, wrap);
    for (let i = 0; i < size * size; i += 1) {
      if (!walls.has(i) && !reach.has(i)) walls.add(i);
    }
    const second = spawns[1];
    const secondReachable = !second || reach.has(second.y * size + second.x);
    if (secondReachable && reach.size >= Math.max(80, (size * size * 0.42) | 0)) {
      return {
        size,
        seed: level.arena.seed >>> 0,
        walls: [...walls],
        wrap,
        name: MAP_NAMES[level.arena.layout],
        fallback: false,
      };
    }
  }

  // Guaranteed-solvable fallback: a completely open arena.
  return {
    size,
    seed: level.arena.seed >>> 0,
    walls: [],
    wrap: false,
    name: MAP_NAMES.open,
    fallback: true,
  };
}

/** True when the snake tail leaves its last cell this tick. */
export function tailVacates(snake: readonly number[]): boolean {
  return snake.length < 2 || snake[snake.length - 1] !== snake[snake.length - 2];
}

export interface SnakeBoardState {
  size: number;
  walls: ReadonlySet<number>;
  wrap: boolean;
  snakes: readonly (readonly number[])[];
  alive: readonly boolean[];
  dirs: readonly Dir[];
  food: number;
}

export interface StepCheck {
  die?: "wall" | "block" | "tail" | "rival";
  /** Destination cell when the step is legal. */
  ni?: number;
  eat?: boolean;
}

/** One move check for one snake, ported from the legacy canStep(). */
export function canStep(
  board: SnakeBoardState,
  slot: number,
  dir: Dir,
  rivalWillMove: boolean,
  ghost: boolean,
): StepCheck {
  const size = board.size;
  const head = board.snakes[slot]?.[0];
  if (head === undefined) return { die: "wall" };
  const dv = DIR_VECTORS[dir];
  let nx = (head % size) + dv[0];
  let ny = ((head / size) | 0) + dv[1];
  if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
    if (board.wrap || ghost) {
      nx = (nx + size) % size;
      ny = (ny + size) % size;
    } else {
      return { die: "wall" };
    }
  }
  const ni = ny * size + nx;
  if (!ghost && board.walls.has(ni)) return { die: "block" };
  const eat = ni === board.food;

  if (!ghost) {
    const me = board.snakes[slot] ?? [];
    const ownUpto = me.length - (!eat && tailVacates(me) ? 1 : 0);
    for (let i = 0; i < ownUpto; i += 1) {
      if (me[i] === ni) return { die: "tail" };
    }
    const rival = slot === 0 ? 1 : 0;
    const rivalSnake = board.snakes[rival] ?? [];
    if (rivalSnake.length > 0 && board.alive[rival]) {
      const rivalUpto = rivalSnake.length - (rivalWillMove && tailVacates(rivalSnake) ? 1 : 0);
      for (let i = 0; i < rivalUpto; i += 1) {
        if (rivalSnake[i] === ni) return { die: "rival" };
      }
    }
  }

  return { ni, eat };
}

/** Picks the next food cell uniformly from free cells. */
export function spawnFood(
  size: number,
  walls: ReadonlySet<number>,
  snakes: readonly (readonly number[])[],
  rng: () => number,
): number {
  const occupied = new Set<number>(walls);
  for (const snake of snakes) {
    for (const cell of snake) occupied.add(cell);
  }
  const free: number[] = [];
  for (let i = 0; i < size * size; i += 1) {
    if (!occupied.has(i)) free.push(i);
  }
  if (free.length === 0) return -1;
  const pick = Math.min(free.length - 1, Math.floor(rng() * free.length));
  return free[pick] ?? -1;
}

/** Effective tick delay in ms (legacy ramp, modifiers and slow-motion). */
export function tickDelay(
  level: Pick<SnakeLevelDef, "speed" | "mods">,
  eaten: number,
  slow = false,
): number {
  const base = SPEEDS[level.speed];
  const rush = level.mods.includes("rush");
  const ramp = rush ? 3 : 1.5;
  const floor = rush ? 0.5 : 0.62;
  let ms = Math.max(base * floor, base - eaten * ramp);
  if (level.mods.includes("steady")) ms = base;
  if (slow) ms *= 1.8;
  return Math.round(ms);
}

function neighbours(size: number, wrap: boolean, cell: number): number[] {
  const cx = cell % size;
  const cy = (cell / size) | 0;
  const out: number[] = [];
  for (const [dx, dy] of [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ]) {
    let nx = cx + (dx ?? 0);
    let ny = cy + (dy ?? 0);
    if (wrap) {
      nx = (nx + size) % size;
      ny = (ny + size) % size;
    } else if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
      continue;
    }
    out.push(ny * size + nx);
  }
  return out;
}

/**
 * Bot brain: BFS to the food plus escape-space safety, ported from the legacy
 * AI. `hard` removes the deliberate mistakes (auto-pilot cheat).
 */
export function botPick(
  board: SnakeBoardState,
  slot: number,
  random: () => number,
  hard = false,
): Dir | null {
  const size = board.size;
  const wrap = board.wrap;
  const me = board.snakes[slot] ?? [];
  const rival = slot === 0 ? 1 : 0;
  const rivalSnake = board.snakes[rival] ?? [];
  const rivalWillMove = slot === 0 && board.alive[rival] === true;
  const current = board.dirs[slot] ?? "R";

  const options: Array<[Dir, number]> = [];
  for (const dir of DIRS) {
    if (dir === OPPOSITE[current]) continue;
    const result = canStep(board, slot, dir, rivalWillMove, false);
    if (!result.die && result.ni !== undefined) options.push([dir, result.ni]);
  }
  if (options.length === 0) return null;
  if (!hard && random() < 0.07) {
    const pick = options[Math.min(options.length - 1, (random() * options.length) | 0)];
    return pick ? pick[0] : null;
  }

  const blocked = new Set<number>(board.walls);
  for (let i = 0; i < me.length - 1; i += 1) {
    const cell = me[i];
    if (cell !== undefined) blocked.add(cell);
  }
  if (rivalSnake.length > 0 && board.alive[rival]) {
    const upto = rivalSnake.length - (rivalWillMove && tailVacates(rivalSnake) ? 1 : 0);
    for (let i = 0; i < upto; i += 1) {
      const cell = rivalSnake[i];
      if (cell !== undefined) blocked.add(cell);
    }
  }

  const start = me[0];
  const target = board.food;
  let choice: [Dir, number] | null = null;

  if (start !== undefined && target >= 0) {
    const prev = new Int32Array(size * size).fill(-2);
    prev[start] = -1;
    const queue = [start];
    let head = 0;
    let found = false;
    while (head < queue.length && !found) {
      const cell = queue[head];
      head += 1;
      if (cell === undefined) continue;
      for (const next of neighbours(size, wrap, cell)) {
        if (found || blocked.has(next) || prev[next] !== -2) continue;
        prev[next] = cell;
        queue.push(next);
        if (next === target) found = true;
      }
    }
    if (found) {
      let cursor = target;
      let guard = 0;
      while (guard < size * size) {
        const parent = prev[cursor];
        if (parent === undefined || parent === -1 || parent === -2) break;
        if (parent === start) break;
        cursor = parent;
        guard += 1;
      }
      for (const option of options) {
        if (option[1] === cursor) {
          choice = option;
          break;
        }
      }
    }
  }

  const space = (from: number): number => {
    const seen = new Set<number>([from]);
    const queue = [from];
    let head = 0;
    while (head < queue.length) {
      const cell = queue[head];
      head += 1;
      if (cell === undefined) continue;
      for (const next of neighbours(size, wrap, cell)) {
        if (blocked.has(next) || seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
        if (seen.size >= 70) return 70;
      }
    }
    return seen.size;
  };

  const need = Math.min(me.length, 12);
  if (choice && space(choice[1]) >= need) return choice[0];

  let bestDir: Dir | null = null;
  let bestScore = -Infinity;
  const rivalHead = rivalSnake.length > 0 && board.alive[rival] ? (rivalSnake[0] ?? -1) : -1;
  for (const [dir, cell] of options) {
    let score = space(cell);
    if (hard && rivalHead >= 0) {
      const distance =
        Math.abs((rivalHead % size) - (cell % size)) +
        Math.abs(((rivalHead / size) | 0) - ((cell / size) | 0));
      if (distance <= 1 && rivalSnake.length >= me.length) score -= 4;
    }
    if (target >= 0) score -= 0.05 * lastDistancePenalty(size, wrap, target, cell);
    if (score > bestScore) {
      bestScore = score;
      bestDir = dir;
    }
  }
  return bestDir;
}

/** Grid distance used by the bot; wrapping arenas take the short way round. */
function lastDistancePenalty(size: number, wrap: boolean, a: number, b: number): number {
  let dx = Math.abs((a % size) - (b % size));
  let dy = Math.abs(((a / size) | 0) - ((b / size) | 0));
  if (wrap) {
    dx = Math.min(dx, size - dx);
    dy = Math.min(dy, size - dy);
  }
  return dx + dy;
}

/** Shortest legal path from the snake head to the food (head first). */
export function pathToFood(board: SnakeBoardState, slot: number): number[] {
  const start = board.snakes[slot]?.[0];
  if (start === undefined || board.food < 0) return [];
  const blocked = new Set<number>(board.walls);
  for (const snake of board.snakes) {
    for (const cell of snake) blocked.add(cell);
  }
  blocked.delete(start);
  blocked.delete(board.food);

  const prev = new Int32Array(board.size * board.size).fill(-2);
  prev[start] = -1;
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const cell = queue[head];
    head += 1;
    if (cell === undefined) continue;
    if (cell === board.food) break;
    for (const next of neighbours(board.size, board.wrap, cell)) {
      if (blocked.has(next) || prev[next] !== -2) continue;
      prev[next] = cell;
      queue.push(next);
    }
  }
  if (prev[board.food] === -2) return [];

  const path: number[] = [];
  let cursor = board.food;
  let guard = 0;
  while (cursor !== -1 && guard < board.size * board.size + 1) {
    path.push(cursor);
    const parent = prev[cursor];
    if (parent === undefined || parent === -2) break;
    cursor = parent;
    guard += 1;
  }
  return path.reverse();
}

/** Direction of the first step of a path, or null when it is empty. */
export function pathDirection(size: number, path: readonly number[]): Dir | null {
  const [from, to] = path;
  if (from === undefined || to === undefined) return null;
  const dx = (to % size) - (from % size);
  const dy = ((to / size) | 0) - ((from / size) | 0);
  if (dx === 1 || dx < -1) return "R";
  if (dx === -1 || dx > 1) return "L";
  if (dy === 1 || dy < -1) return "D";
  if (dy === -1 || dy > 1) return "U";
  return null;
}

/** Structural problems with one level definition (empty array = valid). */
export function levelProblems(level: SnakeLevelDef): string[] {
  const problems: string[] = [];
  if (!level.name?.trim()) problems.push("Level name is empty.");
  if (!(level.arena.size in SIZES)) problems.push(`Unknown arena size "${String(level.arena.size)}".`);
  if (!(level.arena.layout in MAP_NAMES)) {
    problems.push(`Unknown arena layout "${String(level.arena.layout)}".`);
  }
  if (!Number.isInteger(level.arena.seed) || level.arena.seed < 0 || level.arena.seed > 0xffffffff) {
    problems.push(`Seed ${level.arena.seed} must be a 32-bit unsigned integer.`);
  }
  if (!Number.isInteger(level.target.food) || level.target.food < 1 || level.target.food > 45) {
    problems.push(`Food target ${level.target.food} must be an integer between 1 and 45.`);
  }
  if (!Number.isFinite(level.target.score) || level.target.score <= 0) {
    problems.push("Reference score target must be positive.");
  }
  if (!(level.speed in SPEEDS)) problems.push(`Unknown speed "${String(level.speed)}".`);
  const seen = new Set<string>();
  for (const mod of level.mods) {
    if (!MODS.includes(mod)) problems.push(`Unknown modifier "${String(mod)}".`);
    else if (seen.has(mod)) problems.push(`Duplicate modifier "${mod}".`);
    seen.add(mod);
  }
  if (level.objective.type !== "target-score") {
    problems.push(`Objective must be target-score, got "${level.objective.type}".`);
  } else if (!(Number(level.objective.target) > 0)) {
    problems.push("Objective target must be positive.");
  }
  return problems;
}

/**
 * A level is solvable when the deterministic arena generates without the
 * fallback, every free cell is connected and there is room to grow to the
 * target length. Snake is a skill game, so there is no single solution to
 * count.
 */
export function isLevelSolvable(level: SnakeLevelDef): boolean {
  if (levelProblems(level).length > 0) return false;
  const sides = spawnSides(level, false);
  const arena = generateArena(level, sides);
  if (arena.fallback) return false;
  const spawn = spawnFor(arena.size, sides[0] ?? 0);
  const start = spawn.y * arena.size + spawn.x;
  const walls = new Set(arena.walls);
  if (walls.has(start)) return false;
  const reach = floodFree(arena.size, walls, start, arena.wrap);
  const free = arena.size * arena.size - walls.size;
  if (reach.size !== free) return false;
  return free >= START_LEN + level.target.food + 8;
}
