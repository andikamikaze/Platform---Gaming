/*
 * Snakes Io arena rules, bot AI and arena generation, ported from
 * Gaming/snakes-io.js. No Phaser, no DOM: shared by the scene, the campaign
 * validator and the unit tests.
 *
 * Snakes always move forward; input only steers (limited turn rate). Eating
 * orbs grows the snake, walls and rival bodies are deadly, and a level ends
 * when the player reaches the target length or every snake but one is dead.
 */
/** Legacy mulberry32 seeded RNG (deterministic everywhere, never Math.random). */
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

/** In-place Fisher-Yates driven by a seeded RNG. */
export function shuffleInPlace<T>(items: T[], rnd: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const a = items[i];
    const b = items[j];
    if (a === undefined || b === undefined) continue;
    items[i] = b;
    items[j] = a;
  }
  return items;
}

export const WORLD_W = 600;
export const WORLD_H = 600;
/** Wall inset from the arena edge (legacy B). */
export const WALL_INSET = 6;
/** Path sample distance and start segment length (legacy SEG). */
export const SEG = 4;
/** Head radius (legacy R). */
export const HEAD_R = 7;
/** Minimum segments kept while boosting. */
export const MIN_SEG = 10;
export const START_SEGS = 17;
export const START_LEN = START_SEGS * SEG;
/** Generator grid: 30x30 cells of 20 world px. */
export const GRID_N = 30;
export const GRID_CELL = 20;
export const FOOD_COUNT = 22;
/** Base head radius for orb pickups (legacy R + f.r + 2). */
export const EAT_PAD = 2;

export type ModId = "calm" | "normal" | "swift" | "hunter" | "frenzy";

export interface ModProfile {
  label: string;
  speed: number;
  turn: number;
  hunt: number;
}

/** Modifier AI per level: speed, turn and hunt aggression (legacy MODS). */
export const MODS: Record<ModId, ModProfile> = {
  calm: { label: "Calm", speed: 0.92, turn: 0.95, hunt: 0.3 },
  normal: { label: "Normal", speed: 1.0, turn: 1.0, hunt: 0.42 },
  swift: { label: "Swift", speed: 1.04, turn: 1.03, hunt: 0.52 },
  hunter: { label: "Hunter", speed: 1.08, turn: 1.05, hunt: 0.62 },
  frenzy: { label: "Frenzy", speed: 1.12, turn: 1.08, hunt: 0.72 },
};

export const MOD_IDS: readonly ModId[] = ["calm", "normal", "swift", "hunter", "frenzy"];

/** One campaign arena, rebuilt deterministically from its seed. */
export interface SnakesIoLevelDef {
  name: string;
  seed: number;
  /** Number of 2-5 cell wall blocks. */
  walls: number;
  /** Number of starting orbs. */
  food: number;
  /** Segment length needed to win. */
  target: number;
  mod: ModId;
}

export interface Point {
  x: number;
  y: number;
}

export type WallRect = readonly [number, number, number, number];

export interface Spawn {
  gx: number;
  gy: number;
  x: number;
  y: number;
  ang: number;
}

export interface FoodOrb {
  x: number;
  y: number;
  /** 1 = yellow (+2 segments), 2 = orange (+3 segments). */
  v: number;
  r: number;
}

/** Fully materialised arena. Runtime only; level data stays serialisable. */
export interface Arena {
  seed: number;
  walls: WallRect[];
  spawns: Spawn[];
  foods: FoodOrb[];
  /** True when generation gave up and used the guaranteed-open fallback. */
  fallback: boolean;
}

