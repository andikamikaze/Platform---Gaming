/*
 * Pure Car Driving Simulator rules, traffic spawning and collision physics,
 * ported from Gaming/car-driving-simulator.js. No Phaser, no DOM: shared by
 * the play session, the Phaser scene, the campaign validator and the tests.
 *
 * The player drives a car near the bottom of a 960x540 road. Obstacles spawn
 * at the top and rush down; passing one gives 10 score and makes the traffic
 * faster. A level is won by reaching the target score before the timer runs
 * out, and lost by crashing or letting the clock hit zero.
 */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const CAR_W = 40;
export const CAR_H = 60;
export const CAR_Y = 450;
export const CAR_SPEED = 500;
export const BASE_SPEED = 300;
export const MIN_SPAWN_MS = 380;
export const CAMPAIGN_LEVELS = 100;
/** Fixed simulation step used by the session and the headless solver. */
export const FIXED_DT = 1 / 60;

export type ModCode = "trucks" | "rush" | "narrow" | "night" | "weave" | "fast";

export const MOD_CODES: readonly ModCode[] = ["trucks", "rush", "narrow", "night", "weave", "fast"];

export const MOD_LABELS: Record<ModCode, string> = {
  trucks: "Trucks",
  rush: "Rush hour",
  narrow: "Narrow road",
  night: "Night",
  weave: "Crosswind",
  fast: "Acceleration",
};

/** One campaign entry, flattened from the legacy `lv(...)` table. */
export interface CarDrivingLevel {
  id: number;
  name: string;
  targetScore: number;
  timeLimitSec: number;
  traffic: number;
  speedMul: number;
  mods: ModCode[];
  note: string;
  endless?: boolean;
}

export interface RoadBounds {
  min: number;
  max: number;
}

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
}

export interface DriveInput {
  left: boolean;
  right: boolean;
}

export interface DriveState {
  carX: number;
  score: number;
  speed: number;
  obstacles: Obstacle[];
  spawnTimer: number;
  timeLeftMs: number;
  passed: number;
  crashed: boolean;
}

export interface SimResult {
  score: number;
  passed: number;
  crashed: boolean;
  targetMet: boolean;
  timeMs: number;
  won: boolean;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampLevel(value: number): number {
  return clamp(Math.floor(Number(value) || 1), 1, 9999);
}

/** Deterministic mulberry32 RNG: the same level always spawns the same traffic. */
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

export function seedForLevel(level: number): number {
  return (Math.imul(clampLevel(level), 2654435761) ^ 0x9e3779b9) >>> 0;
}

export function isModCode(value: string): value is ModCode {
  return (MOD_CODES as readonly string[]).includes(value);
}

export function hasMod(level: Pick<CarDrivingLevel, "mods">, mod: ModCode): boolean {
  return level.mods.includes(mod);
}

/** Narrow-road levels pull the drivable edges inwards. */
export function roadBounds(level: Pick<CarDrivingLevel, "mods">): RoadBounds {
  if (hasMod(level, "narrow")) return { min: 180, max: 780 };
  return { min: 60, max: 900 };
}

export function spawnIntervalMs(level: Pick<CarDrivingLevel, "mods" | "traffic">, score: number): number {
  const rush = hasMod(level, "rush") ? 0.82 : 1;
  return Math.max(MIN_SPAWN_MS, (1000 - score * 1.6) * level.traffic * rush);
}

/** Extra obstacle speed gained per passed car. */
export function speedGrowth(level: Pick<CarDrivingLevel, "mods">): number {
  return hasMod(level, "fast") ? 4 : 2;
}

/**
 * Reference par from the legacy validator: the score of a perfect player who
 * passes every spawned obstacle until the time limit. Handcrafted targets are
 * always below 70% of par, so a level is fair by construction.
 */
export function referencePar(level: CarDrivingLevel): number {
  const rush = hasMod(level, "rush") ? 0.82 : 1;
  const growth = speedGrowth(level);
  let speed = BASE_SPEED * level.speedMul;
  let score = 0;
  let t = 600 / Math.max(1, speed);
  let guard = 0;
  while (t <= level.timeLimitSec && guard < 5000) {
    guard += 1;
    score += 10;
    const interval = Math.max(MIN_SPAWN_MS, (1000 - score * 1.6) * level.traffic * rush) / 1000;
    t += interval;
    speed += growth;
  }
  return score;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: CarDrivingLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.targetScore) || level.targetScore <= 0 || level.targetScore % 10 !== 0) {
    problems.push(`Target score ${level.targetScore} must be a positive multiple of 10.`);
  }
  if (!(level.timeLimitSec >= 20 && level.timeLimitSec <= 180)) {
    problems.push(`Time limit ${level.timeLimitSec} must be between 20 and 180 seconds.`);
  }
  if (!(level.traffic >= 0.55 && level.traffic <= 1.6)) {
    problems.push(`Traffic multiplier ${level.traffic} is out of range.`);
  }
  if (!(level.speedMul >= 0.6 && level.speedMul <= 2)) {
    problems.push(`Speed multiplier ${level.speedMul} is out of range.`);
  }
  if (!Array.isArray(level.mods)) {
    problems.push("Mods must be an array.");
  } else {
    for (const mod of level.mods) {
      if (!isModCode(mod)) problems.push(`Unknown modifier ${String(mod)}.`);
    }
  }
  const par = referencePar(level);
  if (level.targetScore > par * 0.7) {
    problems.push(`Target ${level.targetScore} exceeds 70% of par ${par}.`);
  }
  return problems;
}

