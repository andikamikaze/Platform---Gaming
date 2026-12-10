/*
 * Pure Hill Climb rules, terrain generation, physics and bot AI. Ported 1:1
 * from Gaming/hill-climb.js (view height 420, ground line 310, gravity
 * 620 px/s^2, drag 0.26/s) so the migrated game drives like the legacy SVG
 * version.
 *
 * No Phaser, no DOM: shared by the play session, the Phaser scene, the
 * campaign validator and the unit tests.
 */

export const VIEW_W = 960;
export const VIEW_H = 420;
/** Ground line of the legacy world. */
export const BASE = 310;
export const G = 620;
/** Acceleration along the slope, px/s^2. */
export const SLOPE_G = 130;
export const DRAG = 0.26;
export const BRAKE_F = 240;
export const V_MIN = -80;
/** Tilt control in the air, deg/s. */
export const AIR_ROT = 140;
export const COUNTDOWN = 3;
/** Release delay of the second rider, seconds. */
export const HEAD_START = 0.9;
export const STUN_TIME = 1.5;
export const FUEL_GAS = 6;
export const FUEL_IDLE = 0.7;
export const CAN_FUEL = 26;
export const PICK_R = 26;
export const MAGNET_R = 150;
/** Half the car height: the chassis sits 17px above the ground. */
export const CAR_HALF_H = 17;
export const CAMPAIGN_LEVELS = 100;
/** Fixed simulation step (the legacy game ran on requestAnimationFrame). */
export const STEP_DT = 1 / 60;
export const STEP_MS = 1000 / 60;

export type Seat = 0 | 1;
export type Weather = "clear" | "cloudy" | "dusk" | "windy" | "rain";

export const WEATHERS: readonly Weather[] = ["clear", "cloudy", "dusk", "windy", "rain"];

/** One legacy campaign tuning entry (or a generated endless entry). */
export interface HillLevel {
  id: number;
  name: string;
  seed: number;
  len: number;
  seg: number;
  /** Maximum terrain grade hint (0.2-0.88). */
  slope: number;
  targetTime: number;
  /** Bot skill 0-1. */
  bot: number;
  weather: Weather;
  coinEvery: number;
  canEvery: number;
  endless?: boolean;
}

export interface TrackItem {
  kind: "coin" | "can";
  x: number;
  y: number;
}

/** A generated track: the terrain function plus everything on it. */
export interface Track {
  seed: number;
  level: number;
  weather: Weather;
  targetTime: number;
  bot: number;
  len: number;
  seg: number;
  heights: readonly number[];
  items: readonly TrackItem[];
  groundY(x: number): number;
  slopeAt(x: number): number;
}

export interface Car {
  x: number;
  y: number;
  /** Speed along the ground, px/s. */
  s: number;
  vx: number;
  vy: number;
  /** Chassis angle, degrees. */
  a: number;
  air: boolean;
  fuel: number;
  stun: number;
  stall: number;
  /** Released from the start line. */
  rel: boolean;
  fin: boolean;
  dnf: boolean;
}

export interface UpgradeLevels {
  engine: number;
  tank: number;
  armor: number;
}

export const UPGRADES = {
  engine: { label: "Engine", max: [230, 265, 300, 340], accel: [130, 148, 166, 186], cost: [0, 18, 42, 75] },
  tank: { label: "Fuel tank", cap: [100, 130, 165, 200], cost: [0, 14, 34, 60] },
  armor: { label: "Suspension", tol: [50, 58, 66, 75], cost: [0, 16, 38, 68] },
} as const;

export type UpgradeKey = keyof typeof UPGRADES;
export const UPGRADE_KEYS: readonly UpgradeKey[] = ["engine", "tank", "armor"];
export const MAX_UPGRADE = 3;

export function emptyUpgrades(): UpgradeLevels {
  return { engine: 0, tank: 0, armor: 0 };
}

