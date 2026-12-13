/*
 * Pure Flight Simulator rules, ported from Gaming/flight-simulator.js.
 *
 * The legacy game is a side-scrolling flight: guide the plane up and down
 * through clouds and birds, cover the level's target distance before the time
 * limit runs out, then continue through 100 handcrafted levels and a
 * deterministic endless generator from 101+. This file keeps the legacy
 * constants, flight physics, obstacle spawner, reference bot and level
 * simulator. No Phaser, no DOM: the scene, the campaign validator and the
 * unit tests share it.
 */

/* ------------------------------- constants ------------------------------- */

export const ARENA_W = 960;
export const ARENA_H = 540;
/** Ground line in logical arena coordinates. */
export const GROUND_Y = 480;
export const PLANE_X = 150;
export const PLANE_MIN_Y = 40;
export const PLANE_MAX_Y = 460;
export const PLANE_HALF_W = 15;
export const PLANE_HALF_H = 8;
export const OBS_SIZE = 40;
export const OBS_INSET = 5;
export const BASE_SPEED = 5;
export const SPAWN_RATE = 0.015;
export const CAMPAIGN_TOTAL = 100;
export const MAX_LEVEL = 9999;

/** Legacy clampNum: clamps Number(v), treating NaN as 0 and keeping Infinity at the bound. */
export function clampNum(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, Number(v) || 0));
}

/* ----------------------------- seeded RNG ------------------------------- */

/** Legacy mulberry32: deterministic stream, never Math.random(). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ level shape ----------------------------- */

export interface FlightMods {
  /** Chance a spawned obstacle is a bird instead of a cloud (0-1). */
  bird: number;
  /** Minimum vertical gap between consecutive spawns (px). */
  gap: number;
  /** Constant vertical push (px per frame). */
  wind: number;
  /** Sinusoidal vertical push amplitude (px per frame). */
  gust: number;
}

export interface FlightTarget {
  distance: number;
}

/** One mission definition. Levels 1-100 are static; 101+ come from the generator. */
export interface FlightLevelDef {
  id: number;
  name: string;
  target: FlightTarget;
  timeLimitSec: number;
  traffic: number;
  speedMul: number;
  mods: FlightMods;
  note: string;
  endless?: boolean;
}

/* -------------------------------- physics -------------------------------- */

/** Legacy speedAt: scroll speed grows by 1 px per 1000 m, scaled by the level. */
export function speedAt(def: FlightLevelDef, distance: number): number {
  return (BASE_SPEED + Math.floor(distance / 1000)) * (def.speedMul || 1);
}

/** Legacy naturalTimeSec: seconds needed to cover `distance` at the base speed curve. */
export function naturalTimeSec(distance: number, speedMul = 1): number {
  const d = Math.max(0, Number(distance) || 0);
  return (1000 / (60 * speedMul)) * Math.log((BASE_SPEED + d / 1000) / BASE_SPEED);
}

/** Legacy windAt: constant wind plus a sinusoidal gust. */
export function windAt(def: FlightLevelDef, elapsed: number): number {
  const m = def.mods;
  return (Number(m.wind) || 0) + Math.sin(elapsed * 2.2) * (Number(m.gust) || 0);
}

/** Legacy fmtDist: "850 m", "5.2 km" or the infinity glyph. */
export function fmtDist(meters: number): string {
  const n = Number(meters);
  if (!Number.isFinite(n)) return "\u221e";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")} km`;
  return `${Math.round(n)} m`;
}

/* ------------------------------ run state -------------------------------- */

export type ObstacleType = "bird" | "cloud";

export interface Obstacle {
  x: number;
  y: number;
  width: number;
  height: number;
  type: ObstacleType;
}

export interface RunState {
  planeY: number;
  planeVelY: number;
  obstacles: Obstacle[];
  score: number;
  distance: number;
  gameOver: boolean;
  cleared: boolean;
  failReason: string;
  speed: number;
  elapsed: number;
  lastSpawnY: number | null;
}

export interface FlightInput {
  up?: boolean;
  down?: boolean;
}

export const NO_INPUT: FlightInput = {};

