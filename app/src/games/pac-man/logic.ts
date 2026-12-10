/*
 * Pure Pac Man rules, maze generation and ghost targeting, ported from
 * Gaming/pac-man.js. No Phaser, no DOM: shared by the play session, the
 * Phaser scene, the campaign validator and the unit tests.
 *
 * The board is 19 x 15 tiles: "#" wall, " " floor, "." dot, "o" power pellet,
 * "G" ghost house and "-" house door.
 */

export const COLS = 19;
export const ROWS = 15;
export const CELL = 16;
export const BOARD_W = COLS * CELL;
export const BOARD_H = ROWS * CELL;

export type Dir = "up" | "down" | "left" | "right";
/** Who is allowed to stand on which tile. */
export type Who = "pac" | "out" | "house" | "eyes";
export type GhostMode = "scatter" | "chase";
export type GhostState = "out" | "house" | "eyes";
export type Point = readonly [number, number];

export const DIR_KEYS: readonly Dir[] = ["up", "left", "down", "right"];
export const DIRS: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
export const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
export const ROTATION: Record<Dir, number> = { right: 0, down: 90, left: 180, up: 270 };

/** Scatter / chase alternation: [mode, seconds]. */
export const MODES: ReadonlyArray<readonly [GhostMode, number]> = [
  ["scatter", 6],
  ["chase", 18],
];

export interface GhostDef {
  name: string;
  color: string;
  scatter: Point;
  /** Seconds before the ghost leaves the house. */
  exit: number;
  home: Point;
}

export const GHOST_DEFS: readonly GhostDef[] = [
  { name: "Blinky", color: "#f87171", scatter: [COLS - 2, 1], exit: 0, home: [9, 5] },
  { name: "Pinky", color: "#f9a8d4", scatter: [1, 1], exit: 2.2, home: [9, 7] },
  { name: "Inky", color: "#67e8f9", scatter: [COLS - 2, ROWS - 2], exit: 5, home: [8, 7] },
  { name: "Clyde", color: "#fbbf24", scatter: [1, ROWS - 2], exit: 8, home: [10, 7] },
];

export interface GhostTuning {
  /** Milliseconds per tile for a ghost at normal speed. */
  ms: number;
  /** Seconds a power pellet keeps ghosts frightened. */
  fright: number;
  /** Scales the house exit delays. */
  exit: number;
}

export interface LevelMods {
  /** Active ghosts, 1-4. */
  ghosts: number;
  lives: number;
}

/** One campaign level. Plain serialisable data only. */
export interface PacLevel {
  name: string;
  /** 15 rows of 19 characters joined into a single string. */
  maze: string;
  spawns: [Point, Point];
  /** Dots + pellets that must be eaten to clear the maze. */
  target: number;
  ghost: GhostTuning;
  mods: LevelMods;
}

/** Legacy mulberry32 seeded RNG (deterministic everywhere). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Splits the joined maze string into ROWS strings of COLS characters. */
export function mazeRows(maze: string): string[] {
  const rows: string[] = [];
  for (let y = 0; y < ROWS; y += 1) {
    rows.push(maze.slice(y * COLS, (y + 1) * COLS).padEnd(COLS, "#"));
  }
  return rows;
}

export function countDots(tiles: readonly string[]): number {
  let total = 0;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const cell = tiles[y]?.[x];
      if (cell === "." || cell === "o") total += 1;
    }
  }
  return total;
}

/**
 * Pac Man and the ghosts outside the house cannot enter the ghost house or
 * its door; eyes returning home and ghosts still inside may.
 */
export function passTile(tiles: readonly string[], x: number, y: number, who: Who): boolean {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
  const cell = tiles[y]?.[x];
  if (cell === undefined || cell === "#") return false;
  if (cell === "G" || cell === "-") return who === "eyes" || who === "house";
  return true;
}