/** Reads a value from an upgrade table, clamped to its level range. */
export function upgradeValue(values: readonly number[], level: number): number {
  const index = Math.max(0, Math.min(values.length - 1, Math.floor(level)));
  return values[index] ?? values[0] ?? 0;
}

export function upgradeCost(key: UpgradeKey, nextLevel: number): number {
  return upgradeValue(UPGRADES[key].cost, nextLevel);
}

export type CheatKey = "infFuel" | "noCrash" | "turbo" | "magnet" | "lowGrav";
export type Cheats = Record<CheatKey, boolean>;

export const CHEAT_KEYS: readonly CheatKey[] = ["infFuel", "noCrash", "turbo", "magnet", "lowGrav"];

export function emptyCheats(): Cheats {
  return { infFuel: false, noCrash: false, turbo: false, magnet: false, lowGrav: false };
}

export function anyCheat(cheats: Cheats): boolean {
  return CHEAT_KEYS.some((key) => cheats[key]);
}

export type RaceEvent =
  | { type: "coin"; seat: Seat; x: number; y: number }
  | { type: "can"; seat: Seat; x: number; y: number }
  | { type: "crash"; seat: Seat; x: number; y: number }
  | { type: "finish"; seat: Seat }
  | { type: "dnf"; seat: Seat };

export interface CarStats {
  max: number;
  accel: number;
}

export interface RaceWorld {
  track: Track;
  cars: [Car, Car];
  /** Item indexes already collected (shared by both cars, like the legacy gotSet). */
  got: Set<number>;
  coins: [number, number];
  cheats: Cheats;
  upgrades: UpgradeLevels;
  botSkill: number;
  events: RaceEvent[];
}

export interface RaceOptions {
  cheats?: Partial<Cheats>;
  upgrades?: UpgradeLevels;
  botSkill?: number;
}

export interface RaceOutcome {
  winner: Seat;
  reason: "flag" | "stall";
}

