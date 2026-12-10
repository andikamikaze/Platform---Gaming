/*
 * Pure Train Simulator rules, station economy and train physics, ported from
 * Gaming/train-simulator.js. No Phaser, no DOM: shared by the play session,
 * the Phaser scene, the campaign validator and the unit tests.
 *
 * The player drives a train towards a station: gas adds speed, brake removes
 * it, weather changes friction and braking, and the level is won by stopping
 * inside the platform zone with enough money earned for the level target.
 */

export const CAMPAIGN_TOTAL = 100;
export const MAX_LEVEL = 9999;
/** Rolling resistance in km/h per second. */
export const BASE_FRICTION = 1.5;
export const GAS_STEP = 5;
export const BRAKE_STEP = 10;
export const DEFAULT_MAX_SPEED = 120;
/** Seconds between two decisions of the reference bot. */
export const DECISION_CADENCE = 0.2;
/** Below this speed the train counts as stopped. */
export const STOP_SPEED = 0.5;

export const ECONOMY = Object.freeze({
  fareBase: 240,
  farePerM: 0.14,
  accuracyMax: 320,
  punctualPerSec: 1.5,
  costPerSec: 1.6,
  costPerM: 0.02,
});

export interface TrainModifiers {
  incomeMul: number;
  costMul: number;
  eventBias: number;
}

export interface TrainAi {
  skill: number;
  aggression: number;
}

/** One route. Levels 1-100 are static; 101+ come from the endless generator. */
export interface TrainLevelDef {
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  timeLimitSec: number;
  distance: number;
  maxSpeed: number;
  platformHalfWidth: number;
  modifiers: TrainModifiers;
  ai: TrainAi;
  note: string;
  endless?: boolean;
}

export interface WeatherProfile {
  key: string;
  label: string;
  frictionMul: number;
  brakeMul: number;
  bonusMul: number;
}

export interface BotResult {
  timeSec: number;
  errorM: number;
}

/** Full earnings breakdown of one completed trip. */
export interface Earnings {
  fare: number;
  accBonus: number;
  punctual: number;
  cost: number;
  money: number;
}

export interface TrainMotion {
  /** km/h. */
  speed: number;
  /** metres travelled. */
  distance: number;
  /** seconds elapsed. */
  time: number;
}

export type TrainOutcome = "playing" | "stopped" | "overshoot" | "timeout";

export interface TrainTick {
  motion: TrainMotion;
  outcome: TrainOutcome;
  errorM: number;
}