/** Multi-source BFS: distance to the nearest source for every tile (-1 = unreachable). */
export function bfsField(tiles: readonly string[], sources: readonly Point[], who: Who): Int16Array {
  const dist = new Int16Array(COLS * ROWS).fill(-1);
  const queue: number[] = [];
  for (const source of sources) {
    const start = source[1] * COLS + source[0];
    if ((dist[start] ?? -1) < 0) {
      dist[start] = 0;
      queue.push(start);
    }
  }
  let head = 0;
  while (head < queue.length) {
    const cell = queue[head];
    head += 1;
    if (cell === undefined) continue;
    const x = cell % COLS;
    const y = (cell / COLS) | 0;
    for (const key of DIR_KEYS) {
      const delta = DIRS[key];
      const nx = x + delta[0];
      const ny = y + delta[1];
      if (!passTile(tiles, nx, ny, who)) continue;
      const next = ny * COLS + nx;
      if ((dist[next] ?? -1) >= 0) continue;
      dist[next] = (dist[cell] ?? 0) + 1;
      queue.push(next);
    }
  }
  return dist;
}

/** Every tile reachable from a start tile for one kind of actor. */
export function reachable(tiles: readonly string[], sx: number, sy: number, who: Who): Set<number> {
  const seen = new Set<number>();
  if (!passTile(tiles, sx, sy, who)) return seen;
  const start = sy * COLS + sx;
  seen.add(start);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell === undefined) continue;
    const x = cell % COLS;
    const y = (cell / COLS) | 0;
    for (const key of DIR_KEYS) {
      const delta = DIRS[key];
      const nx = x + delta[0];
      const ny = y + delta[1];
      if (!passTile(tiles, nx, ny, who)) continue;
      const next = ny * COLS + nx;
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

export interface GeneratedMaze {
  /** ROWS joined strings. */
  tiles: string[];
  spawns: [Point, Point];
  /** Dots + pellets placed in the maze. */
  dots: number;
}

/**
 * Random, mirrored and guaranteed-completable maze, ported from the legacy
 * generator: DFS maze on the left half, braid dead ends, mirror right, carve
 * the ghost house, then seal every floor tile the flood fill cannot reach so
 * every dot is always edible. Deterministic for a given seed.
 */
export function genMaze(seed: number): GeneratedMaze {
  const rnd = mulberry32(seed);
  interface Attempt {
    t: string[][];
    n: number;
    reach: Set<string>;
  }
  let best: Attempt | null = null;

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const t: string[][] = [];
    for (let y = 0; y < ROWS; y += 1) t.push(new Array<string>(COLS).fill("#"));
    const open = (x: number, y: number): void => {
      const row = t[y];
      if (row) row[x] = " ";
    };

    // 1) DFS maze over the odd grid of the left half (centre column included).
    const seen = new Set<string>(["1,1"]);
    const stack: Array<[number, number]> = [[1, 1]];
    open(1, 1);
    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      if (!current) break;
      const [x, y] = current;
      const neighbours: Array<[number, number, number, number]> = [];
      for (const key of DIR_KEYS) {
        const delta = DIRS[key];
        const nx = x + delta[0] * 2;
        const ny = y + delta[1] * 2;
        if (nx >= 1 && nx <= 9 && ny >= 1 && ny <= 13 && !seen.has(`${nx},${ny}`)) {
          neighbours.push([nx, ny, x + delta[0], y + delta[1]]);
        }
      }
      if (neighbours.length === 0) {
        stack.pop();
        continue;
      }
      const pick = neighbours[Math.floor(rnd() * neighbours.length)];
      if (!pick) continue;
      open(pick[2], pick[3]);
      open(pick[0], pick[1]);
      seen.add(`${pick[0]},${pick[1]}`);
      stack.push([pick[0], pick[1]]);
    }

    // 2) Braid: open most dead ends so the maze loops like a Pac Man board.
    for (let x = 1; x <= 9; x += 2) {
      for (let y = 1; y <= 13; y += 2) {
        const openNeighbours: Array<[number, number]> = [];
        const closed: Array<[number, number]> = [];
        for (const key of DIR_KEYS) {
          const delta = DIRS[key];
          const wx = x + delta[0];
          const wy = y + delta[1];
          const nx = x + delta[0] * 2;
          const ny = y + delta[1] * 2;
          if (nx < 1 || nx > 9 || ny < 1 || ny > 13) continue;
          (t[wy]?.[wx] !== "#" ? openNeighbours : closed).push([wx, wy]);
        }
        if (openNeighbours.length === 1 && closed.length > 0 && rnd() < 0.9) {
          const wall = closed[Math.floor(rnd() * closed.length)];
          if (wall) open(wall[0], wall[1]);
        }
      }
    }

    // 3) Mirror the left half onto the right.
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < 9; x += 1) {
        const row = t[y];
        if (row) row[COLS - 1 - x] = row[x] ?? "#";
      }
    }

    // 4) Ghost house, door and its surrounding walls.
    const doorRow = t[6];
    if (doorRow) doorRow[9] = "-";
    const houseRow = t[7];
    if (houseRow) {
      houseRow[8] = "G";
      houseRow[9] = "G";
      houseRow[10] = "G";
    }
    for (const [y, x] of [
      [6, 8],
      [6, 10],
      [8, 8],
      [8, 9],
      [8, 10],
    ] as const) {
      const row = t[y];
      if (row) row[x] = "#";
    }

    // 5) Flood fill from above the door; unreachable floor becomes wall.
    const reach = new Set<string>(["9,5"]);
    const queue: Array<[number, number]> = [[9, 5]];
    let head = 0;
    while (head < queue.length) {
      const current = queue[head];
      head += 1;
      if (!current) continue;
      const [x, y] = current;
      for (const key of DIR_KEYS) {
        const delta = DIRS[key];
        const nx = x + delta[0];
        const ny = y + delta[1];
        const id = `${nx},${ny}`;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || reach.has(id)) continue;
        const cell = t[ny]?.[nx];
        if (cell === "#" || cell === "G" || cell === "-") continue;
        reach.add(id);
        queue.push([nx, ny]);
      }
    }

    let count = 0;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (t[y]?.[x] !== " ") continue;
        if (reach.has(`${x},${y}`)) count += 1;
        else {
          const row = t[y];
          if (row) row[x] = "#";
        }
      }
    }

    if (!best || count > best.n) best = { t, n: count, reach };
    if (count >= 118) break;
  }

  const chosen: Attempt = best ?? {
    t: Array.from({ length: ROWS }, (_, y) =>
      Array.from({ length: COLS }, (_, x) =>
        x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 ? "#" : " ",
      ),
    ),
    n: 0,
    reach: new Set<string>(),
  };
  const tiles = chosen.t;
  const cells: Array<[number, number]> = [];
  for (const key of chosen.reach) {
    const parts = key.split(",");
    cells.push([Number(parts[0]), Number(parts[1])]);
  }
  cells.sort((a, b) => a[1] - b[1] || a[0] - b[0]);

  const used = new Set<string>(["9,5"]);
  const nearest = (tx: number, ty: number): Point => {
    let bestCell: Point | null = null;
    let bestDistance = Infinity;
    for (const [x, y] of cells) {
      if (used.has(`${x},${y}`)) continue;
      const distance = (x - tx) * (x - tx) + (y - ty) * (y - ty);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestCell = [x, y];
      }
    }
    if (!bestCell) {
      for (const [x, y] of cells) {
        if (used.has(`${x},${y}`)) continue;
        bestCell = [x, y];
        break;
      }
    }
    const pick: Point = bestCell ?? [9, 5];
    used.add(`${pick[0]},${pick[1]}`);
    return pick;
  };

  const spawnA = nearest(5, 11);
  const spawnB = nearest(13, 11);
  const pellets = [nearest(1, 1), nearest(COLS - 2, 1), nearest(1, ROWS - 2), nearest(COLS - 2, ROWS - 2)];
  let dots = 0;
  for (const [x, y] of cells) {
    if (used.has(`${x},${y}`)) continue;
    const row = tiles[y];
    if (row) row[x] = ".";
    dots += 1;
  }
  for (const [x, y] of pellets) {
    const row = tiles[y];
    if (row) row[x] = "o";
  }

  return {
    tiles: tiles.map((row) => row.join("")),
    spawns: [spawnA, spawnB],
    dots: dots + pellets.length,
  };
}

