/*
 * Pure Ship Simulator rules, sailing physics and campaign simulation, ported
 * from Gaming/ship-simulator.js. No Phaser, no DOM: the play session, the
 * Phaser scene, the campaign generator, the validator and the unit tests share
 * this file.
 *
 * The player steers a ship along the bottom of a 960x540 sea. Rocks and coins
 * fall from the top: rocks cost a life, coins add score, surviving a spawn adds
 * one point. A mission is won when the target score is reached before the time
 * limit runs out, and lost when the clock expires or all lives are gone.
 */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const SHIP_Y = 460;
export const SHIP_SPEED = 0.8;
export const HIT_RADIUS = 35;
export const SPAWN_Y = -0.1;
export const DESPAWN_Y = 1.2;
export const BASE_SPEED = 0.3;
export const MAX_SPEED = 1.2;
export const MIN_SHIP_X = 0.05;
export const MAX_SHIP_X = 0.95;
export const CAMPAIGN_LEVELS = 100;
export const MAX_LEVEL = 9999;
/** Fixed simulation step used by the session and the reference bot. */
export const FIXED_DT = 1 / 60;

export type ShipMod = "gold" | "tailwind" | "heavy";
export const SHIP_MODS: readonly ShipMod[] = ["gold", "tailwind", "heavy"];
export const MOD_LABELS: Record<ShipMod, string> = {
  gold: "Gold coins",
  tailwind: "Tailwind",
  heavy: "Heavy rocks",
};

export interface ShipTraffic {
  spawnSec: number;
  coinPct: number;
  spreadMin: number;
  spreadMax: number;
}

/** One campaign mission: the legacy LEVELS row shape (id assigned by index). */
export interface ShipLevelDef {
  id: number;
  name: string;
  target: { score: number };
  timeLimitSec: number;
  traffic: ShipTraffic;
  speedMul: number;
  speedRamp: number;
  lives: number;
  mods: ShipMod[];
  note: string;
  endless?: boolean;
}

export interface ShipModEffects {
  coinValue: number;
  shipSpeed: number;
  hitRadius: number;
}

/** Flattened runtime tuning derived from a level definition. */
export interface ShipRunConfig {
  targetScore: number;
  timeLimit: number;
  spawnSec: number;
  coinPct: number;
  spreadMin: number;
  spreadMax: number;
  baseSpeed: number;
  speedRamp: number;
  maxSpeed: number;
  shipSpeed: number;
  hitRadius: number;
  coinValue: number;
  lives: number;
}

export type ObstacleType = "rock" | "coin";

export interface ShipObstacle {
  id: number;
  /** Normalised screen position: 0..1 across both axes. */
  x: number;
  y: number;
  type: ObstacleType;
}

export interface ShipInput {
  left: boolean;
  right: boolean;
}

export interface ShipRngs {
  type: () => number;
  rock: () => number;
  coin: () => number;
}

export interface ShipRun {
  level: number;
  def: ShipLevelDef;
  cfg: ShipRunConfig;
  seed: number;
  rngs: ShipRngs;
  shipX: number;
  obstacles: ShipObstacle[];
  score: number;
  coins: number;
  lives: number;
  isGameOver: boolean;
  isWin: boolean;
  paused: boolean;
  spawnAcc: number;
  speed: number;
  nextObstacleId: number;
  playerInput: ShipInput;
  elapsed: number;
  /** Reference-bot runs measure par without stopping at the target. */
  ignoreTarget?: boolean;
}