export interface StopEvaluation {
  earnings: Earnings;
  money: number;
  score: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Legacy clampLevel: 1..9999, NaN becomes 1. */
export function clampLevel(value: number): number {
  return clamp(Math.floor(Number(value) || 1), 1, MAX_LEVEL);
}

/** Deterministic mulberry32 RNG: the same level always generates the same route. */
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

/** Legacy eventProfile: deterministic weather from the level's eventBias (-1..1). */
export function eventProfile(bias: number): WeatherProfile {
  const b = clamp(Number(bias) || 0, -1, 1);
  if (b >= 0.62) return { key: "storm", label: "Badai", frictionMul: 1.28, brakeMul: 0.8, bonusMul: 0.9 };
  if (b >= 0.3) return { key: "rain", label: "Hujan", frictionMul: 1.16, brakeMul: 0.88, bonusMul: 0.96 };
  if (b >= 0.1) return { key: "fog", label: "Kabut", frictionMul: 1.04, brakeMul: 0.94, bonusMul: 0.98 };
  if (b > -0.1) return { key: "clear", label: "Cerah", frictionMul: 1, brakeMul: 1, bonusMul: 1 };
  if (b > -0.3) return { key: "breeze", label: "Angin Punggung", frictionMul: 0.92, brakeMul: 1, bonusMul: 1.02 };
  if (b > -0.62) return { key: "tailwind", label: "Angin Kencang", frictionMul: 0.84, brakeMul: 1.02, bonusMul: 1.04 };
  return { key: "night", label: "Malam", frictionMul: 1.06, brakeMul: 0.96, bonusMul: 1.06 };
}

/** Distance needed to stop when braking every DECISION_CADENCE seconds. */
export function brakeDistance(speed: number, weather: WeatherProfile, cadence = DECISION_CADENCE): number {
  let v = Math.max(0, speed);
  let d = 0;
  let guard = 0;
  while (v > 0 && guard++ < 300) {
    v = Math.max(0, v - BRAKE_STEP * weather.brakeMul);
    v = Math.max(0, v - BASE_FRICTION * weather.frictionMul * cadence);
    d += (v / 3.6) * cadence;
  }
  return d;
}

/**
 * Reference bot used for solvability: it cruises by aggression, then brakes
 * once the remaining distance fits the braking distance. Low skill stops
 * earlier (larger aim margin), high skill hugs the station centre.
 */
export function simulateBot(level: TrainLevelDef): BotResult {
  const weather = eventProfile(level.modifiers.eventBias);
  const ai = level.ai;
  const maxSpeed = level.maxSpeed || DEFAULT_MAX_SPEED;
  const cruise = Math.max(20, maxSpeed * (0.5 + 0.4 * ai.aggression));
  const tol = level.platformHalfWidth || 50;
  const aim = (1 - ai.skill) * tol * 0.55;
  const dt = 1 / 60;
  let speed = 0;
  let dist = 0;
  let t = 0;
  let cool = 0;
  while (t < 1200) {
    if (cool <= 0) {
      const remaining = level.distance - dist;
      const stopD = brakeDistance(speed, weather);
      if (remaining <= stopD + aim) speed = Math.max(0, speed - BRAKE_STEP * weather.brakeMul);
      else if (speed < cruise) speed = Math.min(maxSpeed, speed + GAS_STEP);
      cool = DECISION_CADENCE;
    }
    if (speed > 0) speed = Math.max(0, speed - BASE_FRICTION * weather.frictionMul * dt);
    dist += (speed / 3.6) * dt;
    t += dt;
    cool -= dt;
    if (speed <= 0 && Math.abs(level.distance - dist) <= tol) break;
    if (speed <= 0 && level.distance - dist > tol) speed = 1; // stopped too early: creep forward
    if (dist > level.distance + 600) break;
  }
  return { timeSec: t, errorM: dist - level.distance };
}

/** Operating cost grows with time on the track and distance travelled. */
export function operatingCost(timeSec: number, distance: number, level: TrainLevelDef): number {
  const costMul = level.modifiers.costMul || 1;
  return Math.round((timeSec * ECONOMY.costPerSec + distance * ECONOMY.costPerM) * costMul);
}

/**
 * Revenue of one trip: route fare + accuracy bonus + punctuality bonus, minus
 * operating cost, on top of the starting balance (legacy computeEarnings).
 */
export function computeEarnings(level: TrainLevelDef, errorM: number, timeSec: number): Earnings {
  const weather = eventProfile(level.modifiers.eventBias);
  const tol = Math.max(10, level.platformHalfWidth || 50);
  const incomeMul = level.modifiers.incomeMul || 1;
  const accuracy = Math.max(0, 1 - Math.abs(errorM) / tol);
  const fare = Math.round((ECONOMY.fareBase + level.distance * ECONOMY.farePerM) * incomeMul * weather.bonusMul);
  const accBonus = Math.round(ECONOMY.accuracyMax * accuracy * incomeMul);
  const punctual = Math.max(
    0,
    Math.round(((level.timeLimitSec || 0) - timeSec) * ECONOMY.punctualPerSec * incomeMul),
  );
  const cost = operatingCost(timeSec, level.distance, level);
  return {
    fare,
    accBonus,
    punctual,
    cost,
    money: Math.round((level.startMoney || 0) + fare + accBonus + punctual - cost),
  };
}

/** 0-1000 precision score: 1000 at the platform centre, 0 two tolerances away. */
export function precisionScore(level: TrainLevelDef, errorM: number): number {
  const tol = Math.max(10, level.platformHalfWidth || 50);
  return Math.max(0, Math.round(1000 - Math.abs(errorM) * (500 / tol)));
}

/**
 * Projected end balance if the train stopped right now: the HUD "SALDO".
 * The fare uses the full route distance, the cost uses the distance so far.
 */
export function projectedBalance(
  level: TrainLevelDef,
  distance: number,
  timeSec: number,
  startMoney: number,
): number {
  const weather = eventProfile(level.modifiers.eventBias);
  const tol = Math.max(10, level.platformHalfWidth || 50);
  const incomeMul = level.modifiers.incomeMul || 1;
  const fare = Math.round((ECONOMY.fareBase + level.distance * ECONOMY.farePerM) * incomeMul * weather.bonusMul);
  const accuracy = Math.max(0, 1 - Math.abs(distance - level.distance) / tol);
  const accBonus = Math.round(ECONOMY.accuracyMax * accuracy * incomeMul);
  const punctual =
    level.timeLimitSec > 0
      ? Math.max(0, Math.round((level.timeLimitSec - timeSec) * ECONOMY.punctualPerSec * incomeMul))
      : 0;
  return Math.round(startMoney + fare + accBonus + punctual - operatingCost(timeSec, distance, level));
}

/** One gas action: +5 km/h capped at the route limit. */
export function gasSpeed(level: TrainLevelDef, speed: number): number {
  return Math.min(level.maxSpeed || DEFAULT_MAX_SPEED, speed + GAS_STEP);
}

/** One brake action: -10 km/h scaled by the weather's brake grip. */
export function brakeSpeed(level: TrainLevelDef, speed: number): number {
  const weather = eventProfile(level.modifiers.eventBias);
  return Math.max(0, speed - BRAKE_STEP * weather.brakeMul);
}

/**
 * One physics tick (dt seconds): friction, speed cap, distance integration and
 * the legacy outcome checks (time out, overshoot, stopped on/off the platform).
 */
export function advanceTrain(level: TrainLevelDef, motion: TrainMotion, dt: number): TrainTick {
  const step = clamp(dt, 0, 0.1);
  const weather = eventProfile(level.modifiers.eventBias);
  let speed = motion.speed;
  if (speed > 0) speed = Math.max(0, speed - BASE_FRICTION * weather.frictionMul * step);
  speed = Math.min(speed, level.maxSpeed || DEFAULT_MAX_SPEED);
  const distance = motion.distance + (speed / 3.6) * step;
  const time = motion.time + step;
  const errorM = distance - level.distance;
  const next: TrainMotion = { speed, distance, time };

  if (level.timeLimitSec > 0 && time >= level.timeLimitSec) {
    return { motion: next, outcome: "timeout", errorM };
  }
  const overshoot = Math.max(200, (level.platformHalfWidth || 50) * 4);
  if (distance > level.distance + overshoot) {
    return { motion: next, outcome: "overshoot", errorM };
  }
  if (speed < STOP_SPEED) {
    const tol = Math.max(10, level.platformHalfWidth || 50);
    if (Math.abs(errorM) <= tol) return { motion: next, outcome: "stopped", errorM };
    if (errorM > tol) return { motion: next, outcome: "overshoot", errorM };
    // Behind the platform: the player may still accelerate again.
  }
  return { motion: next, outcome: "playing", errorM };
}

/** Settles a stop inside the platform: earnings, final balance and score. */
export function evaluateStop(level: TrainLevelDef, errorM: number, timeSec: number): StopEvaluation {
  const earnings = computeEarnings(level, errorM, timeSec);
  return { earnings, money: earnings.money, score: precisionScore(level, errorM) };
}

/** Money the reference bot would earn on this route, or null without a target. */
export function botParMoney(level: TrainLevelDef): number | null {
  if (!(level.targetMoney > 0)) return null;
  const bot = simulateBot(level);
  return computeEarnings(level, bot.errorM, bot.timeSec).money;
}

/** Structural + route problems with one level definition (empty = valid). */
export function levelProblems(level: TrainLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1 || level.id > MAX_LEVEL) {
    problems.push(`Level id is invalid: ${level.id}.`);
  }
  if (!level.name.trim()) problems.push(`Level ${level.id} has no name.`);
  if (!Number.isFinite(level.distance) || level.distance < 200 || level.distance > 20_000) {
    problems.push(`Level ${level.id} distance is out of range: ${level.distance}.`);
  }
  if (!(level.maxSpeed >= 20 && level.maxSpeed <= 200)) {
    problems.push(`Level ${level.id} max speed is out of range: ${level.maxSpeed}.`);
  }
  if (!(level.platformHalfWidth >= 5 && level.platformHalfWidth <= 200)) {
    problems.push(`Level ${level.id} platform half width is out of range: ${level.platformHalfWidth}.`);
  }
  if (!(level.timeLimitSec > 0 && level.timeLimitSec <= 1200)) {
    problems.push(`Level ${level.id} time limit is out of range: ${level.timeLimitSec}.`);
  }
  if (!(level.startMoney >= 0) || !Number.isFinite(level.startMoney)) {
    problems.push(`Level ${level.id} start money is invalid: ${level.startMoney}.`);
  }
  if (!(level.targetMoney > 0) || !Number.isFinite(level.targetMoney)) {
    problems.push(`Level ${level.id} target money is invalid: ${level.targetMoney}.`);
  }
  const mods = level.modifiers;
  if (!(mods.incomeMul >= 0.5 && mods.incomeMul <= 3)) {
    problems.push(`Level ${level.id} income multiplier is out of range: ${mods.incomeMul}.`);
  }
  if (!(mods.costMul >= 0.5 && mods.costMul <= 3)) {
    problems.push(`Level ${level.id} cost multiplier is out of range: ${mods.costMul}.`);
  }
  if (!(mods.eventBias >= -1 && mods.eventBias <= 1)) {
    problems.push(`Level ${level.id} event bias is out of range: ${mods.eventBias}.`);
  }
  if (!(level.ai.skill >= 0 && level.ai.skill <= 1)) {
    problems.push(`Level ${level.id} bot skill is out of range: ${level.ai.skill}.`);
  }
  if (!(level.ai.aggression >= 0 && level.ai.aggression <= 1)) {
    problems.push(`Level ${level.id} bot aggression is out of range: ${level.ai.aggression}.`);
  }