/* ------------------------------ validation ------------------------------ */

/** Structural problems with one level definition (empty array = valid). */
export function levelProblems(level: PacLevel): string[] {
  const problems: string[] = [];
  if (!level.name?.trim()) problems.push("Level name is empty.");

  let tiles: string[] | null = null;
  if (typeof level.maze !== "string" || level.maze.length !== COLS * ROWS) {
    problems.push(
      `Maze must be ${COLS * ROWS} characters (${ROWS} rows x ${COLS} cols), got ${String(level.maze?.length ?? 0)}.`,
    );
  } else {
    tiles = mazeRows(level.maze);
    const [ax, ay] = level.spawns[0];
    const [bx, by] = level.spawns[1];
    if (!passTile(tiles, ax, ay, "pac")) problems.push(`Spawn (${ax},${ay}) is not walkable for Pac Man.`);
    if (!passTile(tiles, bx, by, "pac")) problems.push(`Spawn (${bx},${by}) is not walkable for Pac Man.`);
    if (!tiles.some((row) => row.includes("-"))) problems.push("Maze has no ghost-house door.");
    if (!tiles.some((row) => row.includes("G"))) problems.push("Maze has no ghost house.");
    const dots = countDots(tiles);
    if (dots <= 0) problems.push("Maze has no dots or pellets.");
    if (level.target !== dots) {
      problems.push(`Target ${level.target} does not match the ${dots} dots in the maze.`);
    }
  }
  if (tiles === null) {
    for (const spawn of level.spawns) {
      const [x, y] = spawn;
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= COLS || y >= ROWS) {
        problems.push(`Spawn (${x},${y}) is outside the board.`);
      }
    }
  }

  if (!Number.isFinite(level.ghost.ms) || level.ghost.ms < 40 || level.ghost.ms > 1000) {
    problems.push(`Ghost speed ${level.ghost.ms} ms/tile must be between 40 and 1000.`);
  }
  if (!Number.isFinite(level.ghost.fright) || level.ghost.fright <= 0 || level.ghost.fright > 60) {
    problems.push(`Fright duration ${level.ghost.fright}s must be between 0 and 60.`);
  }
  if (!Number.isFinite(level.ghost.exit) || level.ghost.exit < 0 || level.ghost.exit > 60) {
    problems.push(`House exit scale ${level.ghost.exit} must be between 0 and 60.`);
  }
  if (!Number.isInteger(level.mods.ghosts) || level.mods.ghosts < 1 || level.mods.ghosts > GHOST_DEFS.length) {
    problems.push(`Ghost count ${level.mods.ghosts} must be between 1 and ${GHOST_DEFS.length}.`);
  }
  if (!Number.isInteger(level.mods.lives) || level.mods.lives < 1 || level.mods.lives > 6) {
    problems.push(`Lives ${level.mods.lives} must be between 1 and 6.`);
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid and every dot is
 * reachable from the Pac Man spawn. Pac Man is a real-time arcade game, so
 * there is no single solution to count.
 */
export function isLevelSolvable(level: PacLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  const tiles = mazeRows(level.maze);
  const [sx, sy] = level.spawns[0];
  const reach = reachable(tiles, sx, sy, "pac");
  if (reach.size === 0) return false;
  let dots = 0;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const cell = tiles[y]?.[x];
      if (cell !== "." && cell !== "o") continue;
      dots += 1;
      if (!reach.has(y * COLS + x)) return false;
    }
  }
  return dots > 0 && dots === level.target;
}