/** Legacy makeRunState: a fresh run at 270 px altitude. */
export function makeRunState(def: FlightLevelDef): RunState {
  return {
    planeY: 270,
    planeVelY: 0,
    obstacles: [],
    score: 0,
    distance: 0,
    gameOver: false,
    cleared: false,
    failReason: "",
    speed: speedAt(def, 0),
    elapsed: 0,
    lastSpawnY: null,
  };
}

/** Legacy planeHits: AABB overlap with a swept obstacle span for low FPS. */
export function planeHits(state: RunState, obs: Obstacle, prevX: number): boolean {
  const planeLeft = PLANE_X - PLANE_HALF_W;
  const planeRight = PLANE_X + PLANE_HALF_W;
  const planeTop = state.planeY - PLANE_HALF_H;
  const planeBottom = state.planeY + PLANE_HALF_H;
  const obsLeft = obs.x + OBS_INSET;
  const obsRight = Math.max(prevX, obs.x) + OBS_SIZE - OBS_INSET;
  const obsTop = obs.y + OBS_INSET;
  const obsBottom = obs.y + OBS_SIZE - OBS_INSET;
  return planeRight > obsLeft && planeLeft < obsRight && planeBottom > obsTop && planeTop < obsBottom;
}

/**
 * Legacy spawnTick: one spawn roll per frame, with a minimum horizontal
 * separation and a guaranteed flyable vertical gap between spawns.
 */
export function spawnTick(state: RunState, def: FlightLevelDef, dt: number, rng: () => number): void {
  const traffic = def.traffic || 1;
  const mods = def.mods;
  if (rng() >= SPAWN_RATE * traffic * dt) return;

  /* Minimum horizontal distance so two spawns never form a wall. */
  const last = state.obstacles[state.obstacles.length - 1];
  const minSep = Math.max(70, 130 / Math.sqrt(traffic));
  if (last && last.x > ARENA_W - minSep) return;

  /* Minimum vertical distance between consecutive spawns: always a gap. */
  const gap = clampNum(mods.gap === undefined ? 180 : mods.gap, 0, 300);
  let y = PLANE_MIN_Y + rng() * (PLANE_MAX_Y - OBS_SIZE - PLANE_MIN_Y);
  if (state.lastSpawnY !== null && Math.abs(y - state.lastSpawnY) < gap) {
    y = state.lastSpawnY + (y >= state.lastSpawnY ? gap : -gap);
    if (y < PLANE_MIN_Y || y > PLANE_MAX_Y - OBS_SIZE) {
      y =
        state.lastSpawnY > (PLANE_MIN_Y + PLANE_MAX_Y - OBS_SIZE) / 2
          ? state.lastSpawnY - gap
          : state.lastSpawnY + gap;
    }
    y = clampNum(y, PLANE_MIN_Y, PLANE_MAX_Y - OBS_SIZE);
  }
  state.lastSpawnY = y;

  const birdChance = clampNum(mods.bird === undefined ? 0.6 : mods.bird, 0, 1);
  state.obstacles.push({
    x: ARENA_W,
    y,
    width: OBS_SIZE,
    height: OBS_SIZE,
    type: rng() < birdChance ? "bird" : "cloud",
  });
}

/**
 * Legacy stepWorld: one frame of flight. `dt` is in 60 fps frame units (the
 * scene passes delta/16.67 clamped to 3, the validator passes 1).
 */
