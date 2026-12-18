/*
 * Pure Motorcycle Simulator rules, road generation and collision physics.
 * Ported from Gaming/motorcycle-simulator.js (960x540 world, fixed 60 Hz
 * frame, corridor spawner that always leaves a gap).
 *
 * No Phaser, no DOM: shared by the play session, the Phaser scene, the
 * campaign validator and the unit tests.
 */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const ROAD_LEFT = 280;
export const ROAD_RIGHT = 680;
export const PLAYER_MIN = 290;
export const PLAYER_MAX = 650;
export const PLAYER_W = 30;
export const PLAYER_H = 50;
export const PLAYER_Y = 450;
export const BASE_SPEED = 5;
export const MAX_SPEED = 15;
/** Live-run steering feel: lateral acceleration, drag and top lateral speed. */
export const STEER_ACCEL = 1.1;
export const STEER_DRAG = 0.9;
export const STEER_MAX = 6.2;
/** Throttle lever range: full brake below 1, full throttle above. */
export const THROTTLE_MIN = 0.55;
export const THROTTLE_MAX = 1.15;
/** Legacy fixed frame: 60 simulation steps per second. */
export const FRAME_MS = 1000 / 60;
export const CAMPAIGN_LEVELS = 100;
/** Everything spawns just above the top edge, like the legacy canvas. */
export const SPAWN_Y = -50;