/* ----------------------------- moving actors ---------------------------- */

/** Sub-tile actor shared by Pac Man and the ghosts. */
export interface Actor {
  x: number;
  y: number;
  /** Tile the actor came from. */
  fx: number;
  fy: number;
  /** 0..1 interpolation from (fx,fy) to (x,y). */
  prog: number;
  dir: Dir;
}

export function floatPos(actor: Actor): { x: number; y: number } {
  const progress = Math.min(1, actor.prog);
  return {
    x: actor.fx + (actor.x - actor.fx) * progress,
    y: actor.fy + (actor.y - actor.fy) * progress,
  };
}

/** Reverses direction mid-tile by swapping the from/to tiles. */
export function reverseNow(actor: Actor): void {
  if (actor.prog > 0 && actor.prog < 1) {
    const tx = actor.x;
    const ty = actor.y;
    actor.x = actor.fx;
    actor.y = actor.fy;
    actor.fx = tx;
    actor.fy = ty;
    actor.prog = 1 - actor.prog;
  }
  actor.dir = OPPOSITE[actor.dir];
}

export interface AdvanceHooks {
  tiles: readonly string[];
  who: Who;
  decide(actor: Actor): Dir | null;
  arrive?(actor: Actor): void;
  /** False when the match phase changed (dead / clear) mid-step. */
  isPlaying(): boolean;
}