export function stepWorld(
  state: RunState,
  def: FlightLevelDef,
  dt: number,
  rng: () => number,
  input: FlightInput = {},
): RunState {
  if (!state || state.gameOver) return state;

  /* Plane motion: legacy feel plus the level's wind push. */
  if (input.up) state.planeVelY = -6;
  else if (input.down) state.planeVelY = 6;
  else state.planeVelY *= 0.9;
  state.planeY = clampNum(
    state.planeY + state.planeVelY * dt + windAt(def, state.elapsed) * dt,
    PLANE_MIN_Y,
    PLANE_MAX_Y,
  );

  /* Distance and score: speed rises with distance, scaled by the level. */
  state.distance += state.speed * dt;
  state.score = Math.floor(state.distance / 10);
  state.speed = speedAt(def, state.distance);
  state.elapsed += dt / 60;

  spawnTick(state, def, dt, rng);

  for (let i = state.obstacles.length - 1; i >= 0; i -= 1) {
    const obs = state.obstacles[i];
    if (!obs) continue;
    const prevX = obs.x;
    obs.x -= state.speed * dt;
    if (planeHits(state, obs, prevX)) {
      state.gameOver = true;
      state.failReason = "The plane hit an obstacle";
    }
    if (obs.x + obs.width < 0) state.obstacles.splice(i, 1);
  }

  const target = def.target.distance;
  if (!state.gameOver && Number.isFinite(target) && state.distance >= target) {
    state.cleared = true;
    state.gameOver = true;
  }

  if (!state.gameOver && Number.isFinite(def.timeLimitSec) && state.elapsed >= def.timeLimitSec) {
    state.gameOver = true;
    state.failReason = "Time is up";
  }
  return state;
}

/* --------------------------- reference bot ------------------------------- */

/**
 * Legacy botInput: heuristic gap finder used only to validate level data.
 * Merges the forbidden spans of the nearest obstacles, then steers to the
 * closest safe gap (never across an obstacle).
 */
export function botInput(state: RunState, def: FlightLevelDef): FlightInput {
  void def;
  const speed = Math.max(1, state.speed);
  const horizon = Math.min(90, Math.max(18, ((ARENA_W - PLANE_X) / speed) * 0.7));
  const near: Array<{ t: number; top: number; bottom: number }> = [];
  for (const obs of state.obstacles) {
    if (obs.x + OBS_SIZE < PLANE_X - PLANE_HALF_W) continue; // already passed
    const t = Math.max(0, (obs.x - (PLANE_X + PLANE_HALF_W)) / speed);
    if (t > horizon) continue;
    near.push({ t, top: obs.y + OBS_INSET, bottom: obs.y + OBS_SIZE - OBS_INSET });
  }
  if (!near.length) return {};
  near.sort((a, b) => a.t - b.t);

  /* Merge forbidden spans (with the plane margin), then find free gaps. */
  const merged: Array<[number, number]> = [];
  for (const b of near.slice(0, 5)) {
    const lo = Math.max(PLANE_MIN_Y, b.top - 14);
    const hi = Math.min(PLANE_MAX_Y, b.bottom + 14);
    if (hi <= lo) continue;
    const last = merged[merged.length - 1];
    if (last && lo <= last[1] + 18) last[1] = Math.max(last[1], hi);
    else merged.push([lo, hi]);
  }
  const gaps: Array<[number, number]> = [];
  let cursor = PLANE_MIN_Y;
  for (const [lo, hi] of merged) {
    if (lo > cursor) gaps.push([cursor, lo]);
    cursor = Math.max(cursor, hi);
  }
  if (cursor < PLANE_MAX_Y) gaps.push([cursor, PLANE_MAX_Y]);
  const firstGap = gaps[0];
  if (!firstGap) return {};

  const lead = near[0];
  if (!lead) return {};
  const maxDelta = 6 * Math.max(1, lead.t) * 0.9;
  const inGap = gaps.find(([lo, hi]) => state.planeY >= lo && state.planeY <= hi);
  let best: number | null = null;
  if (inGap && inGap[1] - inGap[0] >= 46) {
    /* Already safe: hold the middle of the gap, do not cross corridors. */
    best = (inGap[0] + inGap[1]) / 2;
  } else {
    /* Closest gap (not widest) so the plane never crosses an obstacle. */
    let bestScore = -Infinity;
    for (const [lo, hi] of gaps) {
      const width = hi - lo;
      if (width < 24) continue;
      const aim = clampNum(state.planeY, lo + 10, hi - 10);
      const delta = Math.abs(aim - state.planeY);
      const reachable = delta <= maxDelta;
      const score = Math.min(width, 160) - delta * 1.2 + (reachable ? 40 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = aim;
      }
    }
  }
  if (best === null) best = (firstGap[0] + firstGap[1]) / 2;
  if (state.planeY < best - 1) return { down: true };
  if (state.planeY > best + 1) return { up: true };
  return {};
}

