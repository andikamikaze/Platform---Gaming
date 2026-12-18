/*
 * Pure Flappy Bird rules: bird physics, endless pipe pairs, collisions,
 * scoring and the difficulty curve. No Phaser, no DOM - the scene, the
 * campaign validator and the unit tests share this file.
 *
 * The world is a portrait arcade screen (360x640 logical units). Distances are
 * logical pixels; the scene projects them onto the canvas.
 */

/* ------------------------------- constants ------------------------------- */

export const WORLD_W = 360;
export const WORLD_H = 640;
export const GROUND_H = 72;
/** Bottom of the playable sky (the ground starts here). */
export const SKY_H = WORLD_H - GROUND_H;

export const BIRD_X = 108;
/** Visual radius of the bird; the collision radius is HITBOX times this. */
export const BIRD_R = 9;
export const HITBOX = 0.8;

export const GRAVITY = 1400;
export const FLAP_VY = -420;
export const MAX_FALL = 700;

export const PIPE_W = 52;
export const CAP_H = 16;
export const CAP_OVER = 4;

export const BASE_SPEED = 160;
export const BASE_GAP = 150;
export const BASE_SPACING = 220;
export const BASE_SHIFT = 120;

/** Fixed simulation step (seconds). */
export const STEP = 1 / 60;
/** Beats before the result window opens, so the fall and flash are seen. */
export const DEATH_DELAY = 0.55;
export const CLEAR_DELAY = 0.3;

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

/* ------------------------------- seeded RNG ------------------------------ */

export type Random = () => number;