interface GridRect {
  gx: number;
  gy: number;
  w: number;
  h: number;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Wraps an angle into (-PI, PI]. */
export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Segments currently owned by a snake (legacy segs()). */
export function segs(snake: Pick<ArenaSnake, "len">): number {
  return Math.floor(snake.len / SEG);
}

export function inWall(walls: readonly WallRect[], x: number, y: number, pad: number): boolean {
  for (const r of walls) {
    if (x > r[0] - pad && x < r[0] + r[2] + pad && y > r[1] - pad && y < r[1] + r[3] + pad) return true;
  }
  return false;
}

/* ------------------------------- generation ------------------------------- */

/**
 * Builds one arena from a seed. Ported line-for-line from the legacy
 * generateLevel(): random wall blocks with breathing room, flood-fill
 * connectivity, four spawns with a clear runway, and orbs away from spawns.
 */
export function generateLevel(
  seed: number,
  levelNum = 1,
  wallCount?: number,
  foodCount?: number,
): Arena {
  const rnd = mulberry32(seed);
  const ri = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const wantWalls = wallCount == null ? Math.min(1 + levelNum, 8) : Math.max(0, Math.min(wallCount, 10));
  const wantFoods = foodCount == null ? FOOD_COUNT : Math.max(6, Math.min(40, foodCount | 0));

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const rects: GridRect[] = [];
    let ok = true;
    for (let i = 0; i < wantWalls; i += 1) {
      let placed = false;
      for (let t = 0; t < 60; t += 1) {
        const w = ri(2, 5);
        const h = ri(2, 5);
        const gx = ri(3, GRID_N - 3 - w);
        const gy = ri(3, GRID_N - 3 - h);
        let bad = false;
        for (const r of rects) {
          if (gx < r.gx + r.w + 3 && r.gx < gx + w + 3 && gy < r.gy + r.h + 3 && r.gy < gy + h + 3) {
            bad = true;
            break;
          }
        }
        if (!bad) {
          rects.push({ gx, gy, w, h });
          placed = true;
          break;
        }
      }
      if (!placed) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    const blocked = new Uint8Array(GRID_N * GRID_N);
    for (const r of rects) {
      for (let y = r.gy; y < r.gy + r.h; y += 1) {
        for (let x = r.gx; x < r.gx + r.w; x += 1) blocked[y * GRID_N + x] = 1;
      }
    }

    const free: number[] = [];
    for (let i = 0; i < GRID_N * GRID_N; i += 1) if (!blocked[i]) free.push(i);
    const seen = new Uint8Array(GRID_N * GRID_N);
    const start = free[0] ?? 0;
    const stack = [start];
    seen[start] = 1;
    let count = 1;
    while (stack.length > 0) {
      const c = stack.pop() ?? 0;
      const cx = c % GRID_N;
      const cy = (c / GRID_N) | 0;
      const nb: ReadonlyArray<readonly [number, number]> = [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1],
      ];
      for (const [nx, ny] of nb) {
        if (nx < 0 || ny < 0 || nx >= GRID_N || ny >= GRID_N) continue;
        const ni = ny * GRID_N + nx;
        if (!blocked[ni] && !seen[ni]) {
          seen[ni] = 1;
          count += 1;
          stack.push(ni);
        }
      }
    }
    if (count !== free.length || free.length < GRID_N * GRID_N * 0.55) continue;

    const clear = (x: number, y: number, k: number): boolean => {
      if (x < k || y < k || x > GRID_N - 1 - k || y > GRID_N - 1 - k) return false;
      for (let dy = -k; dy <= k; dy += 1) {
        for (let dx = -k; dx <= k; dx += 1) {
          if (blocked[(y + dy) * GRID_N + (x + dx)]) return false;
        }
      }
      return true;
    };

    const mutual = 9 - Math.floor(attempt / 10);
    const cands: Array<[number, number]> = [];
    for (let y = 0; y < GRID_N; y += 1) {
      for (let x = 0; x < GRID_N; x += 1) if (clear(x, y, 2)) cands.push([x, y]);
    }
    shuffleInPlace(cands, rnd);
    const spawns: Spawn[] = [];
    for (const [x, y] of cands) {
      if (spawns.some((s) => Math.hypot(x - s.gx, y - s.gy) < mutual)) continue;
      const px = x * GRID_CELL + GRID_CELL / 2;
      const py = y * GRID_CELL + GRID_CELL / 2;
      const base = Math.atan2(WORLD_H / 2 - py, WORLD_W / 2 - px);
      let ang: number | null = null;
      for (const off of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const a = base + off;
        let good = true;
        for (let t = 0; t <= 72; t += 4) {
          const bx = px - Math.cos(a) * t;
          const by = py - Math.sin(a) * t;
          if (bx < 14 || bx > WORLD_W - 14 || by < 14 || by > WORLD_H - 14) {
            good = false;
            break;
          }
          if (
            rects.some(
              (r) =>
                bx > r.gx * GRID_CELL - 8 &&
                bx < (r.gx + r.w) * GRID_CELL + 8 &&
                by > r.gy * GRID_CELL - 8 &&
                by < (r.gy + r.h) * GRID_CELL + 8,
            )
          ) {
            good = false;
            break;
          }
        }
        if (good) {
          ang = a;
          break;
        }
      }
      if (ang == null) continue;
      spawns.push({ gx: x, gy: y, x: px, y: py, ang });
      if (spawns.length === 4) break;
    }
    if (spawns.length < 4) continue;

    const fc: Array<[number, number]> = [];
    for (let y = 0; y < GRID_N; y += 1) {
      for (let x = 0; x < GRID_N; x += 1) if (clear(x, y, 1)) fc.push([x, y]);
    }
    shuffleInPlace(fc, rnd);
    const foods: FoodOrb[] = [];
    for (const [x, y] of fc) {
      if (spawns.some((s) => Math.hypot(x - s.gx, y - s.gy) < 3.5)) continue;
      foods.push({ x: x * GRID_CELL + GRID_CELL / 2, y: y * GRID_CELL + GRID_CELL / 2, v: 1, r: 4.5 });
      if (foods.length === wantFoods) break;
    }
    if (foods.length < wantFoods) continue;

    return {
      seed,
      walls: rects.map((r) => [r.gx * GRID_CELL, r.gy * GRID_CELL, r.w * GRID_CELL, r.h * GRID_CELL]),
      spawns,
      foods,
      fallback: false,
    };
  }