export function createDriveState(level: CarDrivingLevel): DriveState {
  return {
    carX: VIEW_W / 2,
    score: 0,
    speed: BASE_SPEED * level.speedMul,
    obstacles: [],
    spawnTimer: 0,
    timeLeftMs: level.timeLimitSec * 1000,
    passed: 0,
    crashed: false,
  };
}

/** The legacy obstacle spawn, including the guaranteed-safe-lane rule. */
export function spawnObstacle(
  level: Pick<CarDrivingLevel, "mods">,
  obstacles: readonly Obstacle[],
  random: () => number,
): Obstacle {
  const road = roadBounds(level);
  const truck = hasMod(level, "trucks") && random() < 0.35;
  const w = truck ? 60 : 40;
  const h = truck ? 84 : 60;
  let x = road.min + random() * Math.max(1, road.max - road.min - w);

  /* Keep a safe corridor: a new obstacle never blocks the same side as the
     obstacle that is still near the top of the screen. */
  const near = obstacles.filter((obstacle) => obstacle.y < 180);
  const blocker = near[near.length - 1];
  if (blocker) {
    const bx = blocker.x + blocker.w / 2;
    const lo = bx < VIEW_W / 2 ? VIEW_W / 2 : road.min;
    const hi = bx < VIEW_W / 2 ? road.max - w : VIEW_W / 2 - w;
    if (hi > lo) x = lo + random() * (hi - lo);
  }

  const weave = hasMod(level, "weave") && random() < 0.5;
  return {
    x,
    y: -h,
    w,
    h,
    vx: weave ? (random() < 0.5 ? -1 : 1) * (18 + random() * 28) : 0,
  };
}

export function carHitsObstacle(carX: number, obstacle: Obstacle): boolean {
  const carLeft = carX - CAR_W / 2;
  const carRight = carX + CAR_W / 2;
  const carTop = CAR_Y;
  const carBottom = CAR_Y + CAR_H;
  return (
    carLeft < obstacle.x + obstacle.w &&
    carRight > obstacle.x &&
    carTop < obstacle.y + obstacle.h &&
    carBottom > obstacle.y
  );
}

/**
 * One simulation tick, mirroring the legacy game loop: move the car, run the
 * clock, spawn traffic, scroll obstacles, judge collisions and score passes.
 * Returns a new state; the input state is never mutated.
 */
export function stepDrive(
  level: CarDrivingLevel,
  state: DriveState,
  random: () => number,
  input: DriveInput,
  dtMs: number,
): DriveState {
  if (state.crashed) return state;
  const dt = clamp(dtMs, 0, 50);
  if (dt <= 0) return state;
  const dtSec = dt / 1000;
  const road = roadBounds(level);

  let carX = state.carX;
  if (input.left) carX -= CAR_SPEED * dtSec;
  if (input.right) carX += CAR_SPEED * dtSec;
  carX = clamp(carX, road.min, road.max);

  const timeLeftMs = Math.max(0, state.timeLeftMs - dt);

  const obstacles = state.obstacles.map((obstacle) => ({ ...obstacle }));
  let spawnTimer = state.spawnTimer + dt;
  if (spawnTimer > spawnIntervalMs(level, state.score)) {
    spawnTimer = 0;
    obstacles.push(spawnObstacle(level, obstacles, random));
  }

  const moveObs = state.speed * dtSec;
  let passed = 0;
  let crashed = false;
  const survivors: Obstacle[] = [];
  for (const obstacle of obstacles) {
    obstacle.y += moveObs;
    if (obstacle.vx) {
      obstacle.x += obstacle.vx * dtSec;
      if (obstacle.x < road.min) {
        obstacle.x = road.min;
        obstacle.vx = -obstacle.vx;
      }
      if (obstacle.x + obstacle.w > road.max) {
        obstacle.x = road.max - obstacle.w;
        obstacle.vx = -obstacle.vx;
      }
    }
    if (carHitsObstacle(carX, obstacle)) {
      crashed = true;
      continue;
    }
    if (obstacle.y > VIEW_H) {
      passed += 1;
      continue;
    }
    survivors.push(obstacle);
  }

  if (crashed) {
    return {
      carX,
      score: state.score,
      speed: state.speed,
      obstacles: survivors,
      spawnTimer,
      timeLeftMs,
      passed: state.passed,
      crashed: true,
    };
  }

  return {
    carX,
    score: state.score + passed * 10,
    speed: state.speed + passed * speedGrowth(level),
    obstacles: survivors,
    spawnTimer,
    timeLeftMs,
    passed: state.passed + passed,
    crashed: false,
  };
}