/* --------------------------- level simulation ---------------------------- */

export interface SimulationResult {
  cleared: boolean;
  distance: number;
  score: number;
  timeSec: number;
  reason: string;
}

/** Runs the reference bot over one level and seed, exactly like the legacy check. */
export function simulateLevel(def: FlightLevelDef, seed: number): SimulationResult {
  const state = makeRunState(def);
  const rng = createRandom((seed >>> 0) || 1);
  const limit = Number.isFinite(def.timeLimitSec) ? def.timeLimitSec : 300;
  const maxFrames = Math.ceil(60 * (limit + 10));
  let frames = 0;
  while (!state.gameOver && frames < maxFrames) {
    stepWorld(state, def, 1, rng, botInput(state, def));
    frames += 1;
  }
  return {
    cleared: state.cleared,
    distance: Math.floor(state.distance),
    score: state.score,
    timeSec: frames / 60,
    reason: state.failReason,
  };
}

export interface LevelValidationReport {
  id: number;
  cleared: number;
  seeds: number;
  ok: boolean;
  maxTime: number;
  natural: number;
  limit: number;
}

/** Legacy validateLevel: 8 seeded bot runs must all clear well inside the limit. */
export function validateLevel(def: FlightLevelDef, options: { seeds?: number } = {}): LevelValidationReport {
  const seeds = Math.max(1, options.seeds ?? 8);
  const results: SimulationResult[] = [];
  for (let i = 0; i < seeds; i += 1) {
    results.push(simulateLevel(def, (i + 1) * 2654435761 + 12345));
  }
  const cleared = results.filter((result) => result.cleared).length;
  const maxTime = Math.max(...results.map((result) => result.timeSec));
  const natural = naturalTimeSec(def.target.distance, def.speedMul || 1);
  return {
    id: def.id,
    cleared,
    seeds,
    ok: cleared === seeds && maxTime <= def.timeLimitSec * 0.9,
    maxTime: Math.round(maxTime * 10) / 10,
    natural: Math.round(natural * 10) / 10,
    limit: def.timeLimitSec,
  };
}

/**
 * Structural fairness envelope, ported from the per-level checks in the
 * legacy validateCampaign. Applies to static and generated missions alike.
 */
export function levelProblems(def: FlightLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1 || def.id > MAX_LEVEL) {
    problems.push(`Level id is invalid: ${def.id}.`);
  }
  if (!def.name) problems.push(`Level ${def.id} has no name.`);
  const target = def.target.distance;
  if (!(target >= 1000 && target <= 100000)) {
    problems.push(`Level ${def.id} target is out of range: ${target}.`);
  }
  if (!(def.timeLimitSec >= 10 && def.timeLimitSec <= 400)) {
    problems.push(`Level ${def.id} time limit is out of range: ${def.timeLimitSec}.`);
  }
  if (!(def.traffic >= 0.5 && def.traffic <= 3)) {
    problems.push(`Level ${def.id} traffic is out of range: ${def.traffic}.`);
  }
  if (!(def.speedMul >= 0.8 && def.speedMul <= 1.5)) {
    problems.push(`Level ${def.id} speed multiplier is out of range: ${def.speedMul}.`);
  }
  const mods = def.mods;
  if (!(mods.gap >= 90 && mods.gap <= 260)) {
    problems.push(`Level ${def.id} gap is out of range: ${mods.gap}.`);
  }
  if (!(Math.abs(mods.wind || 0) <= 1) || !((mods.gust || 0) >= 0 && (mods.gust || 0) <= 0.5)) {
    problems.push(`Level ${def.id} wind/gust is out of range.`);
  }
  if (!(def.timeLimitSec > naturalTimeSec(target, def.speedMul || 1) * 1.1)) {
    problems.push(`Level ${def.id} time limit is too tight.`);
  }
  return problems;
}

/** True when the level passes the structural envelope and the bot can fly it. */
export function isLevelPlayable(def: FlightLevelDef): boolean {
  return levelProblems(def).length === 0 && validateLevel(def).ok;
}