  // Guaranteed-playable fallback: an open arena with four corner spawns.
  const spawns: Spawn[] = [
    { gx: 7, gy: 22, x: 150, y: 450, ang: -Math.PI / 4 },
    { gx: 22, gy: 7, x: 450, y: 150, ang: (3 * Math.PI) / 4 },
    { gx: 7, gy: 7, x: 150, y: 150, ang: Math.PI / 4 },
    { gx: 22, gy: 22, x: 450, y: 450, ang: (-3 * Math.PI) / 4 },
  ];
  const foods: FoodOrb[] = [];
  for (let i = 0; i < wantFoods; i += 1) {
    foods.push({ x: 40 + rnd() * (WORLD_W - 80), y: 40 + rnd() * (WORLD_H - 80), v: 1, r: 4.5 });
  }
  return { seed, walls: [], spawns, foods, fallback: true };
}

/**
 * Campaign arena: the level seed first, then legacy retry offsets as a safety
 * net when a seed does not produce a valid arena.
 */
export function arenaFor(def: SnakesIoLevelDef, levelNum = 1): Arena {
  for (let k = 0; k < 8; k += 1) {
    const lv = generateLevel((def.seed + k * 0x9e3779b9) >>> 0, levelNum, def.walls, def.food);
    if (!lv.fallback) return lv;
  }
  return generateLevel(def.seed, levelNum, def.walls, def.food);
}

/* -------------------------------- entities -------------------------------- */

export type SnakeMode = "food" | "hunt";

