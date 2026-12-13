/*
 * Pure Fruit Slice rules ported from Gaming/fruit-slice.js. No Phaser, no DOM:
 * reused by the scene, the session, the level campaign and the unit tests.
 *
 * The board keeps the legacy 560x520 coordinate space plus the same gravity,
 * toss, combo and bomb maths so the port plays like the original.
 */

export const BOARD_WIDTH = 560;
export const BOARD_HEIGHT = 520;
export const GRAVITY = 430;
export const START_LIVES = 3;
export const COMBO_WINDOW = 0.9;
export const COMBO_BONUS = 5;
export const SPAWN_MARGIN = 70;
export const FIRST_SPAWN_DELAY = 0.7;
export const TRAIL_SECONDS = 0.14;
export const TRAIL_MAX = 14;
export const HALF_LIFE_SECONDS = 0.65;
export const JUICE_LIFE_SECONDS = 0.55;
export const POP_LIFE_SECONDS = 0.8;
export const RING_LIFE_SECONDS = 0.35;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/* ------------------------------- fruit table ------------------------------- */

export const FRUIT_KINDS = ["apple", "orange", "melon"] as const;
export type FruitKind = (typeof FRUIT_KINDS)[number];
export type SliceKind = FruitKind | "bomb";

export interface FruitInfo {
  readonly radius: number;
  readonly points: number;
}

/** Legacy FRUITS table: radius and base points per fruit. */
export const FRUITS: Record<FruitKind, FruitInfo> = {
  apple: { radius: 20, points: 10 },
  orange: { radius: 18, points: 10 },
  melon: { radius: 26, points: 15 },
};

export const BOMB_RADIUS = 17;

export function isFruitKind(value: string): value is FruitKind {
  return (FRUIT_KINDS as readonly string[]).includes(value);
}

/** Level fields the rules need; levels.ts owns the campaign data. */
export interface FruitSliceRules {
  readonly target: number;
  readonly interval: number;
  readonly jitter: number;
  readonly burstMin: number;
  readonly burstMax: number;
  readonly bombChance: number;
  readonly bombDelay: number;
  readonly speed: number;
  readonly pool: readonly FruitKind[];
  readonly lives: number;
}

/* ----------------------------------- RNG ----------------------------------- */

/** Legacy LCG (Numerical Recipes constants), seeded per level. */
export function makeRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Legacy levelSeed: the same spawn sequence for the same level number. */
export function levelSeed(levelNumber: number): number {
  return (levelNumber * 1103515245 + 12345) >>> 0;
}

/* ------------------------------- toss physics ------------------------------ */

export function apexHeight(verticalSpeed: number): number {
  return (verticalSpeed * verticalSpeed) / (2 * GRAVITY);
}

export interface TossSpec {
  vx: number;
  vy: number;
  y: number;
}

/**
 * Legacy tossSpec: fruits leave from below the board with enough upward speed
 * to reach at least a third of the board height.
 */
export function tossSpec(rng: () => number, speedMultiplier: number): TossSpec {
  let vy = 0;
  do {
    vy = -(540 + rng() * 130) * speedMultiplier;
  } while (apexHeight(vy) < 300 * speedMultiplier * speedMultiplier);
  const vx = (rng() < 0.5 ? -1 : 1) * (30 + rng() * 100) * speedMultiplier;
  return { vx, vy, y: BOARD_HEIGHT + 30 };
}

/* -------------------------------- run state -------------------------------- */

export interface SliceItem {
  id: number;
  kind: SliceKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  points: number;
  angle: number;
  spin: number;
}

export type RunStatus = "playing" | "cleared" | "failed";

export interface RunState {
  levelIndex: number;
  target: number;
  score: number;
  lives: number;
  combo: number;
  comboT: number;
  elapsed: number;
  spawnT: number;
  items: SliceItem[];
  nextId: number;
  status: RunStatus;
  reason: string;
}

/** Builds a fresh run exactly like the legacy `freshState("playing", n)`. */
export function createRun(level: FruitSliceRules, levelIndex: number): RunState {
  return {
    levelIndex,
    target: level.target,
    score: 0,
    lives: level.lives,
    combo: 0,
    comboT: 9,
    elapsed: 0,
    spawnT: FIRST_SPAWN_DELAY,
    items: [],
    nextId: 1,
    status: "playing",
    reason: "",
  };
}

export interface SpawnOptions {
  /** No bombs cheat. */
  noBomb?: boolean;
  /** Infinite-lives cheat: misses and bombs never cost a life. */
  shield?: boolean;
}

/** Spawns one fruit or bomb with the legacy RNG call order. */
export function spawnItem(
  run: RunState,
  level: FruitSliceRules,
  rng: () => number,
  options: SpawnOptions = {},
): SliceItem {
  const isBomb = !options.noBomb && run.elapsed > level.bombDelay && rng() < level.bombChance;
  const spec = tossSpec(rng, level.speed);
  const pool = level.pool.length > 0 ? level.pool : FRUIT_KINDS;

  let kind: SliceKind;
  let radius: number;
  let points: number;
  if (isBomb) {
    kind = "bomb";
    radius = BOMB_RADIUS;
    points = 0;
  } else {
    const picked = pool[(rng() * pool.length) | 0] ?? "apple";
    kind = picked;
    radius = FRUITS[picked].radius;
    points = FRUITS[picked].points;
  }

  const item: SliceItem = {
    id: run.nextId,
    kind,
    x: SPAWN_MARGIN + rng() * (BOARD_WIDTH - SPAWN_MARGIN * 2),
    y: spec.y,
    vx: isBomb ? spec.vx * 0.5 : spec.vx,
    vy: isBomb ? spec.vy * 0.92 : spec.vy,
    radius,
    points,
    angle: rng() * 360,
    spin: (rng() - 0.5) * 240,
  };
  run.nextId += 1;
  run.items.push(item);
  return item;
}