export interface ReferenceRun {
  cleared: boolean;
  score: number;
  target: number;
  lives: number;
  coins: number;
  elapsed: number;
  survived: number;
  reachedTargetAt: number | null;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampLevel(value: number): number {
  return clamp(Math.floor(Number(value) || 1), 1, MAX_LEVEL);
}

/** Legacy mulberry32 stream: level data never uses Math.random(). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function levelSeed(n: number): number {
  return ((n * 2654435761) ^ 0x9e3779b9) >>> 0;
}

export function isShipMod(value: string): value is ShipMod {
  return (SHIP_MODS as readonly string[]).includes(value);
}

const MOD_EFFECTS: Record<ShipMod, Partial<ShipModEffects>> = {
  gold: { coinValue: 30 },
  tailwind: { shipSpeed: 0.92 },
  heavy: { hitRadius: 42 },
};

export function modEffects(mods: readonly ShipMod[] = []): ShipModEffects {
  const effects: ShipModEffects = { coinValue: 20, shipSpeed: SHIP_SPEED, hitRadius: HIT_RADIUS };
  for (const mod of mods) Object.assign(effects, MOD_EFFECTS[mod] ?? {});
  return effects;
}

export function configFromDef(def: ShipLevelDef): ShipRunConfig {
  const effects = modEffects(def.mods);
  const baseSpeed = BASE_SPEED * def.speedMul;
  return {
    targetScore: def.target.score,
    timeLimit: def.timeLimitSec,
    spawnSec: def.traffic.spawnSec,
    coinPct: def.traffic.coinPct,
    spreadMin: def.traffic.spreadMin,
    spreadMax: def.traffic.spreadMax,
    baseSpeed,
    speedRamp: def.speedRamp,
    maxSpeed: Math.min(MAX_SPEED, baseSpeed + 0.85),
    shipSpeed: effects.shipSpeed,
    hitRadius: effects.hitRadius,
    coinValue: effects.coinValue,
    lives: def.lives || 3,
  };
}

export function createCampaignRun(def: ShipLevelDef, levelNum: number): ShipRun {
  const cfg = configFromDef(def);
  const seed = levelSeed(levelNum);
  return {
    level: levelNum,
    def,
    cfg,
    seed,
    rngs: {
      type: mulberry32(seed ^ 0x9e3779b9),
      rock: mulberry32(seed ^ 0x85ebca6b),
      coin: mulberry32(seed ^ 0xc2b2ae35),
    },
    shipX: 0.5,
    obstacles: [],
    score: 0,
    coins: 0,
    lives: cfg.lives,
    isGameOver: false,
    isWin: false,
    paused: false,
    spawnAcc: 0,
    speed: cfg.baseSpeed,
    nextObstacleId: 0,
    playerInput: { left: false, right: false },
    elapsed: 0,
  };
}

/** One spawn: a coin is placed away from falling rocks so pickups stay fair. */
export function spawnCampaignObstacle(run: ShipRun): ShipObstacle {
  const isCoin = run.rngs.type() < run.cfg.coinPct / 100;
  const { spreadMin, spreadMax } = run.cfg;
  let x = spreadMin + run.rngs.rock() * (spreadMax - spreadMin);
  if (isCoin) {
    let bestX = x;
    let bestGap = -1;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = spreadMin + run.rngs.coin() * (spreadMax - spreadMin);
      let gap = Infinity;
      for (const obs of run.obstacles) {
        if (obs.type !== "rock") continue;
        gap = Math.min(gap, Math.abs(obs.x - candidate) + Math.abs(obs.y - SPAWN_Y) * 0.15);
      }
      if (gap > bestGap) {
        bestGap = gap;
        bestX = candidate;
      }
    }
    x = bestX;
  }
  const obstacle: ShipObstacle = {
    id: run.nextObstacleId,
    x,
    y: SPAWN_Y,
    type: isCoin ? "coin" : "rock",
  };
  run.nextObstacleId += 1;
  run.obstacles.push(obstacle);
  run.speed = Math.min(run.cfg.maxSpeed, run.speed + run.cfg.speedRamp);
  run.score += 1; // survival point, same as the legacy endless mode
  return obstacle;
}

/** One simulation tick: steer, fall, collide, spawn and judge the mission. */
export function stepCampaign(run: ShipRun, dt: number, input?: ShipInput): void {
  if (run.isGameOver || run.isWin || run.paused) return;
  const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  if (safeDt <= 0) return;

  const speed = run.cfg.shipSpeed;
  if (input?.left) run.shipX = Math.max(MIN_SHIP_X, run.shipX - speed * safeDt);
  if (input?.right) run.shipX = Math.min(MAX_SHIP_X, run.shipX + speed * safeDt);

  run.elapsed += safeDt;
  const fall = run.speed * safeDt;
  const hitRadiusSq = run.cfg.hitRadius * run.cfg.hitRadius;
  run.obstacles = run.obstacles.filter((obs) => {
    obs.y += fall;
    const dx = (run.shipX - obs.x) * VIEW_W;
    const dy = SHIP_Y - obs.y * VIEW_H;
    if (dx * dx + dy * dy < hitRadiusSq) {
      if (obs.type === "rock") {
        run.lives -= 1;
        if (run.lives <= 0) run.isGameOver = true;
      } else {
        run.score += run.cfg.coinValue;
        run.coins += 1;
      }
      return false;
    }
    return obs.y < DESPAWN_Y;
  });

  run.spawnAcc += safeDt;
  while (run.spawnAcc >= run.cfg.spawnSec) {
    run.spawnAcc -= run.cfg.spawnSec;
    spawnCampaignObstacle(run);
  }

  if (!run.isGameOver) {
    if (!run.ignoreTarget && run.score >= run.cfg.targetScore) run.isWin = true;
    else if (run.elapsed >= run.cfg.timeLimit) run.isGameOver = true;
  }
}

/**
 * Reference bot ported from the legacy file: score each direction by the
 * projected gap to falling rocks, then chase coins when it is safe. Used to
 * prove handcrafted targets sit below par and that generated levels are fair.
 */
