/*
 * Courier Company Empire - pure rules and economy, ported from
 * Gaming/courier-company-empire.js. No Phaser, no DOM: the Phaser scene
 * renders this state, the campaign session drives it and the unit tests
 * exercise it headlessly.
 *
 * The legacy game is a real-time courier tycoon: buy packages on the market,
 * dispatch idle vehicles, deliver to the destination city for a reward and
 * reinvest in the fleet before the level clock runs out. Every random roll
 * goes through a seeded RNG stored in the state so runs stay deterministic.
 */

/* --------------------------------- vocabulary --------------------------------- */

export type VehicleType = "motor" | "mobil" | "truk";
export type PackageSize = "small" | "medium" | "large";
export type CourierPhase = "ready" | "play" | "over";
export type CourierEndReason = "target" | "time";

export interface City {
  id: string;
  name: string;
  x: number;
  y: number;
}

/** Five-city archipelago map (legacy 960x540 coordinates). */
export const CITIES: readonly City[] = [
  { id: "jkt", name: "Jakarta", x: 150, y: 300 },
  { id: "bdg", name: "Bandung", x: 250, y: 380 },
  { id: "smg", name: "Semarang", x: 450, y: 250 },
  { id: "sby", name: "Surabaya", x: 650, y: 350 },
  { id: "mks", name: "Makassar", x: 800, y: 400 },
];

export function cityById(id: string): City | null {
  return CITIES.find((city) => city.id === id) ?? null;
}

export interface VehicleTypeDef {
  name: string;
  /** Pixels moved per 100 ms tick. */
  speed: number;
  capacity: number;
  cost: number;
  color: number;
}

export const VEHICLE_TYPES: Record<VehicleType, VehicleTypeDef> = {
  motor: { name: "Motor", speed: 1.5, capacity: 1, cost: 1000, color: 0xfbbf24 },
  mobil: { name: "Mobil", speed: 3, capacity: 3, cost: 4000, color: 0x3b82f6 },
  truk: { name: "Truk", speed: 2, capacity: 6, cost: 10000, color: 0xef4444 },
};

export const VEHICLE_TYPE_IDS: readonly VehicleType[] = ["motor", "mobil", "truk"];

export interface PackageTypeDef {
  name: string;
  capacity: number;
  rewardMult: number;
}

export const PACKAGE_TYPES: Record<PackageSize, PackageTypeDef> = {
  small: { name: "Kecil", capacity: 1, rewardMult: 1 },
  medium: { name: "Sedang", capacity: 2, rewardMult: 1.8 },
  large: { name: "Besar", capacity: 4, rewardMult: 3 },
};

export const SIZE_ORDER: readonly PackageSize[] = ["small", "medium", "large"];

export const SIZE_COLORS: Record<PackageSize, number> = {
  small: 0x22c55e,
  medium: 0xf59e0b,
  large: 0xef4444,
};

/** Legacy game-loop cadence: one simulation tick every 100 ms. */
export const TICK_MS = 100;
/** One in-game day passes every 60 seconds of play. */
export const DAY_TICKS = 600;

/* ---------------------------------- level data ---------------------------------- */

export interface CourierModifiers {
  incomeMul: number;
  costMul: number;
  eventBias: number;
}

export interface CourierMarket {
  /** 0..1, biases package quality toward larger parcels. */
  skill: number;
  /** 0..1, shortens how long packages stay on the market. */
  aggression: number;
}

/** One campaign level. Plain serialisable data (see levels.ts). */
export interface CourierLevel {
  id: number;
  name: string;
  seed: number;
  startMoney: number;
  targetMoney: number;
  timeLimitSec: number;
  modifiers: CourierModifiers;
  ai: CourierMarket;
  note: string;
  endless?: boolean;
}

/* ------------------------------------- state ------------------------------------- */

export interface CourierVehicle {
  id: string;
  type: VehicleType;
  x: number;
  y: number;
  targetCityId: string | null;
  carrying: number;
  maxCapacity: number;
}

