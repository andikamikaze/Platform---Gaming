/*
 * Pure Drag Strip rules, vehicle stats, Christmas-tree timing and ET physics.
 * Ported from Gaming/drag-strip.js (1280x430 world, side-scrolling quarter
 * mile, reaction time + shift quality decide the elapsed time).
 *
 * No Phaser, no DOM: shared by session.ts, the Phaser scene, the campaign
 * validator and the unit tests.
 */

export const VIEW_W = 1280;
export const VIEW_H = 430;
/** Length of the scrolling strip world in view units. */
export const WORLD = 5300;
export const START = 170;
export const FINISH = 4650;
export const SPAN = FINISH - START;
export const NOSE_OFF = 56;
export const CAM_LEAD = 430;
/** Vertical top of each lane's road band. */
export const LANE_TOP = [150, 276] as const;
/** Ground line of each lane (where the wheels sit). */
export const GROUND = [236, 362] as const;
/** Milliseconds after tree start for the three ambers. */
export const AMBERS = [600, 1100, 1600] as const;
/** Milliseconds after tree start before the first green (plus the level hold). */
export const GREEN_BASE = 2100;
/** Nobody can sit on the line forever: launch 4s after green. */
export const AUTO_SLEEP = 4000;
/** How long the throttle can sit on the limiter before a forced late shift. */
export const PIN_MS = 400;
/** Best of the legacy constants: result banner time. */
export const RESULT_MS = 2400;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Mulberry32: the seeded RNG used by the legacy generator and bot plans. */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- vehicles -------------------------------- */

export type VehicleId = "sedan" | "muscle" | "hatch" | "dragster" | "ev" | "roadster";
export type ShiftQuality = "perfect" | "good" | "late" | "bog";

export interface ShiftPenalties {
  good: number;
  late: number;
  bog: number;
}

export interface VehicleSpecs {
  hp: number;
  weight: number;
  drivetrain: string;
  year: number;
}

export interface Vehicle {
  id: VehicleId;
  name: string;
  tag: string;
  color: string;
  body: string;
  gears: number;
  /** Baseline elapsed time with a neutral launch and no penalties. */
  base: number;
  /** Top speed used for the speedometer curve. */
  top: number;
  /** Starting RPM fraction at launch. */
  launch: number;
  /** RPM fraction after a shift. */
  drop: number;
  /** RPM gain per second in each gear (length = gears). */
  rise: readonly number[];
  /** Perfect-shift RPM window. */
  band: readonly [number, number];
  /** Good-shift RPM window. */
  green: readonly [number, number];
  pen: ShiftPenalties;
  specs: VehicleSpecs;
}

/* Ported verbatim from Gaming/drag-strip.js VEHICLES. */
export const VEHICLES = [
  {
    id: "sedan",
    name: "Street Sedan",
    tag: "Balanced",
    color: "#3b82f6",
    body: "sedan",
    gears: 4,
    base: 9.1,
    top: 138,
    launch: 0.4,
    drop: 0.62,
    rise: [0.85, 0.55, 0.38, 0.26],
    band: [0.78, 0.88],
    green: [0.7, 0.92],
    pen: { good: 0.08, late: 0.25, bog: 0.4 },
    specs: { hp: 280, weight: 3200, drivetrain: "FWD", year: 2024 },
  },
  {
    id: "muscle",
    name: "Muscle V8",
    tag: "Big power",
    color: "#ef4444",
    body: "muscle",
    gears: 4,
    base: 8.95,
    top: 152,
    launch: 0.45,
    drop: 0.58,
    rise: [1.05, 0.7, 0.5, 0.36],
    band: [0.8, 0.87],
    green: [0.72, 0.91],
    pen: { good: 0.1, late: 0.3, bog: 0.5 },
    specs: { hp: 450, weight: 3800, drivetrain: "RWD", year: 1969 },
  },
  {
    id: "hatch",
    name: "Turbo Hatch",
    tag: "Easy to control",
    color: "#10b981",
    body: "hatch",
    gears: 5,
    base: 9.2,
    top: 141,
    launch: 0.4,
    drop: 0.66,
    rise: [0.95, 0.68, 0.5, 0.38, 0.3],
    band: [0.74, 0.9],
    green: [0.66, 0.94],
    pen: { good: 0.06, late: 0.18, bog: 0.3 },
    specs: { hp: 320, weight: 2800, drivetrain: "FWD", year: 2023 },
  },
  {
    id: "dragster",
    name: "Dragster",
    tag: "Extreme, hard",
    color: "#f59e0b",
    body: "dragster",
    gears: 3,
    base: 8.9,
    top: 168,
    launch: 0.5,
    drop: 0.55,
    rise: [1.3, 0.85, 0.55],
    band: [0.82, 0.875],
    green: [0.76, 0.9],
    pen: { good: 0.12, late: 0.35, bog: 0.6 },
    specs: { hp: 1100, weight: 2100, drivetrain: "RWD", year: 2024 },
  },
  {
    id: "ev",
    name: "EV Sprint",
    tag: "Instant torque",
    color: "#8b5cf6",
    body: "ev",
    gears: 2,
    base: 9.05,
    top: 146,
    launch: 0.55,
    drop: 0.7,
    rise: [0.6, 0.34],
    band: [0.76, 0.9],
    green: [0.68, 0.94],
    pen: { good: 0.07, late: 0.22, bog: 0.35 },
    specs: { hp: 670, weight: 4400, drivetrain: "AWD", year: 2024 },
  },
  {
    id: "roadster",
    name: "Roadster 60s",
    tag: "Casual, slow",
    color: "#64748b",
    body: "roadster",
    gears: 4,
    base: 9.35,
    top: 128,
    launch: 0.38,
    drop: 0.64,
    rise: [0.75, 0.5, 0.34, 0.24],
    band: [0.75, 0.89],
    green: [0.68, 0.93],
    pen: { good: 0.05, late: 0.15, bog: 0.25 },
    specs: { hp: 180, weight: 2400, drivetrain: "RWD", year: 1965 },
  },
] as const satisfies readonly Vehicle[];