export interface ArenaSnake {
  id: number;
  name: string;
  color: string;
  ai: boolean;
  x: number;
  y: number;
  ang: number;
  speed: number;
  turnRate: number;
  /** Total length in path units. Segments = floor(len / SEG). */
  len: number;
  path: Point[];
  alive: boolean;
  /** Seconds to wait before moving (turn order stagger). */
  wait: number;
  boost: boolean;
  boostT: number;
  aiBoost: boolean;
  mode: SnakeMode;
  modeT: number;
  prey: number | null;
  score: number;
}

export interface SnakeArchetype {
  name: string;
  color: string;
  ai: boolean;
}

/** Seat 0 is the player; the rest are the legacy bot roster. */
export const ARCHETYPES: readonly SnakeArchetype[] = [
  { name: "You", color: "#10b981", ai: false },
  { name: "Violet", color: "#8b5cf6", ai: true },
  { name: "Azure", color: "#0ea5e9", ai: true },
  { name: "Rose", color: "#f43f5e", ai: true },
];

export const PLAYER_SEAT = 0;

const FALLBACK_SPAWN: Spawn = { gx: 7, gy: 22, x: 150, y: 450, ang: -Math.PI / 4 };

export function makeSnake(
  id: number,
  def: SnakeArchetype,
  spawn: Spawn,
  levelNum: number,
  mod: ModProfile = MODS.normal,
): ArenaSnake {
  const level = Math.min(levelNum, 8);
  const snake: ArenaSnake = {
    id,
    name: def.name,
    color: def.color,
    ai: def.ai,
    x: spawn.x,
    y: spawn.y,
    ang: spawn.ang,
    speed: def.ai ? (96 + level * 2.5) * mod.speed : 106,
    turnRate: def.ai ? (3.0 + level * 0.06) * mod.turn : 3.9,
    len: START_SEGS * SEG,
    path: [],
    alive: true,
    wait: 0,
    boost: false,
    boostT: 0,
    aiBoost: false,
    mode: "food",
    modeT: 1,
    prey: null,
    score: 0,
  };
  const need = Math.floor(snake.len / SEG) + 1;
  for (let i = 0; i < need; i += 1) {
    snake.path.push({
      x: spawn.x - Math.cos(spawn.ang) * SEG * i,
      y: spawn.y - Math.sin(spawn.ang) * SEG * i,
    });
  }
  return snake;
}

export interface MatchState {
  seed: number;
  level: number;
  target: number;
  status: "running" | "over";
  winner: number | null;
  reason: string;
  huntChance: number;
  walls: WallRect[];
  foods: FoodOrb[];
  snakes: ArenaSnake[];
  rng: () => number;
  /** Survival endless: no target win, the run ends only when the player dies. */
  survival: boolean;
  /** Survival difficulty tier (1+); raises bot speed, turning and aggression. */
  tier: number;
  /** Spawn points kept for respawning bots between survival waves. */
  spawns: Spawn[];
}

export interface MatchOptions {
  /** Extra seed mixed into the runtime RNG (default 0: fully deterministic). */
  runSeed?: number;
  playerName?: string;
  /** Survival endless rules: no target win, only the player's death ends it. */
  survival?: boolean;
  /** Starting survival difficulty tier (default 1). */
  tier?: number;
}