export interface CourierPackage {
  id: string;
  fromId: string;
  toId: string;
  size: PackageSize;
  capacity: number;
  reward: number;
  /** Remaining lifetime in ticks while the package waits on the market. */
  timeLeft: number;
}

export interface ActivePackage extends CourierPackage {
  assignedVehicleId: string;
}

export interface CourierStats {
  delivered: number;
  earned: number;
  spent: number;
}

export interface CourierResultState {
  win: boolean;
  reason: CourierEndReason;
  level: number;
}

export interface CourierState {
  level: number;
  levelName: string;
  levelNote: string;
  endless: boolean;
  seed: number;
  rngSeed: number;
  money: number;
  day: number;
  tick: number;
  vehicles: CourierVehicle[];
  /** Packages currently loaded onto a vehicle. */
  packages: ActivePackage[];
  /** Packages waiting on the market. */
  availablePackages: CourierPackage[];
  target: number;
  timeLimitMs: number;
  timeLeftMs: number;
  elapsedMs: number;
  mods: CourierModifiers;
  market: CourierMarket;
  spawnEvery: number;
  phase: CourierPhase;
  result: CourierResultState | null;
  idSeq: number;
  stats: CourierStats;
  cheated: boolean;
  /** Bumped on structural changes so the view knows when to rebuild. */
  rev: number;
}