export type VehicleList = typeof VEHICLES;
export type KnownVehicleId = VehicleList[number]["id"];

const VEHICLE_IDS: readonly string[] = VEHICLES.map((vehicle) => vehicle.id);

export function hasVehicleId(id: string): id is VehicleId {
  return VEHICLE_IDS.includes(id);
}

/** Looks a vehicle up by id; unknown ids fall back to the first vehicle. */
export function vehicleById(id: string): Vehicle {
  return VEHICLES.find((vehicle) => vehicle.id === id) ?? VEHICLES[0];
}

/* --------------------------- track / weather ----------------------------- */

export type TrackId = "city" | "desert" | "coastal" | "mountain" | "airport" | "neon";
export type WeatherId = "clear" | "dusk" | "night" | "rain" | "storm" | "hot" | "fog";
export type ObstacleId = "none" | "cross" | "oil" | "bump" | "traffic";

export interface TrackDef {
  id: TrackId;
  name: string;
  theme: string;
}

export interface WeatherDef {
  id: WeatherId;
  name: string;
  grip: number;
  wind: number;
  sky: readonly [string, string];
}

export interface ObstacleDef {
  id: ObstacleId;
  name: string;
  launchPenalty: number;
  rpmDrag: number;
}

/* Insertion order matters: the endless generator indexes these arrays. */
export const TRACK_IDS = ["city", "desert", "coastal", "mountain", "airport", "neon"] as const;
export const WEATHER_IDS = ["clear", "dusk", "night", "rain", "storm", "hot", "fog"] as const;
export const OBSTACLE_IDS = ["none", "cross", "oil", "bump", "traffic"] as const;

export const TRACKS: Record<TrackId, TrackDef> = {
  city: { id: "city", name: "City Strip", theme: "city" },
  desert: { id: "desert", name: "Desert Run", theme: "desert" },
  coastal: { id: "coastal", name: "Coastal Road", theme: "coastal" },
  mountain: { id: "mountain", name: "Mountain Pass", theme: "mountain" },
  airport: { id: "airport", name: "Airport Runway", theme: "airport" },
  neon: { id: "neon", name: "Neon Night", theme: "neon" },
};