/** Builds a fresh four-snake match for a campaign arena. */
export function createMatch(level: SnakesIoLevelDef, levelNum = 1, options: MatchOptions = {}): MatchState {
  const arena = arenaFor(level, levelNum);
  const mod = MODS[level.mod] ?? MODS.normal;
  const survival = options.survival === true;
  const tier = Math.max(1, Math.floor(options.tier ?? 1));
  const rng = mulberry32((arena.seed ^ 0x9e3779b9 ^ (options.runSeed ?? 0)) >>> 0);
  const spotOrder = shuffleInPlace([0, 1, 2, 3], rng);
  const order = shuffleInPlace([0, 1, 2, 3], rng);

  const defs: SnakeArchetype[] = ARCHETYPES.map((entry, index) =>
    index === 0 && options.playerName ? { ...entry, name: options.playerName } : entry,
  );
  const snakes = defs.map((def, index) => {
    const spot = spotOrder[index] ?? index;
    const spawn = arena.spawns[spot] ?? FALLBACK_SPAWN;
    const snake = makeSnake(index, def, spawn, levelNum, mod);
    snake.wait = order.indexOf(index) * 0.45;
    return snake;
  });

  const state: MatchState = {
    seed: arena.seed,
    level: levelNum,
    target: level.target,
    status: "running",
    winner: null,
    reason: "",
    huntChance: Math.min(0.85, mod.hunt + Math.min(0.12, levelNum * 0.0012)),
    walls: arena.walls.map((r) => [...r] as const),
    foods: arena.foods.map((f) => ({ ...f })),
    snakes,
    rng,
    survival,
    tier,
    spawns: arena.spawns.map((spawn) => ({ ...spawn })),
  };
  if (survival) tuneBots(state, tier, mod);
  return state;
}

/* --------------------------------- rules ---------------------------------- */

export interface MatchInput {
  /** -1 left, 0 straight, 1 right. */
  steer: number;
  boost: boolean;
  /** Aim angle in radians (pointer steering); used only when steer is 0. */
  aim: number | null;
}

export const NEUTRAL_INPUT: MatchInput = { steer: 0, boost: false, aim: null };

export interface CheatFlags {
  god?: boolean;
  magnet?: boolean;
  slow?: boolean;
  freeBoost?: boolean;
}

export function turnToward(snake: ArenaSnake, want: number, dt: number): void {
  const delta = wrapAngle(want - snake.ang);
  snake.ang += clamp(delta, -snake.turnRate * dt, snake.turnRate * dt);
}

/** Nearest-safe probe used by the bot brain (legacy dangerAt). */
export function dangerAt(state: MatchState, self: ArenaSnake, x: number, y: number): boolean {
  const margin = WALL_INSET + 18;
  if (x < margin || x > WORLD_W - margin || y < margin || y > WORLD_H - margin) return true;
  if (inWall(state.walls, x, y, 14)) return true;
  for (const other of state.snakes) {
    if (other === self || !other.alive) continue;
    for (const p of other.path) {
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy < 26 * 26) return true;
    }
  }
  return false;
}

/** Bot brain: food/hunt mode switching plus an obstacle probe (legacy aiSteer). */
export function aiSteer(state: MatchState, snake: ArenaSnake, dt: number): void {
  snake.modeT -= dt;
  if (snake.modeT <= 0) {
    let prey: ArenaSnake | null = null;
    let bestD = 240 * 240;
    for (const other of state.snakes) {
      if (other === snake || !other.alive) continue;
      const dx = other.x - snake.x;
      const dy = other.y - snake.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        prey = other;
      }
    }
    if (prey && segs(snake) > 20 && state.rng() < state.huntChance) {
      snake.mode = "hunt";
      snake.modeT = 2.4;
      snake.prey = prey.id;
    } else {
      snake.mode = "food";
      snake.modeT = 2 + state.rng() * 2;
      snake.prey = null;
    }
  }

  let tx = WORLD_W / 2;
  let ty = WORLD_H / 2;
  const prey = snake.prey == null ? null : state.snakes[snake.prey] ?? null;
  if (snake.mode === "hunt" && prey && prey.alive) {
    tx = clamp(prey.x + Math.cos(prey.ang) * 85, 40, WORLD_W - 40);
    ty = clamp(prey.y + Math.sin(prey.ang) * 85, 40, WORLD_H - 40);
  } else {
    let best: FoodOrb | null = null;
    let bestD = Infinity;
    for (const food of state.foods) {
      const dx = food.x - snake.x;
      const dy = food.y - snake.y;
      const d2 = dx * dx + dy * dy - food.v * 500;
      if (d2 < bestD) {
        bestD = d2;
        best = food;
      }
    }
    if (best) {
      tx = best.x;
      ty = best.y;
    }
  }

  const want = Math.atan2(ty - snake.y, tx - snake.x);
  let chosen: number | null = null;
  let bestScore = Infinity;
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
    const a = snake.ang + off;
    if (dangerAt(state, snake, snake.x + Math.cos(a) * 46, snake.y + Math.sin(a) * 46)) continue;
    if (dangerAt(state, snake, snake.x + Math.cos(a) * 24, snake.y + Math.sin(a) * 24)) continue;
    const score = Math.abs(wrapAngle(a - want));
    if (score < bestScore) {
      bestScore = score;
      chosen = a;
    }
  }
  if (chosen == null) chosen = snake.ang + Math.PI;
  turnToward(snake, chosen, dt);
  snake.aiBoost =
    snake.mode === "hunt" &&
    prey !== null &&
    prey.alive &&
    segs(snake) > 26 &&
    Math.hypot(prey.x - snake.x, prey.y - snake.y) < 170;
}