/**
 * Moves one actor along the tile grid: one tile per `msPerTile`, turning only
 * on tile centres with the direction from `decide`. Ported from the legacy
 * advance() (including its wall-stop behaviour).
 */
export function advance(actor: Actor, msPerTile: number, dt: number, hooks: AdvanceHooks): void {
  if (msPerTile <= 0 || dt <= 0) return;
  actor.prog += (dt * 1000) / msPerTile;
  let guard = 0;
  while (actor.prog >= 1 && guard < 5) {
    guard += 1;
    hooks.arrive?.(actor);
    if (!hooks.isPlaying()) {
      actor.prog = 1;
      actor.fx = actor.x;
      actor.fy = actor.y;
      return;
    }
    const dir = hooks.decide(actor);
    if (dir) {
      const delta = DIRS[dir];
      const nx = actor.x + delta[0];
      const ny = actor.y + delta[1];
      if (passTile(hooks.tiles, nx, ny, hooks.who)) {
        actor.dir = dir;
        actor.fx = actor.x;
        actor.fy = actor.y;
        actor.x = nx;
        actor.y = ny;
        actor.prog -= 1;
        continue;
      }
    }
    actor.prog = 1;
    actor.fx = actor.x;
    actor.fy = actor.y;
    return;
  }
}

/* ------------------------------ ghost brains ----------------------------- */

/**
 * Classic ghost target, ported from the legacy ghostTarget():
 * Blinky chases Pac Man, Pinky aims four tiles ahead, Inky rotates corners,
 * Clyde is shy up close. Scatter sends everyone to a corner (Inky always
 * cycles corners).
 */
export function ghostTarget(
  ghostIndex: number,
  gx: number,
  gy: number,
  mode: GhostMode,
  modeT: number,
  anchor: { x: number; y: number; dir: Dir },
): Point {
  const def = GHOST_DEFS[ghostIndex];
  if (!def) return [anchor.x, anchor.y];
  if (mode === "scatter" && ghostIndex !== 2) return def.scatter;
  if (ghostIndex === 0) return [anchor.x, anchor.y];
  if (ghostIndex === 1) {
    const delta = DIRS[anchor.dir];
    return [anchor.x + delta[0] * 4, anchor.y + delta[1] * 4];
  }
  if (ghostIndex === 2) {
    const corners: readonly Point[] = [
      [COLS - 2, 1],
      [COLS - 2, ROWS - 2],
      [1, ROWS - 2],
      [1, 1],
    ];
    return corners[Math.floor(modeT / 4) % corners.length] ?? def.scatter;
  }
  const distance = Math.abs(gx - anchor.x) + Math.abs(gy - anchor.y);
  return distance > 7 ? [anchor.x, anchor.y] : def.scatter;
}