export const WEATHERS: Record<WeatherId, WeatherDef> = {
  clear: { id: "clear", name: "Cerah", grip: 1.0, wind: 0.0, sky: ["#87ceeb", "#e0f2fe"] },
  dusk: { id: "dusk", name: "Senja", grip: 1.0, wind: 0.01, sky: ["#fb923c", "#fde68a"] },
  night: { id: "night", name: "Malam", grip: 0.99, wind: 0.01, sky: ["#1e293b", "#334155"] },
  rain: { id: "rain", name: "Hujan", grip: 0.95, wind: 0.02, sky: ["#64748b", "#cbd5e1"] },
  storm: { id: "storm", name: "Badai", grip: 0.92, wind: 0.04, sky: ["#475569", "#94a3b8"] },
  hot: { id: "hot", name: "Panas", grip: 0.98, wind: 0.0, sky: ["#7dd3fc", "#fef08a"] },
  fog: { id: "fog", name: "Kabut", grip: 0.97, wind: 0.01, sky: ["#cbd5e1", "#e2e8f0"] },
};

export const OBSTACLES: Record<ObstacleId, ObstacleDef> = {
  none: { id: "none", name: "Bersih", launchPenalty: 0, rpmDrag: 0 },
  cross: { id: "cross", name: "Angin Samping", launchPenalty: 0.01, rpmDrag: 0.01 },
  oil: { id: "oil", name: "Jalur Licin", launchPenalty: 0.03, rpmDrag: 0.02 },
  bump: { id: "bump", name: "Jalan Bergelombang", launchPenalty: 0.02, rpmDrag: 0.03 },
  traffic: { id: "traffic", name: "Gangguan Trafik", launchPenalty: 0.01, rpmDrag: 0.04 },
};

/* -------------------------------- levels --------------------------------- */

/** One campaign level: legacy L(...) entry or endless generator output. */
export interface DragLevelData {
  id: number;
  name: string;
  track: TrackId;
  opponent: { vehicle: VehicleId; skill?: number };
  targetEt: number;
  weather: WeatherId;
  obstacle: ObstacleId;
  endless?: boolean;
}

export function trackOf(level: DragLevelData): TrackDef {
  return TRACKS[level.track];
}

export function weatherOf(level: DragLevelData): WeatherDef {
  return WEATHERS[level.weather];
}

export function obstacleOf(level: DragLevelData): ObstacleDef {
  return OBSTACLES[level.obstacle];
}

export function opponentVehicle(level: DragLevelData): Vehicle {
  return vehicleById(level.opponent.vehicle);
}

/** Legacy bot skill curve: explicit skill for endless, level id otherwise. */
export function botSkillFor(level: DragLevelData): number {
  const explicit = level.opponent.skill;
  if (explicit !== undefined) return clamp(explicit, 0.2, 0.99);
  return clamp(0.45 + Math.min(0.45, (level.id - 1) * 0.004), 0.2, 0.99);
}

/* ------------------------------ shift rules ------------------------------- */

export interface ShiftBands {
  band: readonly [number, number];
  green: readonly [number, number];
}

export function bandsOf(vehicle: Vehicle, wide: boolean): ShiftBands {
  return wide ? { band: [0.68, 0.93], green: [0.62, 0.96] } : { band: vehicle.band, green: vehicle.green };
}

/** Legacy shiftQuality: perfect inside band, good inside green, late / bog. */
export function shiftQuality(fraction: number, vehicle: Vehicle, wide = false): ShiftQuality {
  const bands = bandsOf(vehicle, wide);
  if (fraction >= bands.band[0] && fraction <= bands.band[1]) return "perfect";
  if (fraction >= bands.green[0] && fraction <= bands.green[1]) return "good";
  return fraction > bands.green[1] ? "late" : "bog";
}

export function shiftPenalty(vehicle: Vehicle, quality: ShiftQuality): number {
  if (quality === "perfect") return 0;
  return vehicle.pen[quality];
}

/* --------------------------------- runs ---------------------------------- */

export interface RunState {
  launched: boolean;
  /** False start: launched before the green light. */
  fs: boolean;
  /** Reaction time in ms (negative is impossible: it is a false start). */
  rt: number | null;
  gear: number;
  rpm: number;
  shifts: ShiftQuality[];
  simMs: number;
  /** Time scale (approaches 3.2 once the ET is known). */
  ts: number;
  pin: number;
  et: number | null;
  p: number;
  mph: number;
  done: boolean;
}

export function createRun(): RunState {
  return {
    launched: false,
    fs: false,
    rt: null,
    gear: 1,
    rpm: 0,
    shifts: [],
    simMs: 0,
    ts: 1,
    pin: 0,
    et: null,
    p: 0,
    mph: 0,
    done: false,
  };
}

export interface EtOptions {
  isPlayer: boolean;
  nitro?: boolean;
}