export interface DriveInput {
  gas: boolean;
  brake: boolean;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function deg(radians: number): number {
  return (radians * 180) / Math.PI;
}

/** Wraps an angle difference in degrees to (-180, 180]. */
export function angDiff(delta: number): number {
  return (((delta % 360) + 540) % 360) - 180;
}

/** Legacy seeded RNG (mulberry32). */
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

/**
 * Builds the deterministic terrain from a level definition. The sequence of
 * RNG calls is identical to the legacy implementation, so every seed produces
 * exactly the same hills, coins and fuel cans.
 */
export function makeTrack(cfg: HillLevel): Track {
  const seed = cfg.seed >>> 0;
  const random = mulberry32(seed);
  const len = Math.max(1200, Math.trunc(cfg.len) || 4200);
  const seg = Math.max(60, Math.trunc(cfg.seg) || 88);
  const maxSlope = Math.min(0.88, Math.max(0.2, Number(cfg.slope) || 0.4));
  const maxDh = maxSlope * ((2 * seg) / Math.PI) * 0.92;
  const count = Math.ceil((len + 420) / seg) + 1;
  const heights: number[] = new Array<number>(count).fill(BASE);
  const flatUntil = Math.ceil(len / seg) + 1;
  for (let i = 2; i < count; i += 1) {
    const previous = heights[i - 1] ?? BASE;
    if (i >= flatUntil) {
      heights[i] = previous;
      continue;
    }
    const r1 = random();
    const r2 = random();
    const r3 = random();
    let dh = 0;
    if (r1 >= 0.18) {
      const magnitude = maxDh * (0.3 + 0.7 * r2);
      const before = heights[i - 2] ?? BASE;
      const prevDir = Math.sign(previous - before || 1);
      dh = (r3 < 0.62 ? -prevDir : prevDir) * magnitude;
    }
    heights[i] = clamp(previous + dh, BASE - 150, BASE + 70);
  }

  const groundY = (x: number): number => {
    const cx = clamp(x, 0, (count - 1) * seg - 0.001);
    const index = Math.floor(cx / seg);
    const t = (cx - index * seg) / seg;
    const from = heights[index] ?? BASE;
    const to = heights[index + 1] ?? from;
    return from + ((to - from) * (1 - Math.cos(Math.PI * t))) / 2;
  };
  const slopeAt = (x: number): number => Math.atan2(groundY(x + 5) - groundY(x - 5), 10);

  const items: TrackItem[] = [];
  const coinEvery = Math.max(45, Math.trunc(cfg.coinEvery) || 70);
  const canEvery = Math.max(280, Math.trunc(cfg.canEvery) || 560);
  for (let d = 130; d < len - 160; d += coinEvery * (0.7 + random() * 0.6)) {
    items.push({ kind: "coin", x: d, y: groundY(d) - (26 + random() * 46) });
  }
  for (let d = 380; d < len - 220; d += canEvery * (0.85 + random() * 0.3)) {
    items.push({ kind: "can", x: d, y: groundY(d) - 24 });
  }

  return {
    seed,
    level: cfg.id || 0,
    weather: cfg.weather || "clear",
    targetTime: cfg.targetTime || 0,
    bot: cfg.bot || 0.85,
    len,
    seg,
    heights,
    items,
    groundY,
    slopeAt,
  };
}

export function fuelCap(upgrades: UpgradeLevels): number {
  return upgradeValue(UPGRADES.tank.cap, upgrades.tank);
}

export function armorTolerance(upgrades: UpgradeLevels): number {
  return upgradeValue(UPGRADES.armor.tol, upgrades.armor);
}

export function engineStats(upgrades: UpgradeLevels): CarStats {
  return {
    max: upgradeValue(UPGRADES.engine.max, upgrades.engine),
    accel: upgradeValue(UPGRADES.engine.accel, upgrades.engine),
  };
}

/** Bot car stats: the engine table scaled by the level's bot skill. */
export function botStats(upgrades: UpgradeLevels, skill: number): CarStats {
  return {
    max: upgradeValue(UPGRADES.engine.max, upgrades.engine) * skill,
    accel: upgradeValue(UPGRADES.engine.accel, upgrades.engine) * (0.85 + skill * 0.15),
  };
}

export function statsFor(world: RaceWorld, seat: Seat): CarStats {
  if (seat === 1) return botStats(world.upgrades, world.botSkill);
  return engineStats(world.upgrades);
}

export function createCar(track: Track, seat: Seat, upgrades: UpgradeLevels): Car {
  return {
    x: 30,
    y: track.groundY(30) - CAR_HALF_H,
    s: 0,
    vx: 0,
    vy: 0,
    a: deg(track.slopeAt(30)),
    air: false,
    fuel: seat === 1 ? 9999 : fuelCap(upgrades),
    stun: 0,
    stall: 0,
    rel: false,
    fin: false,
    dnf: false,
  };
}

/** Builds a fresh two-car race on a track. */
export function createRace(track: Track, options: RaceOptions = {}): RaceWorld {
  const upgrades = options.upgrades ?? emptyUpgrades();
  const cheats = { ...emptyCheats(), ...options.cheats };
  return {
    track,
    cars: [createCar(track, 0, upgrades), createCar(track, 1, upgrades)],
    got: new Set<number>(),
    coins: [0, 0],
    cheats,
    upgrades,
    botSkill: clamp(options.botSkill ?? 0.85, 0, 1),
    events: [],
  };
}

/** Speed update on the ground: gas / brake / gravity along the slope / drag. */
export function stepGround(
  speed: number,
  gas: boolean,
  brake: boolean,
  dt: number,
  stats: CarStats,
  slope: number,
  turbo: boolean,
): number {
  const max = stats.max * (turbo ? 1.35 : 1);
  let v = speed;
  if (gas) v += stats.accel * (turbo ? 1.6 : 1) * dt;
  if (brake) v -= BRAKE_F * dt;
  // Uphill slows down, downhill speeds up.
  v += Math.sin(slope) * SLOPE_G * dt;
  v *= 1 - DRAG * dt;
  return clamp(v, V_MIN, max);
}

export function projectSpeed(vx: number, vy: number, slope: number): number {
  return vx * Math.cos(slope) + vy * Math.sin(slope);
}

/**
 * One physics tick for one car, ported 1:1 from the legacy stepCar: ground
 * riding, crest take-off, air rotation, crash on a bad landing, fuel stall,
 * pickups and the finish line.
 */
export function stepCar(world: RaceWorld, seat: Seat, dt: number, input: DriveInput): void {
  const car = world.cars[seat];
  if (!car.rel || car.fin || car.dnf) return;
  const track = world.track;
  const bot = seat === 1;
  const player = seat === 0;
  const cheats = world.cheats;

  if (car.stun > 0) {
    car.stun = Math.max(0, car.stun - dt);
    car.s *= Math.max(0, 1 - 4 * dt);
    car.air = false;
    car.y = track.groundY(car.x) - CAR_HALF_H;
    car.a += angDiff(deg(track.slopeAt(car.x)) - car.a) * Math.min(1, 10 * dt);
    return;
  }

  const stats = statsFor(world, seat);
  const turbo = player && cheats.turbo;
  const grav = player && cheats.lowGrav ? G * 0.55 : G;

  if (!bot && !(player && cheats.infFuel)) {
    car.fuel = Math.max(0, car.fuel - (input.gas && car.fuel > 0 ? FUEL_GAS : FUEL_IDLE) * dt);
  }
  const canGas = input.gas && (bot || car.fuel > 0);
  const slope = track.slopeAt(car.x);

  if (!car.air) {
    car.s = stepGround(car.s, canGas, input.brake, dt, stats, slope, turbo);
    car.a += angDiff(deg(slope) - car.a) * Math.min(1, 12 * dt);
    const nextX = car.x + Math.cos(slope) * car.s * dt;
    // Take off when the crest curvature needs more than gravity.
    const yp = (track.groundY(car.x + 3) - track.groundY(car.x - 3)) / 6;
    const ypp =
      (track.groundY(car.x + 3) - 2 * track.groundY(car.x) + track.groundY(car.x - 3)) / 9;
    const kappa = ypp / Math.pow(1 + yp * yp, 1.5);
    if (car.s * car.s * kappa > 0.92 * G && car.s > 60) {
      car.air = true;
      car.vx = Math.cos(slope) * car.s;
      car.vy = Math.sin(slope) * car.s;
      car.x = nextX;
    } else {
      car.x = nextX;
      car.y = track.groundY(nextX) - CAR_HALF_H;
    }
    if (car.x < 8) {
      car.x = 8;
      if (car.s < 0) car.s = 0;
    }
  } else {
    const rot = (canGas ? -AIR_ROT : 0) + (input.brake ? AIR_ROT : 0);
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.vy += grav * dt;
    car.a += rot * dt;
    const ground = track.groundY(car.x);
    if (car.y >= ground - CAR_HALF_H) {
      const landingSlope = track.slopeAt(car.x);
      const landingDeg = deg(landingSlope);
      const tolerance = bot ? upgradeValue(UPGRADES.armor.tol, 0) : armorTolerance(world.upgrades);
      const noCrash = player && cheats.noCrash;
      if (Math.abs(angDiff(car.a - landingDeg)) > tolerance && !noCrash) {
        car.stun = STUN_TIME;
        car.s = 0;
        car.air = false;
        car.y = ground - CAR_HALF_H;
        car.a = landingDeg;
        world.events.push({ type: "crash", seat, x: car.x, y: car.y });
      } else {
        car.air = false;
        car.s = clamp(projectSpeed(car.vx, car.vy, landingSlope), V_MIN, stats.max * (turbo ? 1.35 : 1));
        car.y = ground - CAR_HALF_H;
        if (noCrash) car.a = landingDeg;
      }
    }
  }

  if (!bot && !car.air && car.fuel <= 0 && Math.abs(car.s) < 5) {
    car.stall += dt;
    if (car.stall > 2.5) {
      car.dnf = true;
      world.events.push({ type: "dnf", seat });
    }
  } else {
    car.stall = 0;
  }

  const radius = player && cheats.magnet ? MAGNET_R : PICK_R;
  const centerY = car.air ? car.y : track.groundY(car.x) - CAR_HALF_H;
  for (let index = 0; index < track.items.length; index += 1) {
    if (world.got.has(index)) continue;
    const item = track.items[index];
    if (!item) continue;
    const dx = item.x - car.x;
    const dy = item.y - centerY;
    if (dx * dx + dy * dy >= radius * radius) continue;
    world.got.add(index);
    if (item.kind === "coin") {
      world.coins[seat] += 1;
      world.events.push({ type: "coin", seat, x: item.x, y: item.y });
    } else {
      if (!bot) car.fuel = Math.min(fuelCap(world.upgrades), car.fuel + CAN_FUEL);
      world.events.push({ type: "can", seat, x: item.x, y: item.y });
    }
  }

  if (car.x >= track.len) {
    car.fin = true;
    car.x = Math.min(car.x, track.len + 30);
    world.events.push({ type: "finish", seat });
  }
}

function predictSlope(track: Track, car: Car): number {
  for (let t = 0.05; t < 1.8; t += 0.05) {
    const px = car.x + car.vx * t;
    const py = car.y + car.vy * t + 0.5 * G * t * t;
    if (py >= track.groundY(px) - CAR_HALF_H) return deg(track.slopeAt(px));
  }
  return deg(track.slopeAt(car.x + 120));
}

/**
 * Bot driver, ported 1:1 from the legacy botThink: correct the tilt in the air
 * toward the predicted landing slope, and brake before a steep upcoming rise
 * when already fast.
 */
export function driverThink(world: RaceWorld, seat: Seat, skill: number): DriveInput {
  const car = world.cars[seat];
  if (!car.rel || car.fin || car.dnf || car.stun > 0) return { gas: false, brake: false };
  const stats = statsFor(world, seat);
  if (car.air) {
    const error = angDiff(predictSlope(world.track, car) - car.a);
    const threshold = 5 + (1 - skill) * 20;
    return { gas: error < -threshold, brake: error > threshold };
  }
  const ahead = world.track.slopeAt(car.x + 90) - world.track.slopeAt(car.x + 8);
  if (ahead > 0.45 && car.s > stats.max * 0.72) {
    return { gas: false, brake: car.s > stats.max * 0.92 };
  }
  return { gas: true, brake: false };
}

/** Winner when one car finished or ran dry; null while the race continues. */
export function resolveRace(world: RaceWorld): RaceOutcome | null {
  const [a, b] = world.cars;
  if (a.fin || b.fin) {
    const winner: Seat = a.fin && b.fin ? (a.x >= b.x ? 0 : 1) : a.fin ? 0 : 1;
    return { winner, reason: "flag" };
  }
  if (a.dnf || b.dnf) {
    const winner: Seat = a.dnf && b.dnf ? (a.x >= b.x ? 0 : 1) : a.dnf ? 1 : 0;
    return { winner, reason: "stall" };
  }
  return null;
}

export interface RideSimulation {
  finished: boolean;
  time: number;
  x: number;
  crashes: number;
}

/**
 * Headless perfect-rider simulation used by the campaign validator. Fuel is
 * unlimited because collecting cans is a driving skill, not a level property;
 * crashes are counted but (like in the legacy game) only stun the rider.
 */
export function simulateRide(
  track: Track,
  options: { skill?: number; maxSeconds?: number } = {},
): RideSimulation {
  const skill = clamp(options.skill ?? 1, 0, 1);
  const world = createRace(track, { cheats: { infFuel: true }, botSkill: skill });
  const car = world.cars[0];
  car.rel = true;
  const limit = options.maxSeconds ?? 120;
  let time = 0;
  let crashes = 0;
  while (time < limit && !car.fin) {
    stepCar(world, 0, STEP_DT, driverThink(world, 0, skill));
    for (const event of world.events) if (event.type === "crash") crashes += 1;
    world.events.length = 0;
    time += STEP_DT;
  }
  return {
    finished: car.fin,
    time: Math.round(time * 100) / 100,
    x: Math.round(car.x * 10) / 10,
    crashes,
  };
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: HillLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push("Seed must be an unsigned 32-bit integer.");
  }
  if (!Number.isFinite(level.len) || level.len < 1200 || level.len > 12000) {
    problems.push(`Track length ${level.len} must be between 1200 and 12000.`);
  }
  if (!Number.isFinite(level.seg) || level.seg < 60 || level.seg > 120) {
    problems.push(`Segment size ${level.seg} must be between 60 and 120.`);
  }
  if (!Number.isFinite(level.slope) || level.slope < 0.2 || level.slope > 0.88) {
    problems.push(`Slope ${level.slope} must be between 0.2 and 0.88.`);
  }
  if (!Number.isFinite(level.targetTime) || level.targetTime <= 0 || level.targetTime > 600) {
    problems.push(`Target time ${level.targetTime} is out of range.`);
  }
  if (!Number.isFinite(level.bot) || level.bot <= 0.4 || level.bot > 1) {
    problems.push(`Bot skill ${level.bot} must be in (0.4, 1].`);
  }
  if (!WEATHERS.includes(level.weather)) problems.push(`Unknown weather "${String(level.weather)}".`);
  if (!Number.isFinite(level.coinEvery) || level.coinEvery < 45 || level.coinEvery > 200) {
    problems.push(`Coin spacing ${level.coinEvery} is out of range.`);
  }
  if (!Number.isFinite(level.canEvery) || level.canEvery < 280 || level.canEvery > 1200) {
    problems.push(`Can spacing ${level.canEvery} is out of range.`);
  }
  if (problems.length > 0) return problems;