/**
 * Earliest time a car moving from `carX` to `targetX` could collide with one
 * obstacle, or Infinity when their paths never meet. The obstacle is treated
 * as a rectangle sliding straight down at the current traffic speed.
 */
function collisionEta(carX: number, targetX: number, obstacle: Obstacle, speed: number): number {
  const center = obstacle.x + obstacle.w / 2;
  const half = obstacle.w / 2 + CAR_W / 2 + 6;
  const lo = center - half;
  const hi = center + half;

  const tHit = Math.max(0, CAR_Y - (obstacle.y + obstacle.h)) / Math.max(1, speed);
  const window = (CAR_H + obstacle.h) / Math.max(1, speed);
  const vStart = tHit;
  const vEnd = tHit + window;

  const insideStart = carX > lo && carX < hi;
  const insideEnd = targetX > lo && targetX < hi;
  let hStart: number;
  let hEnd: number;

  if (targetX === carX) {
    if (!insideStart) return Infinity;
    hStart = 0;
    hEnd = Infinity;
  } else {
    const dir = Math.sign(targetX - carX);
    const speedDir = dir * CAR_SPEED;
    if (insideStart && insideEnd) {
      hStart = 0;
      hEnd = Infinity;
    } else if (insideStart) {
      hStart = 0;
      hEnd = ((dir > 0 ? hi : lo) - carX) / speedDir;
    } else if (insideEnd) {
      hStart = ((dir > 0 ? lo : hi) - carX) / speedDir;
      hEnd = Infinity;
    } else if ((carX < lo && targetX > hi) || (carX > hi && targetX < lo)) {
      hStart = ((dir > 0 ? lo : hi) - carX) / speedDir;
      hEnd = ((dir > 0 ? hi : lo) - carX) / speedDir;
    } else {
      return Infinity;
    }
  }

  const start = Math.max(hStart, vStart);
  const end = Math.min(hEnd, vEnd);
  return start <= end ? start : Infinity;
}

/**
 * Picks the steering target by one-step lookahead: sample the road and keep
 * the spot that delays the first possible collision the longest, preferring
 * small moves when everything is safe.
 */
export function autopilotTarget(level: Pick<CarDrivingLevel, "mods">, state: DriveState): number {
  const road = roadBounds(level);
  const carTop = CAR_Y;
  const threats = state.obstacles.filter(
    (obstacle) => obstacle.y + obstacle.h > carTop - 400 && obstacle.y < carTop + CAR_H,
  );
  if (threats.length === 0) return (road.min + road.max) / 2;

  let bestX = state.carX;
  let bestScore = -Infinity;
  const samples = 33;
  for (let index = 0; index < samples; index += 1) {
    const x = road.min + ((road.max - road.min) * index) / (samples - 1);
    let risk = Infinity;
    let clearance = Infinity;
    for (const obstacle of threats) {
      risk = Math.min(risk, collisionEta(state.carX, x, obstacle, state.speed));
      const center = obstacle.x + obstacle.w / 2;
      clearance = Math.min(clearance, Math.abs(x - center) - (obstacle.w / 2 + CAR_W / 2));
    }
    // Safe spots prefer the widest gap; unsafe spots maximise the crash ETA.
    const score = (risk === Infinity ? 100 + clearance : risk) - Math.abs(x - state.carX) * 0.001;
    if (score > bestScore) {
      bestScore = score;
      bestX = x;
    }
  }
  return bestX;
}

export function autopilotInput(level: Pick<CarDrivingLevel, "mods">, state: DriveState): DriveInput {
  const target = autopilotTarget(level, state);
  return { left: target < state.carX - 0.5, right: target > state.carX + 0.5 };
}

/**
 * Headless autopilot run on the exact seeded traffic: used by the campaign
 * validator and the tests. A level is solvable when the autopilot reaches the
 * target score without crashing.
 */
export function simulateRun(level: CarDrivingLevel): SimResult {
  const random = mulberry32(seedForLevel(level.id));
  const dtMs = FIXED_DT * 1000;
  let state = createDriveState(level);
  let elapsed = 0;
  const maxMs = level.timeLimitSec * 1000;
  while (!state.crashed && state.score < level.targetScore && state.timeLeftMs > 0 && elapsed <= maxMs) {
    state = stepDrive(level, state, random, autopilotInput(level, state), dtMs);
    elapsed += dtMs;
  }
  const targetMet = !state.crashed && state.score >= level.targetScore;
  return {
    score: state.score,
    passed: state.passed,
    crashed: state.crashed,
    targetMet,
    timeMs: elapsed,
    won: targetMet,
  };
}

/** A level is solvable when it is well-formed and the autopilot can win it. */
export function isLevelSolvable(level: CarDrivingLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return simulateRun(level).won;
}