/**
 * Legacy etCalc: baseline ET plus reaction-time penalty, shift penalties and
 * the weather / obstacle environment penalty, minus the nitro cheat.
 */
export function etForRun(vehicle: Vehicle, run: RunState, level: DragLevelData, options: EtOptions): number {
  let penalty = 0;
  for (const quality of run.shifts) penalty += shiftPenalty(vehicle, quality);
  const weather = weatherOf(level);
  const obstacle = obstacleOf(level);
  const envPenalty =
    (1 - weather.grip) * 1.2 +
    obstacle.rpmDrag * 0.8 +
    (options.isPlayer ? obstacle.launchPenalty * 0.3 : obstacle.launchPenalty * 0.15);
  const nitro = options.isPlayer && options.nitro ? 0.35 : 0;
  const rt = run.rt ?? 150;
  return Math.max(7.6, vehicle.base + Math.max(0, (rt - 150) / 1000) + penalty + envPenalty - nitro);
}

export interface StepOutcome {
  /** The limiter was held long enough that the session must force a late shift. */
  redlineShift: boolean;
  finished: boolean;
}

/**
 * Legacy stepRunner: rev the current gear, track the limiter pin and the
 * distance/speed display. Mutates `run`; the caller applies shifts.
 */
export function stepRun(
  run: RunState,
  vehicle: Vehicle,
  dtMs: number,
  revMultiplier: number,
  estimate: number,
): StepOutcome {
  if (!run.launched || run.fs || run.done) return { redlineShift: false, finished: false };
  if (run.et !== null) run.ts += (3.2 - run.ts) * Math.min(1, dtMs / 420);
  const scaledDt = dtMs * run.ts;
  run.simMs += scaledDt;

  const gearIndex = clamp(run.gear - 1, 0, vehicle.rise.length - 1);
  const rise = vehicle.rise[gearIndex] ?? 0.3;
  if (run.shifts.length < vehicle.gears - 1) {
    run.rpm = Math.min(1, run.rpm + (rise * revMultiplier * scaledDt) / 1000);
    if (run.rpm >= 1) {
      run.pin += scaledDt;
      if (run.pin >= PIN_MS) return { redlineShift: true, finished: false };
    } else {
      run.pin = 0;
    }
  } else {
    run.rpm = Math.min(1, run.rpm + (rise * revMultiplier * scaledDt) / 1000);
  }

  const estimateNow = run.et !== null ? run.et : estimate;
  run.p = Math.min(1, run.simMs / (estimateNow * 1000));
  const topAdjusted = Math.max(70, vehicle.top - (estimateNow - vehicle.base) * 8);
  run.mph = Math.round(22 + (topAdjusted - 22) * run.p);
  if (run.et !== null && run.simMs >= run.et * 1000) {
    run.done = true;
    run.p = 1;
    return { redlineShift: false, finished: true };
  }
  return { redlineShift: false, finished: false };
}

/** Legacy doShift bookkeeping (the ET itself is computed by the session). */
export function applyShift(run: RunState, vehicle: Vehicle, quality: ShiftQuality): boolean {
  if (run.shifts.length >= vehicle.gears - 1) return false;
  run.shifts.push(quality);
  run.gear += 1;
  run.rpm = vehicle.drop;
  run.pin = 0;
  return true;
}

/* --------------------------------- tree ---------------------------------- */

export interface RoundFields {
  /** Lane that gets the green first. */
  first: 0 | 1;
  stagger: number;
  hold: number;
}

/** Legacy roundFields with an injected RNG (deterministic per level). */
export function makeRoundFields(random: () => number): RoundFields {
  return {
    first: random() < 0.5 ? 0 : 1,
    stagger: 200 + random() * 140,
    hold: random() * 500,
  };
}

export interface BotPlan {
  rt: number;
  targets: number[];
}

/** Legacy makeBotPlan: skill decides perfect/good/late/bog shift targets. */
export function makeBotPlan(vehicle: Vehicle, skill: number, random: () => number): BotPlan {
  const targets: number[] = [];
  for (let gear = 0; gear < vehicle.gears - 1; gear += 1) {
    const roll = random();
    const perfectChance = 0.25 + skill * 0.55;
    const goodChance = perfectChance + (1 - skill) * 0.35;
    let fraction: number;
    if (roll < perfectChance) fraction = (vehicle.band[0] + vehicle.band[1]) / 2 + (random() - 0.5) * 0.02;
    else if (roll < goodChance)
      fraction = random() < 0.5 ? vehicle.green[0] + 0.02 + random() * 0.03 : vehicle.green[1] - 0.02 - random() * 0.03;
    else if (roll < goodChance + 0.08) fraction = 0.955 + random() * 0.04;
    else fraction = Math.max(0.5, vehicle.green[0] - 0.05 - random() * 0.07);
    targets.push(Math.min(0.999, fraction));
  }
  const rtBase = 220 - skill * 90;
  return { rt: Math.max(110, rtBase + random() * (120 - skill * 60)), targets };
}