/** One campaign mission: the legacy lv() entry plus its seed and par. */
export interface MotorcycleLevel {
  id: number;
  name: string;
  target: { score: number };
  timeLimitSec: number;
  /** Spawn density multiplier (1 = base rhythm). */
  traffic: number;
  /** Starting-speed multiplier. */
  speedMul: number;
  mods: { coinChance: number };
  note: string;
  /** Reference-bot score (0 for generated levels). */
  par: number;
  seed: number;
  endless?: boolean;
}

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Coin {
  x: number;
  y: number;
  r: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Deterministic RNG (mulberry32): every campaign level spawns the same road. */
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

/** Stable per-level seed; legacy 0 seeds fall back to 1. */
export function levelSeed(id: number): number {
  return (Math.imul(id, 2654435761) ^ 0x9e3779b9) >>> 0 || 1;
}

/** Bike speed in px per 60 Hz frame; it rises with the score. */
export function runSpeed(level: MotorcycleLevel | undefined, score: number): number {
  const base = BASE_SPEED * (level?.speedMul ?? 1);
  return Math.min(MAX_SPEED, base + score / 500);
}

/** Milliseconds between spawns for the current speed and traffic density. */
export function spawnIntervalMs(speed: number, level: MotorcycleLevel | undefined): number {
  return 10000 / Math.max(0.5, speed * (level?.traffic ?? 1));
}

/** Mutable road state shared by the simulator, the live run and the bot. */
export interface RunState {
  rng: () => number;
  /** Slowly drifting centre of the safe corridor. */
  safeX: number;
  /** Left edge of the bike's collision box. */
  x: number;
  obstacles: Obstacle[];
  coins: Coin[];
  score: number;
  speed: number;
}

export function createRunState(level: MotorcycleLevel, x = 480): RunState {
  return {
    rng: mulberry32(level.seed),
    safeX: x,
    x,
    obstacles: [],
    coins: [],
    score: 0,
    speed: runSpeed(level, 0),
  };
}

/**
 * Corridor spawner: obstacles always sit on one side of the drifting safe
 * line, so a gap always exists; coins follow that line. Deterministic through
 * the level RNG.
 */
export function spawnEntity(
  target: Pick<RunState, "rng" | "safeX" | "obstacles" | "coins">,
  level: MotorcycleLevel,
): void {
  const random = target.rng;
  target.safeX = clamp(target.safeX + (random() * 2 - 1) * 62, PLAYER_MIN + 45, PLAYER_MAX - 45);
  if (random() < (level.mods?.coinChance ?? 0.3)) {
    target.coins.push({
      x: clamp(target.safeX + (random() * 2 - 1) * 46, PLAYER_MIN, PLAYER_MAX),
      y: SPAWN_Y,
      r: 15,
    });
    return;
  }
  const side = random() < 0.5 ? -1 : 1;
  target.obstacles.push({
    x: clamp(target.safeX + side * (78 + random() * 32), PLAYER_MIN, PLAYER_MAX),
    y: SPAWN_Y,
    w: 40,
    h: 40,
  });
}

/** Chance that a busy road sends a second vehicle in the same row. */
export function partnerChance(traffic: number): number {
  return clamp((traffic - 1) * 0.45, 0, 0.35);
}

/**
 * Live-run difficulty: on busy levels the road sometimes spawns a second
 * vehicle on the opposite side of the safe corridor, narrowing the gap while
 * keeping it rideable. The reference simulation keeps the legacy single
 * spawner so campaign par stays comparable.
 */
export function spawnPartner(
  target: Pick<RunState, "rng" | "safeX" | "obstacles">,
  level: MotorcycleLevel,
): Obstacle | null {
  const chance = partnerChance(level.traffic);
  // Calm levels never roll: their road stays identical to the legacy spawner.
  if (chance <= 0 || target.rng() >= chance) return null;
  const lead = target.obstacles[target.obstacles.length - 1];
  if (!lead) return null;
  const side = lead.x + lead.w / 2 < target.safeX ? 1 : -1;
  const obstacle: Obstacle = {
    x: clamp(target.safeX + side * (56 + target.rng() * 24), PLAYER_MIN, PLAYER_MAX),
    y: SPAWN_Y,
    w: 40,
    h: 40,
  };
  target.obstacles.push(obstacle);
  return obstacle;
}

/** AABB overlap between the bike box and one obstacle. */
export function hitsObstacle(x: number, obstacle: Obstacle): boolean {
  return (
    x < obstacle.x + obstacle.w &&
    x + PLAYER_W > obstacle.x &&
    PLAYER_Y < obstacle.y + obstacle.h &&
    PLAYER_Y + PLAYER_H > obstacle.y
  );
}

/** Circle-vs-box overlap between the bike box and one coin. */
export function touchesCoin(x: number, coin: Coin): boolean {
  return (
    x < coin.x + coin.r &&
    x + PLAYER_W > coin.x - coin.r &&
    PLAYER_Y < coin.y + coin.r &&
    PLAYER_Y + PLAYER_H > coin.y - coin.r
  );
}

/** Reference-bot steering target: dodge the nearest threat, else grab a coin. */
export function botTargetX(view: Pick<RunState, "x" | "obstacles" | "coins">): number {
  const threat = view.obstacles
    .filter((obstacle) => obstacle.y + obstacle.h > PLAYER_Y - 300 && obstacle.y < PLAYER_Y + PLAYER_H + 60)
    .sort((a, b) => b.y - a.y)[0];
  const coin = view.coins
    .filter((entry) => entry.y > PLAYER_Y - 160 && entry.y < PLAYER_Y + PLAYER_H)
    .sort((a, b) => b.y - a.y)[0];

  if (threat) {
    const leftEdge = threat.x - PLAYER_W; // safe when x <= leftEdge
    const rightEdge = threat.x + threat.w; // safe when x >= rightEdge
    if (view.x > leftEdge && view.x < rightEdge) {
      const leftRoom = leftEdge - PLAYER_MIN;
      const rightRoom = PLAYER_MAX - rightEdge;
      return leftRoom >= rightRoom ? leftEdge - 12 : rightEdge + 12;
    }
    if (coin) {
      if (view.x <= leftEdge && coin.x <= leftEdge - 5) return coin.x;
      if (view.x >= rightEdge && coin.x >= rightEdge + 5) return coin.x;
    }
    return view.x;
  }
  return coin ? coin.x : view.x;
}

export interface SimulationResult {
  survived: boolean;
  score: number;
  timeMs: number;
  targetReached: boolean;
}

/**
 * Reference-bot simulation on the same rules as the live run.
 * stopAtTarget=false is used to measure par (full score until time runs out).
 */
export function simulateLevel(
  level: MotorcycleLevel,
  { stopAtTarget = true }: { stopAtTarget?: boolean } = {},
): SimulationResult {
  const run = createRunState(level);
  const target = level.target.score;
  let spawnAt = spawnIntervalMs(run.speed, level);
  let elapsed = 0;
  const limitMs = level.timeLimitSec * 1000;

  while (elapsed < limitMs) {
    elapsed += FRAME_MS;

    run.x = clamp(run.x + clamp(botTargetX(run) - run.x, -6, 6), PLAYER_MIN, PLAYER_MAX);

    if (elapsed >= spawnAt) {
      spawnEntity(run, level);
      spawnAt = elapsed + spawnIntervalMs(run.speed, level);
    }

    for (const obstacle of run.obstacles) obstacle.y += run.speed;
    for (const coin of run.coins) coin.y += run.speed;

    const crashed = run.obstacles.some((obstacle) => hitsObstacle(run.x, obstacle));
    run.obstacles = run.obstacles.filter((obstacle) => obstacle.y <= VIEW_H);
    run.coins = run.coins.filter((coin) => {
      if (coin.y > VIEW_H) return false;
      if (touchesCoin(run.x, coin)) {
        run.score += 10;
        return false;
      }
      return true;
    });
    if (crashed) {
      return { survived: false, score: run.score, timeMs: elapsed, targetReached: run.score >= target };
    }

    run.score += 0.1;
    run.speed = runSpeed(level, run.score);
    if (stopAtTarget && run.score >= target) {
      return { survived: true, score: run.score, timeMs: elapsed, targetReached: true };
    }
  }
  return { survived: true, score: run.score, timeMs: elapsed, targetReached: run.score >= target };
}

export interface LevelReport {
  issues: string[];
  reach: SimulationResult;
  full: SimulationResult;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: MotorcycleLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) {
    problems.push(`Level id ${level.id} must be a positive integer.`);
  }
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.target.score) || level.target.score <= 0) {
    problems.push(`Target score ${level.target.score} must be positive.`);
  }
  if (!Number.isFinite(level.timeLimitSec) || level.timeLimitSec <= 0) {
    problems.push(`Time limit ${level.timeLimitSec} must be positive.`);
  }
  if (!Number.isFinite(level.traffic) || level.traffic < 0.3 || level.traffic > 2.5) {
    problems.push(`Traffic ${level.traffic} must be between 0.3 and 2.5.`);
  }
  if (!Number.isFinite(level.speedMul) || level.speedMul < 0.5 || level.speedMul > 2) {
    problems.push(`Speed multiplier ${level.speedMul} must be between 0.5 and 2.`);
  }
  const coinChance = level.mods?.coinChance;
  if (!Number.isFinite(coinChance) || coinChance < 0 || coinChance > 1) {
    problems.push(`Coin chance ${String(coinChance)} must be between 0 and 1.`);
  }
  if (!Number.isInteger(level.seed) || level.seed < 1 || level.seed > 0xffffffff) {
    problems.push(`Seed ${level.seed} must be an unsigned 32-bit integer.`);
  }
  if (!Number.isFinite(level.par) || level.par < 0) {
    problems.push(`Par ${level.par} must be zero or positive.`);
  }
  return problems;
}