  const track = makeTrack(level);
  for (let x = 0; x <= track.len; x += Math.max(20, track.seg / 4)) {
    const y = track.groundY(x);
    if (!Number.isFinite(y) || y < BASE - 160 || y > BASE + 80) {
      problems.push(`Ground height ${y.toFixed(1)} at x=${x.toFixed(0)} is out of range.`);
      break;
    }
  }
  if (track.items.length === 0) problems.push("Track has no pickups.");
  if (!track.items.some((item) => item.kind === "coin")) problems.push("Track has no coins.");
  if (!track.items.some((item) => item.kind === "can")) problems.push("Track has no fuel cans.");
  for (const item of track.items) {
    if (!Number.isFinite(item.x) || item.x < 0 || item.x > track.len) {
      problems.push(`A ${item.kind} sits outside the track.`);
      break;
    }
    const ground = track.groundY(item.x);
    if (!Number.isFinite(item.y) || item.y < ground - 100 || item.y > ground + 5) {
      problems.push(`A ${item.kind} has an invalid height.`);
      break;
    }
  }
  return problems;
}

/**
 * A level is solvable when the geometry is valid and the perfect rider can
 * finish the track with the level-0 car. Races are skill based, so this is the
 * conservative guarantee that the finish line is reachable at all.
 */
export function isLevelSolvable(level: HillLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return simulateRide(makeTrack(level)).finished;
}

/** Legacy HUD time format: one decimal plus "s". */
export function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds)) return "\u2013";
  return `${seconds.toFixed(1)}s`;
}