  const tol = Math.max(10, level.platformHalfWidth || 50);
  const bot = simulateBot(level);
  if (Math.abs(bot.errorM) > tol) {
    problems.push(`Level ${level.id} reference bot misses the platform by ${Math.round(bot.errorM)} m.`);
  }
  if (level.timeLimitSec > 0 && bot.timeSec > level.timeLimitSec) {
    problems.push(
      `Level ${level.id} time limit ${level.timeLimitSec}s is below the bot's ${bot.timeSec.toFixed(1)}s.`,
    );
  }
  const earnings = computeEarnings(level, bot.errorM, bot.timeSec);
  if (level.targetMoney > earnings.money) {
    problems.push(`Level ${level.id} target ${level.targetMoney} exceeds bot earnings ${earnings.money}.`);
  } else if (level.targetMoney > earnings.money * 0.75) {
    problems.push(
      `Level ${level.id} target ${level.targetMoney} exceeds 75% of bot earnings ${earnings.money}.`,
    );
  }
  return problems;
}

/** True when the reference bot stops on the platform in time and hits the target. */
export function isLevelSolvable(level: TrainLevelDef): boolean {
  const tol = Math.max(10, level.platformHalfWidth || 50);
  const bot = simulateBot(level);
  if (Math.abs(bot.errorM) > tol) return false;
  if (level.timeLimitSec > 0 && bot.timeSec > level.timeLimitSec) return false;
  return computeEarnings(level, bot.errorM, bot.timeSec).money >= level.targetMoney;
}

/** "Rp1.234" with Indonesian thousands separators, like the legacy fmtRp. */
export function formatMoney(value: number): string {
  const n = Math.round(Number(value) || 0);
  const grouped = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-Rp" : "Rp"}${grouped}`;
}

/** "m:ss" like the legacy fmtClock (ceil, never negative). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