export function botInput(run: ShipRun): ShipInput {
  const shipY = SHIP_Y / VIEW_H;
  const fallSpeed = Math.max(0.05, run.speed);
  const threats: Array<{ x: number; t: number }> = [];
  for (const obs of run.obstacles) {
    if (obs.type !== "rock" || obs.y > shipY) continue;
    const tHit = (shipY - obs.y) / fallSpeed;
    if (tHit <= 2.2) threats.push({ x: obs.x, t: tHit });
  }

  let coinDir = 0;
  let bestCoinDist = Infinity;
  for (const obs of run.obstacles) {
    if (obs.type !== "coin" || obs.y > shipY) continue;
    const tHit = (shipY - obs.y) / fallSpeed;
    const reach = Math.abs(obs.x - run.shipX) / run.cfg.shipSpeed;
    if (reach > tHit + 0.35) continue;
    const dist = Math.abs(obs.x - run.shipX) + obs.y * 0.05;
    if (dist < bestCoinDist) {
      bestCoinDist = dist;
      coinDir = Math.sign(obs.x - run.shipX) || 0;
    }
  }

  let dir = 0;
  if (threats.length > 0) {
    let bestPenalty = Infinity;
    for (const candidate of [-1, 0, 1]) {
      let penalty = Math.abs(candidate) * 0.0005;
      if (coinDir && candidate === coinDir) penalty -= 0.0002;
      for (const threat of threats) {
        const projected = clamp(run.shipX + candidate * run.cfg.shipSpeed * threat.t, MIN_SHIP_X, MAX_SHIP_X);
        const gap = Math.abs(projected - threat.x);
        const safe = 0.09;
        if (gap < safe) penalty += (safe - gap) / Math.max(0.15, threat.t);
      }
      if (penalty < bestPenalty - 1e-9) {
        bestPenalty = penalty;
        dir = candidate;
      }
    }
  } else if (coinDir) {
    dir = coinDir;
  } else {
    dir = Math.sign(0.5 - run.shipX) || 0;
  }
  return { left: dir < 0, right: dir > 0 };
}

export function simulateReferenceRun(
  def: ShipLevelDef,
  levelNum: number = def.id || 1,
  { stopAtTarget = true }: { stopAtTarget?: boolean } = {},
): ReferenceRun {
  const run = createCampaignRun(def, levelNum);
  run.ignoreTarget = !stopAtTarget;
  const dt = FIXED_DT;
  const maxSteps = Math.ceil((run.cfg.timeLimit + 2) * 60);
  let steps = 0;
  let reachedTargetAt: number | null = null;
  while (!run.isWin && !run.isGameOver && steps < maxSteps) {
    stepCampaign(run, dt, botInput(run));
    if (reachedTargetAt === null && run.score >= run.cfg.targetScore) reachedTargetAt = run.elapsed;
    steps += 1;
  }
  return {
    cleared: run.isWin,
    score: run.score,
    target: run.cfg.targetScore,
    lives: run.lives,
    coins: run.coins,
    elapsed: run.elapsed,
    survived: run.elapsed,
    reachedTargetAt,
  };
}

/** Structural problems with one mission definition (empty array = valid). */
export function levelProblems(def: ShipLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1 || def.id > MAX_LEVEL) {
    problems.push("Level id must be an integer between 1 and 9999.");
  }
  if (typeof def.name !== "string" || !def.name.trim()) problems.push("Level name is empty.");
  if (!def.target || !Number.isFinite(def.target.score) || def.target.score <= 0) {
    problems.push("Target score must be a positive number.");
  }
  if (!(def.timeLimitSec >= 10 && def.timeLimitSec <= 180)) {
    problems.push(`Time limit ${def.timeLimitSec} must be between 10 and 180 seconds.`);
  }
  const traffic = def.traffic;
  if (!traffic || !(traffic.spawnSec >= 0.2 && traffic.spawnSec <= 2)) {
    problems.push("Spawn interval must be between 0.2 and 2 seconds.");
  }
  if (!traffic || !(traffic.coinPct >= 0 && traffic.coinPct <= 100)) {
    problems.push("Coin percentage must be between 0 and 100.");
  }
  if (!traffic || !(traffic.spreadMin >= 0 && traffic.spreadMax <= 1) || traffic.spreadMin >= traffic.spreadMax) {
    problems.push("Spawn spread must be an increasing 0..1 range.");
  }
  if (!(def.speedMul >= 0.5 && def.speedMul <= 3)) {
    problems.push(`Speed multiplier ${def.speedMul} is out of range.`);
  }
  if (!(def.speedRamp >= 0 && def.speedRamp <= 0.1)) {
    problems.push("Speed ramp must be between 0 and 0.1.");
  }
  if (!Number.isInteger(def.lives) || def.lives < 1 || def.lives > 9) {
    problems.push("Lives must be an integer between 1 and 9.");
  }
  if (!Array.isArray(def.mods)) {
    problems.push("Mods must be an array.");
  } else {
    const seen = new Set<string>();
    for (const mod of def.mods) {
      if (!isShipMod(String(mod))) problems.push(`Unknown modifier ${String(mod)}.`);
      else if (seen.has(mod)) problems.push(`Duplicate modifier ${mod}.`);
      else seen.add(mod);
    }
  }
  if (typeof def.note !== "string") problems.push("Level note must be a string.");
  return problems;
}

/**
 * A level is solvable when it is well-formed and the reference bot reaches the
 * target with at least one life left. Handcrafted targets are below bot par by
 * design; the endless generator tunes itself until this passes.
 */
export function isLevelSolvable(def: ShipLevelDef): boolean {
  if (levelProblems(def).length > 0) return false;
  const run = simulateReferenceRun(def, def.id || 1);
  return run.cleared && run.lives > 0;
}