export interface StepEvents {
  spawned: SliceItem[];
  missed: SliceItem[];
}

/**
 * Advances the run clock, spawns waves, integrates item motion and charges a
 * life for every fruit that falls off the bottom. Mutates `run`.
 */
export function stepRun(
  run: RunState,
  level: FruitSliceRules,
  dt: number,
  rng: () => number,
  options: SpawnOptions = {},
): StepEvents {
  const events: StepEvents = { spawned: [], missed: [] };
  if (run.status !== "playing") return events;

  run.elapsed += dt;
  run.comboT += dt;
  if (run.comboT > COMBO_WINDOW) run.combo = 0;

  run.spawnT -= dt;
  if (run.spawnT <= 0) {
    const min = Math.max(1, Math.trunc(level.burstMin));
    const max = Math.max(min, Math.trunc(level.burstMax));
    const count = min + ((rng() * (max - min + 1)) | 0);
    for (let index = 0; index < count; index += 1) {
      events.spawned.push(spawnItem(run, level, rng, options));
    }
    run.spawnT = Math.max(0.35, level.interval + rng() * level.jitter);
  }

  for (let index = run.items.length - 1; index >= 0; index -= 1) {
    const item = run.items[index];
    if (!item) continue;
    item.vy += GRAVITY * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.angle += item.spin * dt;
    if (item.x < item.radius && item.vx < 0) item.vx *= -0.92;
    if (item.x > BOARD_WIDTH - item.radius && item.vx > 0) item.vx *= -0.92;
    if (item.y > BOARD_HEIGHT + 60 && item.vy > 0) {
      run.items.splice(index, 1);
      if (item.kind === "bomb") continue;
      if (!options.shield) run.lives -= 1;
      events.missed.push(item);
      if (run.lives <= 0) {
        run.lives = 0;
        run.status = "failed";
        run.reason = "Out of lives";
        break;
      }
    }
  }

  return events;
}

/* --------------------------------- slicing --------------------------------- */

/** Squared distance from a point to a segment (legacy segDist2). */
export function segmentDistanceSquared(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const raw = lengthSquared > 0 ? ((cx - x1) * dx + (cy - y1) * dy) / lengthSquared : 0;
  const t = clamp(raw, 0, 1);
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export function segmentHitsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  radius: number,
): boolean {
  return segmentDistanceSquared(x1, y1, x2, y2, cx, cy) <= radius * radius;
}

export interface SliceOptions extends SpawnOptions {
  /** Wide blade cheat: 2.2x hit radius. */
  wide?: boolean;
  /** Double points cheat. */
  double?: boolean;
}

export interface SliceHit {
  /** Snapshot of the item that was removed from the run. */
  item: SliceItem;
  kind: SliceKind;
  points: number;
  combo: number;
  /** Bomb hit absorbed by the infinite-lives cheat. */
  shielded: boolean;
  dx: number;
  dy: number;
}

function applyHit(run: RunState, item: SliceItem, dx: number, dy: number, options: SliceOptions): SliceHit {
  if (item.kind === "bomb") {
    run.combo = 0;
    run.comboT = 9;
    const shielded = Boolean(options.shield);
    if (!shielded) run.lives -= 1;
    if (run.lives <= 0) {
      run.lives = 0;
      run.status = "failed";
      run.reason = "Out of lives";
    }
    return { item, kind: "bomb", points: 0, combo: 0, shielded, dx, dy };
  }

  run.combo = run.comboT <= COMBO_WINDOW ? run.combo + 1 : 1;
  run.comboT = 0;
  const points = item.points * (options.double ? 2 : 1) + (run.combo - 1) * COMBO_BONUS;
  run.score += points;
  if (run.score >= run.target) {
    run.status = "cleared";
    run.reason = "Target reached";
  }
  return { item, kind: item.kind, points, combo: run.combo, shielded: false, dx, dy };
}

/** Slices every item crossed by the segment, returning hit snapshots for FX. */
export function sliceSegment(
  run: RunState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  options: SliceOptions = {},
): SliceHit[] {
  const hits: SliceHit[] = [];
  if (run.status !== "playing") return hits;
  const wide = options.wide ? 2.2 : 1;
  for (let index = run.items.length - 1; index >= 0; index -= 1) {
    const item = run.items[index];
    if (!item) continue;
    if (!segmentHitsCircle(x1, y1, x2, y2, item.x, item.y, item.radius * wide)) continue;
    run.items.splice(index, 1);
    hits.push(applyHit(run, item, x2 - x1, y2 - y1, options));
    if (run.status !== "playing") break;
  }
  return hits;
}

/** Auto-slice cheat: cuts fruit near the apex of their toss. */
export function autoSlice(run: RunState, options: SliceOptions = {}): SliceHit[] {
  const hits: SliceHit[] = [];
  if (run.status !== "playing") return hits;
  for (let index = run.items.length - 1; index >= 0; index -= 1) {
    const item = run.items[index];
    if (!item || item.kind === "bomb") continue;
    if (!(item.vy > -30 && item.vy < 90 && item.y < BOARD_HEIGHT - 30)) continue;
    run.items.splice(index, 1);
    hits.push(applyHit(run, item, 1, 0, options));
    if (run.status !== "playing") break;
  }
  return hits;
}

/** Hint: the highest fruit currently on screen (bombs are never hinted). */
export function findHint(run: RunState): SliceItem | null {
  let best: SliceItem | null = null;
  for (const item of run.items) {
    if (item.kind === "bomb") continue;
    if (!best || item.y < best.y) best = item;
  }
  return best;
}