/**
 * Legacy validateLevel: the reference bot must reach the target, survive the
 * full time limit, and the par must sit above the bot score and the target.
 */
export function validateLevel(level: MotorcycleLevel): LevelReport {
  const structural = levelProblems(level);
  if (structural.length > 0) {
    const empty: SimulationResult = { survived: false, score: 0, timeMs: 0, targetReached: false };
    return { issues: structural, reach: empty, full: empty };
  }
  const reach = simulateLevel(level, { stopAtTarget: true });
  const full = simulateLevel(level, { stopAtTarget: false });
  const issues: string[] = [];
  if (!reach.targetReached) {
    issues.push(
      `target ${level.target.score} not reached (bot ${Math.round(reach.score)}${reach.survived ? "" : " crash"})`,
    );
  }
  if (!full.survived) issues.push(`reference bot crashed at ${Math.round(full.score)}`);
  if (level.par > 0 && full.score < level.par - 2) {
    issues.push(`par ${level.par} above bot score ${Math.round(full.score)}`);
  }
  if (level.par > 0 && level.target.score >= level.par) {
    issues.push(`target ${level.target.score} not below par ${level.par}`);
  }
  return { issues, reach, full };
}

/**
 * A mission is solvable when its data is valid and the reference bot both
 * reaches the target and survives the full time limit.
 */
export function isLevelSolvable(level: MotorcycleLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return validateLevel(level).issues.length === 0;
}

/* =============================================================
   LIVE RUN - the playable frame loop
============================================================ */

export type FailReason = "crash" | "time";

export interface RunCheats {
  auto: boolean;
  invincible: boolean;
  slow: boolean;
}

export function emptyCheats(): RunCheats {
  return { auto: false, invincible: false, slow: false };
}