/** Places one replacement yellow orb in a free spot (legacy spawnFood). */
export function spawnFood(state: MatchState): void {
  let x = 0;
  let y = 0;
  for (let t = 0; t < 40; t += 1) {
    x = WALL_INSET + 26 + state.rng() * (WORLD_W - 2 * WALL_INSET - 52);
    y = WALL_INSET + 26 + state.rng() * (WORLD_H - 2 * WALL_INSET - 52);
    if (inWall(state.walls, x, y, 12)) continue;
    if (state.snakes.some((s) => s.alive && Math.hypot(s.x - x, s.y - y) < 46)) continue;
    break;
  }
  state.foods.push({ x, y, v: 1, r: 4.5 });
}

function eatFood(state: MatchState, snake: ArenaSnake): void {
  for (let i = state.foods.length - 1; i >= 0; i -= 1) {
    const food = state.foods[i];
    if (!food) continue;
    const dx = snake.x - food.x;
    const dy = snake.y - food.y;
    const rr = HEAD_R + food.r + EAT_PAD;
    if (dx * dx + dy * dy >= rr * rr) continue;
    snake.len += (food.v === 2 ? 3 : 2) * SEG;
    snake.score += food.v === 2 ? 15 : 10;
    state.foods.splice(i, 1);
    if (food.v === 1) spawnFood(state);
  }
}

/** Marks a snake dead and scatters orange orbs along its body (legacy killSnake). */
export function killSnake(state: MatchState, snake: ArenaSnake): void {
  if (!snake.alive) return;
  snake.alive = false;
  let dropped = 0;
  for (let i = 8; i < snake.path.length && dropped < 14; i += 3) {
    const p = snake.path[i];
    if (!p || inWall(state.walls, p.x, p.y, 8)) continue;
    state.foods.push({
      x: clamp(p.x, WALL_INSET + 14, WORLD_W - WALL_INSET - 14),
      y: clamp(p.y, WALL_INSET + 14, WORLD_H - WALL_INSET - 14),
      v: 2,
      r: 4,
    });
    dropped += 1;
  }
}

/** Head vs walls and rival bodies; your own body is safe (legacy rules). */
export function checkCollisions(state: MatchState, cheats: CheatFlags = {}): void {
  const min = WALL_INSET + HEAD_R;
  const maxX = WORLD_W - WALL_INSET - HEAD_R;
  const maxY = WORLD_H - WALL_INSET - HEAD_R;

  for (const snake of state.snakes) {
    if (!snake.alive || snake.wait > 0) continue;
    if (!snake.ai && cheats.god === true) continue;
    let dead = snake.x < min || snake.x > maxX || snake.y < min || snake.y > maxY;
    if (!dead && inWall(state.walls, snake.x, snake.y, HEAD_R - 1)) dead = true;
    if (!dead) {
      outer: for (const other of state.snakes) {
        if (other === snake || !other.alive) continue;
        for (const p of other.path) {
          const dx = snake.x - p.x;
          const dy = snake.y - p.y;
          if (dx * dx + dy * dy < 12.2 * 12.2) {
            dead = true;
            break outer;
          }
        }
      }
    }
    if (dead) killSnake(state, snake);
  }
}