/* ----------------------------------- utilities ----------------------------------- */

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Legacy mulberry32 used by the endless level generator. */
export function mulberry32(seedValue: number): () => number {
  let state = seedValue >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Legacy LCG stored in the state so runs stay deterministic and serialisable. */
export function nextRandom(state: CourierState): number {
  state.rngSeed = (Math.imul(state.rngSeed >>> 0, 1664525) + 1013904223) >>> 0;
  return state.rngSeed / 4294967296;
}

export function bump(state: CourierState): void {
  state.rev += 1;
}

function uid(state: CourierState, prefix: string): string {
  state.idSeq += 1;
  return `${prefix}${state.idSeq}`;
}

/** "Rp1.234" without locale dependencies (legacy used toLocaleString("id-ID")). */
export function formatRp(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `Rp${sign}${digits}`;
}

/** "m:ss" countdown, rounded up like the legacy overlay clock. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/* --------------------------------- level / state -------------------------------- */

export function searchCost(state: CourierState): number {
  return Math.round(100 * state.mods.costMul);
}

export function vehicleCost(state: CourierState, type: VehicleType): number {
  return Math.round(VEHICLE_TYPES[type].cost * state.mods.costMul);
}

export function makeVehicle(state: CourierState, type: VehicleType): CourierVehicle {
  const def = VEHICLE_TYPES[type];
  const home = CITIES[0] ?? { id: "jkt", name: "Jakarta", x: 150, y: 300 };
  return {
    id: uid(state, "v"),
    type,
    x: home.x,
    y: home.y,
    targetCityId: null,
    carrying: 0,
    maxCapacity: def.capacity,
  };
}

/** Builds the level state exactly like the legacy startLevel(). */
export function createCourierState(level: CourierLevel): CourierState {
  const state: CourierState = {
    level: level.id,
    levelName: level.name,
    levelNote: level.note,
    endless: Boolean(level.endless),
    seed: level.seed >>> 0,
    rngSeed: level.seed >>> 0,
    money: level.startMoney,
    day: 1,
    tick: 0,
    vehicles: [],
    packages: [],
    availablePackages: [],
    target: level.targetMoney,
    timeLimitMs: level.timeLimitSec * 1000,
    timeLeftMs: level.timeLimitSec * 1000,
    elapsedMs: 0,
    mods: { ...level.modifiers },
    market: { ...level.ai },
    spawnEvery: Math.max(300, Math.min(900, Math.round(500 / (1 + 0.3 * level.modifiers.eventBias)))),
    phase: "ready",
    result: null,
    idSeq: 0,
    stats: { delivered: 0, earned: 0, spent: 0 },
    cheated: false,
    rev: 0,
  };
  state.vehicles.push(makeVehicle(state, "motor"));
  return state;
}

export function beginLevel(state: CourierState): boolean {
  if (state.phase !== "ready") return false;
  state.phase = "play";
  bump(state);
  return true;
}

/* ----------------------------------- actions ------------------------------------- */

/** Legacy package quality roll, biased by the level's market skill. */
export function pickPackageSize(state: CourierState): PackageSize {
  const skill = state.market.skill;
  const bias = state.mods.eventBias;
  const wLarge = clamp(0.14 + 0.1 * skill + 0.07 * bias, 0.06, 0.42);
  const wMedium = clamp(0.3 + 0.04 * skill, 0.2, 0.45);
  const wSmall = Math.max(0.12, 1 - wLarge - wMedium);
  const roll = nextRandom(state) * (wSmall + wMedium + wLarge);
  if (roll < wSmall) return "small";
  if (roll < wSmall + wMedium) return "medium";
  return "large";
}

/**
 * "Cari Paket": pays the search cost and puts one package on the market.
 * `free` skips the cost for the cheat dialog. Returns false when broke.
 */
export function spawnPackage(state: CourierState, free = false): boolean {
  const cost = searchCost(state);
  if (!free) {
    if (state.money < cost) return false;
    state.money -= cost;
    state.stats.spent += cost;
  }
  const from = CITIES[Math.floor(nextRandom(state) * CITIES.length)];
  if (!from) return false;
  let to = CITIES[Math.floor(nextRandom(state) * CITIES.length)];
  let attempts = 0;
  while ((!to || to.id === from.id) && attempts < 50) {
    to = CITIES[Math.floor(nextRandom(state) * CITIES.length)];
    attempts += 1;
  }
  if (!to || to.id === from.id) return false;

  const size = pickPackageSize(state);
  const type = PACKAGE_TYPES[size];
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const reward = Math.floor(distance * 10 * type.rewardMult * state.mods.incomeMul + nextRandom(state) * 200);
  const timeLeft = Math.max(30, Math.floor((distance * 2 + 150) * (1 - 0.25 * state.market.aggression)));
  state.availablePackages.push({
    id: uid(state, "pkg_"),
    fromId: from.id,
    toId: to.id,
    size,
    capacity: type.capacity,
    reward,
    timeLeft,
  });
  bump(state);
  return true;
}

export function buyVehicle(state: CourierState, type: VehicleType): boolean {
  const cost = vehicleCost(state, type);
  if (state.money < cost) return false;
  state.money -= cost;
  state.stats.spent += cost;
  state.vehicles.push(makeVehicle(state, type));
  bump(state);
  return true;
}

/**
 * "Kirim Semua": assigns market packages to idle vehicles with enough spare
 * capacity. Legacy quirk kept on purpose: one vehicle may take several
 * packages and its target becomes the last package's destination.
 */
export function dispatchAll(state: CourierState): number {
  const idleVehicles = state.vehicles.filter((vehicle) => vehicle.targetCityId === null);
  let dispatched = 0;
  for (const pkg of [...state.availablePackages]) {
    if (idleVehicles.length === 0) break;
    const vehicle = idleVehicles.find((candidate) => candidate.maxCapacity - candidate.carrying >= pkg.capacity);
    if (!vehicle) continue;
    vehicle.targetCityId = pkg.toId;
    vehicle.carrying += pkg.capacity;
    state.packages.push({ ...pkg, assignedVehicleId: vehicle.id });
    state.availablePackages = state.availablePackages.filter((candidate) => candidate.id !== pkg.id);
    dispatched += 1;
  }
  if (dispatched > 0) bump(state);
  return dispatched;
}

export function endLevel(state: CourierState, win: boolean, reason: CourierEndReason): void {
  if (state.phase !== "play") return;
  state.phase = "over";
  state.result = { win, reason, level: state.level };
  bump(state);
}

/* ------------------------------------ tick --------------------------------------- */

/**
 * One 100 ms simulation step, exactly the legacy interval body: day counter,
 * automatic market spawn, vehicle movement and delivery payout, package
 * expiry, campaign clock and win/lose check.
 */
export function tickCourier(state: CourierState): void {
  if (state.phase !== "play") return;

  state.tick += 1;
  if (state.tick % DAY_TICKS === 0) state.day += 1;

  if (state.tick % state.spawnEvery === 0) spawnPackage(state);

  let changed = false;

  for (const vehicle of state.vehicles) {
    if (!vehicle.targetCityId) continue;
    const target = cityById(vehicle.targetCityId);
    if (!target) continue;
    const dx = target.x - vehicle.x;
    const dy = target.y - vehicle.y;
    const dist = Math.hypot(dx, dy);
    const def = VEHICLE_TYPES[vehicle.type];
    if (dist <= def.speed) {
      vehicle.x = target.x;
      vehicle.y = target.y;
      vehicle.targetCityId = null;
      vehicle.carrying = 0;
      changed = true;
      const completed = state.packages.filter((pkg) => pkg.assignedVehicleId === vehicle.id);
      for (const pkg of completed) {
        state.money += pkg.reward;
        state.stats.earned += pkg.reward;
        state.stats.delivered += 1;
      }
      state.packages = state.packages.filter((pkg) => pkg.assignedVehicleId !== vehicle.id);
    } else {
      vehicle.x += (dx / dist) * def.speed;
      vehicle.y += (dy / dist) * def.speed;
      changed = true;
    }
  }

  const kept: CourierPackage[] = [];
  for (const pkg of state.availablePackages) {
    pkg.timeLeft -= 1;
    if (pkg.timeLeft > 0) kept.push(pkg);
  }
  if (kept.length !== state.availablePackages.length) changed = true;
  state.availablePackages = kept;

  state.timeLeftMs = Math.max(0, state.timeLeftMs - TICK_MS);
  state.elapsedMs += TICK_MS;
  if (state.money >= state.target) endLevel(state, true, "target");
  else if (state.timeLeftMs <= 0) endLevel(state, false, "time");

  if (changed || state.tick % 10 === 0) bump(state);
}

/* ---------------------------------- validation ----------------------------------- */

/** Structural checks used by levels.test.ts. Returns human-readable problems. */
export function validateCourierLevel(level: CourierLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push(`Level id ${level.id} must be a positive integer.`);
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push(`Seed ${level.seed} must be a uint32.`);
  }
  if (!Number.isFinite(level.startMoney) || level.startMoney <= 0) {
    problems.push(`Start money ${level.startMoney} must be positive.`);
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= level.startMoney) {
    problems.push(`Target money ${level.targetMoney} must exceed start money ${level.startMoney}.`);
  }
  if (!Number.isFinite(level.timeLimitSec) || level.timeLimitSec < 15) {
    problems.push(`Time limit ${level.timeLimitSec}s must be at least 15 seconds.`);
  }
  const mods = level.modifiers;
  if (!Number.isFinite(mods.incomeMul) || mods.incomeMul <= 0) {
    problems.push(`incomeMul ${mods.incomeMul} must be positive.`);
  }
  if (!Number.isFinite(mods.costMul) || mods.costMul <= 0) {
    problems.push(`costMul ${mods.costMul} must be positive.`);
  }
  if (!Number.isFinite(mods.eventBias) || mods.eventBias < -1 || mods.eventBias > 1) {
    problems.push(`eventBias ${mods.eventBias} must be within -1..1.`);
  }
  if (!Number.isFinite(level.ai.skill) || level.ai.skill < 0 || level.ai.skill > 1) {
    problems.push(`ai.skill ${level.ai.skill} must be within 0..1.`);
  }
  if (!Number.isFinite(level.ai.aggression) || level.ai.aggression < 0 || level.ai.aggression > 1) {
    problems.push(`ai.aggression ${level.ai.aggression} must be within 0..1.`);
  }
  return problems;
}