/** One mission run: bike, road, timer and the win/lose state machine. */
export class MotorcycleRun {
  readonly level: MotorcycleLevel;
  x = 480;
  safeX = 480;
  /** Lateral velocity in px per 60 Hz frame: the bike leans, it does not teleport. */
  vx = 0;
  /** Speed multiplier from the throttle lever (1 = cruise). */
  throttle = 1;
  obstacles: Obstacle[] = [];
  coins: Coin[] = [];
  score = 0;
  speed: number;
  elapsedMs = 0;
  /** How many obstacles/coins the road has spawned this run. */
  spawned = 0;
  timeLeftMs: number;
  over = false;
  cleared = false;
  failed: FailReason | null = null;

  /** Public so the shared spawner/bot helpers can read it like a RunState. */
  readonly rng: () => number;
  private spawnAt: number;

  constructor(level: MotorcycleLevel) {
    this.level = level;
    this.speed = runSpeed(level, 0);
    this.timeLeftMs = level.timeLimitSec * 1000;
    this.rng = mulberry32(level.seed);
    this.spawnAt = spawnIntervalMs(this.speed, level);
  }

  get target(): number {
    return this.level.target.score;
  }

  /** 0..1 progress toward the score target. */
  get progress(): number {
    return clamp(this.score / Math.max(1, this.target), 0, 1);
  }

  get timeLeftSec(): number {
    return Math.max(0, Math.ceil(this.timeLeftMs / 1000));
  }

  /**
   * Advances exactly one legacy frame. direction is -1 / 0 / 1 and speedInput
   * is the throttle lever (-1 brake, 0 cruise, 1 throttle); the autopilot
   * cheat replaces steering with the reference bot.
   */
  step(direction: number, cheats: RunCheats = emptyCheats(), speedInput = 0): void {
    if (this.over) return;
    this.elapsedMs += FRAME_MS;

    const throttleTarget = speedInput > 0 ? THROTTLE_MAX : speedInput < 0 ? THROTTLE_MIN : 1;
    this.throttle += (throttleTarget - this.throttle) * 0.08;
    this.speed = runSpeed(this.level, this.score) * this.throttle;

    if (cheats.auto) {
      // The autopilot rides the ideal line: no momentum, like the bot.
      this.vx = 0;
      this.x = clamp(this.x + clamp(botTargetX(this) - this.x, -6, 6), PLAYER_MIN, PLAYER_MAX);
    } else {
      // Momentum steering: lean into the turn, drag straightens the bike.
      if (direction !== 0) this.vx += clamp(direction, -1, 1) * STEER_ACCEL;
      this.vx = clamp(this.vx * STEER_DRAG, -STEER_MAX, STEER_MAX);
      this.x = clamp(this.x + this.vx, PLAYER_MIN, PLAYER_MAX);
      if ((this.x <= PLAYER_MIN && this.vx < 0) || (this.x >= PLAYER_MAX && this.vx > 0)) {
        this.vx = 0;
      }
    }

    if (this.elapsedMs >= this.spawnAt) {
      const before = this.obstacles.length;
      spawnEntity(this, this.level);
      this.spawned += 1;
      if (this.obstacles.length > before) spawnPartner(this, this.level);
      this.spawnAt =
        this.elapsedMs + spawnIntervalMs(this.speed, this.level) * (cheats.slow ? 1.6 : 1);
    }

    for (const obstacle of this.obstacles) obstacle.y += this.speed;
    for (const coin of this.coins) coin.y += this.speed;

    const crashed =
      !cheats.invincible && this.obstacles.some((obstacle) => hitsObstacle(this.x, obstacle));
    this.obstacles = this.obstacles.filter((obstacle) => obstacle.y <= VIEW_H);
    this.coins = this.coins.filter((coin) => {
      if (coin.y > VIEW_H) return false;
      if (touchesCoin(this.x, coin)) {
        this.score += 10;
        return false;
      }
      return true;
    });

    if (crashed) {
      this.finish(false, "crash");
      return;
    }

    // Speed pays: braking slows the score trickle as well as the road.
    this.score += 0.1 * this.throttle;
    this.timeLeftMs -= FRAME_MS;
    if (this.score >= this.target) this.finish(true, null);
    else if (this.timeLeftMs <= 0) this.finish(false, "time");
  }

  private finish(cleared: boolean, reason: FailReason | null): void {
    this.over = true;
    this.cleared = cleared;
    this.failed = reason;
    this.timeLeftMs = Math.max(0, this.timeLeftMs);
  }
}