function finishMatch(state: MatchState, winner: ArenaSnake | null, reason: string): void {
  if (state.status !== "running") return;
  state.status = "over";
  state.winner = winner ? winner.id : null;
  state.reason = reason;
}

/** Win/lose conditions: player target length, all humans dead, last alive. */
export function checkEnd(state: MatchState): void {
  if (state.status !== "running") return;
  if (state.survival) {
    /* Survival: no target win and waves keep coming; only the player's death ends it. */
    const human = state.snakes.find((s) => !s.ai);
    if (human && human.alive) return;
    const alive = state.snakes.filter((s) => s.alive);
    finishMatch(state, alive[0] ?? null, "You were eliminated.");
    return;
  }
  const champ = state.snakes.find((s) => s.alive && segs(s) >= state.target && !s.ai);
  if (champ) {
    finishMatch(state, champ, `${champ.name} reached length ${state.target}.`);
    return;
  }
  const alive = state.snakes.filter((s) => s.alive);
  const humans = state.snakes.filter((s) => !s.ai);
  if (humans.every((human) => !human.alive)) {
    finishMatch(state, alive[0] ?? null, alive.length > 0 ? "All players were eliminated." : "Every snake was eliminated.");
    return;
  }
  if (alive.length <= 1) {
    finishMatch(state, alive[0] ?? null, "Last snake standing.");
  }
}

/**
 * Survival difficulty for a tier: bots speed up, turn harder and hunt more
 * as the tier rises. Deterministic (no RNG), so a run stays reproducible.
 */
export function tuneBots(state: MatchState, tier: number, mod: ModProfile = MODS.normal): void {
  const t = Math.max(1, Math.floor(tier));
  state.tier = t;
  state.huntChance = Math.min(0.9, mod.hunt * 0.6 + Math.min(0.45, t * 0.02));
  const speed = Math.min(150, (96 + 2.5) * mod.speed * (1 + (t - 1) * 0.02));
  const turn = Math.min(5.2, (3.0 + 0.06) * mod.turn * (1 + (t - 1) * 0.015));
  for (const snake of state.snakes) {
    if (!snake.ai) continue;
    snake.speed = speed;
    snake.turnRate = turn;
  }
}

/** Revives every dead bot at a spawn for the next survival wave. */
export function respawnBots(state: MatchState, tier: number, mod: ModProfile = MODS.normal): number {
  const dead = state.snakes.filter((snake) => snake.ai && !snake.alive);
  if (dead.length === 0) return 0;
  const player = state.snakes[PLAYER_SEAT];
  const spots = [...state.spawns].sort((a, b) => {
    const da = player ? (a.x - player.x) ** 2 + (a.y - player.y) ** 2 : 0;
    const db = player ? (b.x - player.x) ** 2 + (b.y - player.y) ** 2 : 0;
    return db - da;
  });
  dead.forEach((snake, index) => {
    const spawn = spots[index % Math.max(1, spots.length)] ?? FALLBACK_SPAWN;
    Object.assign(
      snake,
      makeSnake(snake.id, { name: snake.name, color: snake.color, ai: true }, spawn, 100 + tier, mod),
    );
    snake.wait = index * 0.45;
  });
  tuneBots(state, tier, mod);
  return dead.length;
}

/**
 * Advances the match by dt seconds. Ported from the legacy update(): forward
 * motion only, boost burns length, orbs grow, then collisions and end check.
 */