/* ------------------------------- validation ------------------------------ */

export function hasTrackId(id: string): boolean {
  return (TRACK_IDS as readonly string[]).includes(id);
}

export function hasWeatherId(id: string): boolean {
  return (WEATHER_IDS as readonly string[]).includes(id);
}

export function hasObstacleId(id: string): boolean {
  return (OBSTACLE_IDS as readonly string[]).includes(id);
}

/** Structural problems with a level (empty array = valid). */
export function levelProblems(level: DragLevelData): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.id) || level.id < 1) problems.push(`Level id ${level.id} must be a positive integer.`);
  if (!hasTrackId(level.track)) problems.push(`Unknown track "${String(level.track)}".`);
  if (!hasWeatherId(level.weather)) problems.push(`Unknown weather "${String(level.weather)}".`);
  if (!hasObstacleId(level.obstacle)) problems.push(`Unknown obstacle "${String(level.obstacle)}".`);
  if (!hasVehicleId(level.opponent.vehicle)) {
    problems.push(`Unknown opponent vehicle "${String(level.opponent.vehicle)}".`);
  }
  const skill = level.opponent.skill;
  if (skill !== undefined && (!Number.isFinite(skill) || skill < 0 || skill > 1)) {
    problems.push(`Opponent skill ${String(skill)} must be between 0 and 1.`);
  }
  if (!Number.isFinite(level.targetEt) || level.targetEt < 7.5 || level.targetEt > 20) {
    problems.push(`Target ET ${level.targetEt} is out of range.`);
  }
  return problems;
}

/** Expected shift penalty for a bot of the given skill. */
export function expectedShiftPenalty(vehicle: Vehicle, skill: number): number {
  const perfect = Math.min(1, 0.25 + skill * 0.55);
  const good = Math.min(1, perfect + (1 - skill) * 0.35);
  const late = Math.min(Math.max(0, 1 - good), 0.08);
  const bog = Math.max(0, 1 - good - late);
  return (good - perfect) * vehicle.pen.good + late * vehicle.pen.late + bog * vehicle.pen.bog;
}

/** Expected ET of the bot from the legacy skill curve. */
export function expectedBotEt(level: DragLevelData): number {
  const vehicle = opponentVehicle(level);
  const skill = botSkillFor(level);
  const weather = weatherOf(level);
  const obstacle = obstacleOf(level);
  const rt = Math.max(110, 220 - skill * 90 + 0.5 * (120 - skill * 60));
  const environment =
    (1 - weather.grip) * 1.2 + obstacle.rpmDrag * 0.8 + obstacle.launchPenalty * 0.15;
  return Math.max(
    7.6,
    vehicle.base +
      Math.max(0, (rt - 150) / 1000) +
      expectedShiftPenalty(vehicle, skill) * (vehicle.gears - 1) +
      environment,
  );
}

/** Best ET any vehicle can reach with a perfect launch and perfect shifts. */
export function bestPlayerEt(level: DragLevelData): number {
  const weather = weatherOf(level);
  const obstacle = obstacleOf(level);
  const environment =
    (1 - weather.grip) * 1.2 + obstacle.rpmDrag * 0.8 + obstacle.launchPenalty * 0.3;
  let best = Infinity;
  for (const vehicle of VEHICLES) best = Math.min(best, Math.max(7.6, vehicle.base + environment));
  return best;
}

/**
 * A drag level is solvable when the geometry is valid and the best possible
 * player ET beats the bot's expected ET (the race is skill based, so this is
 * the conservative "you can win it" guarantee).
 */
export function isLevelSolvable(level: DragLevelData): boolean {
  if (levelProblems(level).length > 0) return false;
  return bestPlayerEt(level) <= expectedBotEt(level);
}

/** Legacy HUD ET format: two decimals. */
export function formatEt(value: number | null): string {
  return value === null ? "\u2013" : value.toFixed(2);
}