/** mulberry32, the project-wide deterministic RNG. */
export function createSeededRandom(seed: number): Random {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Serializable RNG state used by the live match. */
export interface Rng {
  state: number;
}

export function createRng(seed: number): Rng {
  return { state: seed >>> 0 };
}

export function nextRandom(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* --------------------------------- types --------------------------------- */

export type FlapMode = "campaign" | "endless";
export type FlapPhase = "ready" | "play" | "over" | "clear";
export type Tilt = "up" | "level" | "dive";
export type Medal = "gold" | "silver" | "bronze";

export interface FlapLevelConfig {
  /** Vertical opening between the pipe pairs. */
  gap: number;
  /** Horizontal scroll speed. */
  speed: number;
  /** Horizontal distance between pipe pairs. */
  spacing: number;
  /** Maximum gap-centre move from one pipe to the next. */
  shift: number;
}

export interface FlapLevelData extends FlapLevelConfig {
  id: number;
  name: string;
  /** Pipes to pass before the level clears. */
  target: number;
  seed: number;
}

export interface Bird {
  y: number;
  vy: number;
  alive: boolean;
  tilt: Tilt;
  /** 0 wing up, 1 mid, 2 down. */
  wing: number;
  /** Remaining time in the flap animation. */
  wingT: number;
}

export interface PipePair {
  id: number;
  x: number;
  gapY: number;
  gap: number;
  scored: boolean;
}

export interface FlapCheats {
  god: boolean;
  slow: boolean;
  wide: boolean;
}

export function defaultCheats(): FlapCheats {
  return { god: false, slow: false, wide: false };
}

export function anyCheats(cheats: FlapCheats): boolean {
  return cheats.god || cheats.slow || cheats.wide;
}

export interface FlapMatch {
  mode: FlapMode;
  phase: FlapPhase;
  levelIndex: number;
  level: FlapLevelData;
  seed: number;
  rng: Rng;
  bird: Bird;
  pipes: PipePair[];
  /** Pipes passed in this run. */
  passed: number;
  /** Scrolled distance, drives the parallax and the ground pattern. */
  scroll: number;
  deadT: number;
  clearT: number;
  deathReason: string;
  cheated: boolean;
  cheats: FlapCheats;
  nextId: number;
}

export interface MatchOptions {
  levelIndex: number;
  level: FlapLevelData;
  mode: FlapMode;
  seed: number;
}

export function copyLevel(level: FlapLevelData): FlapLevelData {
  return {
    id: level.id,
    name: level.name,
    target: level.target,
    gap: level.gap,
    speed: level.speed,
    spacing: level.spacing,
    shift: level.shift,
    seed: level.seed,
  };
}

export function createMatch(options: MatchOptions): FlapMatch {
  return {
    mode: options.mode,
    phase: "ready",
    levelIndex: Math.max(1, Math.floor(options.levelIndex)),
    level: copyLevel(options.level),
    seed: options.seed >>> 0,
    rng: createRng(options.seed),
    bird: { y: SKY_H / 2, vy: 0, alive: true, tilt: "level", wing: 1, wingT: 0 },
    pipes: [],
    passed: 0,
    scroll: 0,
    deadT: 0,
    clearT: 0,
    deathReason: "",
    cheated: false,
    cheats: defaultCheats(),
    nextId: 1,
  };
}

/* ------------------------------- difficulty ------------------------------ */

/**
 * Endless difficulty bands from the PRD: base, +10% speed, +20% speed with a
 * 140 px gap, then +30%. The gap is baked into each pipe when it spawns so a
 * shrink never closes on a bird that is already inside the pair.
 */
export function endlessTuning(score: number, base: FlapLevelConfig): { speed: number; gap: number } {
  const band = score >= 50 ? 3 : score >= 25 ? 2 : score >= 10 ? 1 : 0;
  const speedMul = band === 0 ? 1 : band === 1 ? 1.1 : band === 2 ? 1.2 : 1.3;
  return {
    speed: base.speed * speedMul,
    gap: band >= 2 ? Math.min(base.gap, 140) : base.gap,
  };
}

export function medalFor(score: number): Medal | null {
  if (score >= 50) return "gold";
  if (score >= 25) return "silver";
  if (score >= 10) return "bronze";
  return null;
}

/** Next medal threshold and name, for the result window. */
export function nextMedal(score: number): { at: number; medal: Medal } | null {
  if (score < 10) return { at: 10, medal: "bronze" };
  if (score < 25) return { at: 25, medal: "silver" };
  if (score < 50) return { at: 50, medal: "gold" };
  return null;
}

export function effectiveGap(pipe: PipePair, cheats: FlapCheats): number {
  return pipe.gap + (cheats.wide ? 40 : 0);
}

/* --------------------------------- physics -------------------------------- */

export function flap(st: FlapMatch): boolean {
  if (st.phase === "over" || st.phase === "clear" || !st.bird.alive) return false;
  if (st.phase === "ready") st.phase = "play";
  st.bird.vy = FLAP_VY;
  st.bird.wing = 0;
  st.bird.wingT = 0.14;
  return true;
}

function tiltFor(vy: number): Tilt {
  if (vy < -160) return "up";
  if (vy > 220) return "dive";
  return "level";
}

function wingFor(bird: Bird, dt: number): void {
  if (bird.wingT <= 0) {
    bird.wing = 1;
    return;
  }
  bird.wingT = Math.max(0, bird.wingT - dt);
  bird.wing = bird.wingT > 0.09 ? 0 : bird.wingT > 0.04 ? 1 : 2;
}

function die(st: FlapMatch, reason: string): void {
  if (st.phase !== "play") return;
  st.phase = "over";
  st.bird.alive = false;
  st.deathReason = reason;
  st.deadT = 0;
}

/* -------------------------------- collision ------------------------------- */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function circleRect(cx: number, cy: number, radius: number, rect: Rect): boolean {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < radius * radius;
}

export interface PipeRects {
  top: Rect;
  topCap: Rect;
  bottom: Rect;
  bottomCap: Rect;
}

/** Shaft + cap hitboxes; the cap is wider, exactly like the drawn pipe. */
export function pipeRects(pipe: PipePair, gap: number): PipeRects {
  const gapTop = pipe.gapY - gap / 2;
  const gapBottom = pipe.gapY + gap / 2;
  const topBody = Math.max(0, gapTop - CAP_H);
  const bottomBody = Math.max(0, SKY_H - (gapBottom + CAP_H));
  return {
    top: { x: pipe.x, y: 0, w: PIPE_W, h: topBody },
    topCap: { x: pipe.x - CAP_OVER, y: gapTop - CAP_H, w: PIPE_W + CAP_OVER * 2, h: CAP_H },
    bottom: { x: pipe.x, y: gapBottom + CAP_H, w: PIPE_W, h: bottomBody },
    bottomCap: { x: pipe.x - CAP_OVER, y: gapBottom, w: PIPE_W + CAP_OVER * 2, h: CAP_H },
  };
}

function hitsPipe(st: FlapMatch, pipe: PipePair): boolean {
  const gap = effectiveGap(pipe, st.cheats);
  const rects = pipeRects(pipe, gap);
  const radius = BIRD_R * HITBOX;
  return (
    circleRect(BIRD_X, st.bird.y, radius, rects.top) ||
    circleRect(BIRD_X, st.bird.y, radius, rects.topCap) ||
    circleRect(BIRD_X, st.bird.y, radius, rects.bottom) ||
    circleRect(BIRD_X, st.bird.y, radius, rects.bottomCap)
  );
}

/* ---------------------------------- spawn --------------------------------- */

function gapCenterBounds(gap: number): { min: number; max: number } {
  const margin = 34;
  return {
    min: margin + gap / 2,
    max: SKY_H - margin - gap / 2,
  };
}

function spawnPipe(st: FlapMatch): void {
  const base = st.level;
  const tuning = st.mode === "endless" ? endlessTuning(st.passed, base) : base;
  const gap = clamp(tuning.gap + (st.cheats.wide ? 40 : 0), 110, SKY_H - 140);
  const { min, max } = gapCenterBounds(gap);
  const last = st.pipes[st.pipes.length - 1];
  const previous = last ? last.gapY : SKY_H / 2;
  const delta = (nextRandom(st.rng) * 2 - 1) * base.shift;
  const gapY = clamp(previous + delta, min, max);
  st.pipes.push({
    id: st.nextId++,
    x: last ? last.x + base.spacing : WORLD_W + 60,
    gapY,
    gap,
    scored: false,
  });
}

/* -------------------------------- simulation ------------------------------ */

/**
 * Advances the match one fixed step. Flaps arrive as their own edge call so an
 * accumulator running two steps never applies one tap twice.
 */
export function step(st: FlapMatch, dt: number): void {
  const delta = clamp(dt, 0, 0.1);
  if (delta <= 0) return;
  wingFor(st.bird, delta);

  if (st.phase === "over") {
    st.deadT += delta;
    st.bird.vy = Math.min(st.bird.vy + GRAVITY * delta, MAX_FALL);
    st.bird.y = Math.min(st.bird.y + st.bird.vy * delta, SKY_H - BIRD_R * HITBOX);
    st.bird.tilt = "dive";
    return;
  }

  if (st.phase === "clear") {
    st.clearT += delta;
    return;
  }

  if (st.phase === "ready") {
    st.bird.tilt = "level";
    return;
  }

  const base = st.level;
  const tuning = st.mode === "endless" ? endlessTuning(st.passed, base) : base;
  const speed = tuning.speed * (st.cheats.slow ? 0.55 : 1);
  st.scroll += speed * delta;

  for (const pipe of st.pipes) pipe.x -= speed * delta;
  while (st.pipes[0] && st.pipes[0].x < -PIPE_W - CAP_OVER - 8) st.pipes.shift();

  const last = st.pipes[st.pipes.length - 1];
  if (!last || last.x <= WORLD_W) spawnPipe(st);

  st.bird.vy = Math.min(st.bird.vy + GRAVITY * delta, MAX_FALL);
  st.bird.y += st.bird.vy * delta;
  st.bird.tilt = tiltFor(st.bird.vy);

  const radius = BIRD_R * HITBOX;
  if (st.bird.y - radius <= 0) {
    if (st.cheats.god) {
      st.bird.y = radius;
      st.bird.vy = Math.max(0, st.bird.vy);
    } else {
      die(st, "ceiling");
      return;
    }
  }
  if (st.bird.y + radius >= SKY_H) {
    if (st.cheats.god) {
      st.bird.y = SKY_H - radius;
      st.bird.vy = Math.min(0, st.bird.vy);
    } else {
      die(st, "ground");
      return;
    }
  }

  if (!st.cheats.god) {
    for (const pipe of st.pipes) {
      if (hitsPipe(st, pipe)) {
        die(st, "pipe");
        return;
      }
    }
  }

  for (const pipe of st.pipes) {
    if (!pipe.scored && pipe.x + PIPE_W < BIRD_X) {
      pipe.scored = true;
      st.passed += 1;
    }
  }

  if (st.mode === "campaign" && st.passed >= st.level.target) {
    st.phase = "clear";
    st.clearT = 0;
  }
}