export function stepMatch(
  state: MatchState,
  dt: number,
  input: MatchInput = NEUTRAL_INPUT,
  cheats: CheatFlags = {},
): void {
  if (state.status !== "running" || dt <= 0) return;

  for (const snake of state.snakes) {
    if (!snake.alive) continue;
    if (snake.wait > 0) {
      snake.wait = Math.max(0, snake.wait - dt);
      continue;
    }

    let boost = false;
    if (snake.ai) {
      aiSteer(state, snake, dt);
      boost = snake.aiBoost;
    } else {
      if (input.steer !== 0) snake.ang += clamp(input.steer, -1, 1) * snake.turnRate * dt;
      else if (input.aim != null) turnToward(snake, input.aim, dt);
      boost = input.boost;
    }

    snake.boost = boost && segs(snake) > MIN_SEG;
    const slow = snake.ai && cheats.slow === true ? 0.55 : 1;
    const speed = snake.speed * slow * (snake.boost ? 1.6 : 1);
    snake.x += Math.cos(snake.ang) * speed * dt;
    snake.y += Math.sin(snake.ang) * speed * dt;
    if (!snake.ai && cheats.god === true) {
      snake.x = clamp(snake.x, WALL_INSET + HEAD_R, WORLD_W - WALL_INSET - HEAD_R);
      snake.y = clamp(snake.y, WALL_INSET + HEAD_R, WORLD_H - WALL_INSET - HEAD_R);
    }

    const head = snake.path[0];
    if (!head || (snake.x - head.x) ** 2 + (snake.y - head.y) ** 2 >= SEG * SEG) {
      snake.path.unshift({ x: snake.x, y: snake.y });
    }

    if (snake.boost && !(!snake.ai && cheats.freeBoost === true)) {
      snake.boostT += dt;
      if (snake.boostT >= 0.5) {
        snake.boostT = 0;
        if (segs(snake) > MIN_SEG) snake.len -= SEG;
      }
    } else {
      snake.boostT = 0;
    }

    const need = Math.floor(snake.len / SEG) + 1;
    while (snake.path.length > need) snake.path.pop();
    eatFood(state, snake);
  }

  const player = state.snakes[PLAYER_SEAT];
  if (cheats.magnet === true && player && player.alive) {
    for (const food of state.foods) {
      const dx = player.x - food.x;
      const dy = player.y - food.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 1 && distance < 120) {
        const nx = food.x + (dx / distance) * 170 * dt;
        const ny = food.y + (dy / distance) * 170 * dt;
        if (!inWall(state.walls, nx, ny, 6)) {
          food.x = nx;
          food.y = ny;
        }
      }
    }
  }

  checkCollisions(state, cheats);
  checkEnd(state);
}

/* ----------------------------- level checks ------------------------------ */

/** Structural problems with one level definition (empty array = valid). */
export function levelProblems(level: SnakesIoLevelDef): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push(`Seed ${level.seed} must be a 32-bit unsigned integer.`);
  }
  if (!Number.isInteger(level.walls) || level.walls < 0 || level.walls > 10) {
    problems.push(`Wall count ${level.walls} must be an integer between 0 and 10.`);
  }
  if (!Number.isInteger(level.food) || level.food < 6 || level.food > 40) {
    problems.push(`Food count ${level.food} must be an integer between 6 and 40.`);
  }
  if (!Number.isInteger(level.target) || level.target < 10 || level.target > 200) {
    problems.push(`Target ${level.target} must be an integer between 10 and 200 segments.`);
  }
  if (!(level.mod in MODS)) problems.push(`Unknown modifier "${String(level.mod)}".`);
  return problems;
}

/**
 * A level is playable when its arena generates deterministically without the
 * fallback and has four spawns plus orbs to eat. Arcade arenas have no single
 * solution to count.
 */
export function isLevelPlayable(level: SnakesIoLevelDef): boolean {
  if (levelProblems(level).length > 0) return false;
  const arena = arenaFor(level);
  return !arena.fallback && arena.spawns.length === 4 && arena.foods.length > 0;
}