/** Legal directions for a ghost outside the house, never reversing unless forced. */
export function ghostOptions(tiles: readonly string[], x: number, y: number, dir: Dir): Dir[] {
  const forward = DIR_KEYS.filter(
    (key) =>
      key !== OPPOSITE[dir] && passTile(tiles, x + DIRS[key][0], y + DIRS[key][1], "out"),
  );
  if (forward.length > 0) return forward;
  return DIR_KEYS.filter((key) => passTile(tiles, x + DIRS[key][0], y + DIRS[key][1], "out"));
}

/** Picks a ghost's next direction: random when frightened, target greedy otherwise. */
export function pickGhostDir(
  tiles: readonly string[],
  ghost: { x: number; y: number; dir: Dir; fright: boolean },
  ghostIndex: number,
  mode: GhostMode,
  modeT: number,
  anchor: { x: number; y: number; dir: Dir },
  random: () => number,
): Dir | null {
  const options = ghostOptions(tiles, ghost.x, ghost.y, ghost.dir);
  if (options.length === 0) return null;
  if (ghost.fright) {
    const pick = options[Math.min(options.length - 1, Math.floor(random() * options.length))];
    return pick ?? null;
  }
  const target = ghostTarget(ghostIndex, ghost.x, ghost.y, mode, modeT, anchor);
  let best = Infinity;
  let choice: Dir | null = options[0] ?? null;
  for (const key of options) {
    const delta = DIRS[key];
    const distance = Math.abs(ghost.x + delta[0] - target[0]) + Math.abs(ghost.y + delta[1] - target[1]);
    if (distance < best) {
      best = distance;
      choice = key;
    }
  }
  return choice;
}

/** Direction for a pair of eyes heading back to the house (BFS shortest path). */
export function eyesDir(tiles: readonly string[], x: number, y: number, dir: Dir): Dir | null {
  if (x === 9 && (y === 5 || y === 6)) return "down";
  const field = bfsField(tiles, [[9, 5]], "eyes");
  let best = Infinity;
  let choice: Dir | null = null;
  for (const key of DIR_KEYS) {
    const delta = DIRS[key];
    const nx = x + delta[0];
    const ny = y + delta[1];
    if (!passTile(tiles, nx, ny, "eyes")) continue;
    const distance = field[ny * COLS + nx] ?? -1;
    if (distance >= 0 && distance < best) {
      best = distance;
      choice = key;
    }
  }
  return choice ?? OPPOSITE[dir];
}

/**
 * Shortest tile path from Pac Man to the nearest remaining dot or pellet,
 * used by the hint action. Returns [] when there is nothing left to eat.
 */
export function hintPath(tiles: readonly string[], from: Point): Point[] {
  const start = from[1] * COLS + from[0];
  if (!passTile(tiles, from[0], from[1], "pac")) return [];
  const previous = new Int16Array(COLS * ROWS).fill(-2);
  previous[start] = -1;
  const queue = [start];
  let head = 0;
  let found = -1;
  while (head < queue.length && found < 0) {
    const cell = queue[head];
    head += 1;
    if (cell === undefined) continue;
    const x = cell % COLS;
    const y = (cell / COLS) | 0;
    for (const key of DIR_KEYS) {
      const delta = DIRS[key];
      const nx = x + delta[0];
      const ny = y + delta[1];
      if (!passTile(tiles, nx, ny, "pac")) continue;
      const next = ny * COLS + nx;
      if ((previous[next] ?? -2) !== -2) continue;
      previous[next] = cell;
      queue.push(next);
      const content = tiles[ny]?.[nx];
      if (content === "." || content === "o") {
        found = next;
        break;
      }
    }
  }
  if (found < 0) return [];
  const path: Point[] = [];
  let cursor = found;
  while (cursor >= 0 && path.length < COLS * ROWS) {
    path.push([cursor % COLS, (cursor / COLS) | 0]);
    const parent = previous[cursor];
    if (parent === undefined || parent < 0) break;
    cursor = parent;
  }
  return path.reverse();
}
