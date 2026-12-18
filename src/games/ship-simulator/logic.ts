/*
 * Pure Ship Simulator rules: vessel physics, environment forces, collisions,
 * grounding, weather, cargo contracts and the shipping economy. No Phaser and
 * no DOM - the session, the scene and the tests all share this file.
 *
 * The model is deliberately ship-like rather than arcade-like: a heavy hull
 * with momentum, a stepped engine telegraph that spools up slowly, rudder
 * authority that needs water flow, drift, wind, waves, draft that grows with
 * cargo, and impacts that damage the hull. Units are world units per second
 * (see world.ts); the HUD converts them to knots.
 */
import { hashSeed, hashUnit, mulberry32 } from "./rng";
import {
  type Berth,
  type Port,
  type Quay,
  type Segment,
  type World,
  angleDiff,
  clamp,
  depthAt,
  nearestOnPolygon,
  nearestOnRect,
  nearestOnSegment,
  portById,
} from "./world";

export const FIXED_DT = 1 / 60;

/* ------------------------------ ship ------------------------------ */

export const SHIP_LENGTH = 34;
export const SHIP_BEAM = 9;
export const HULL_MAX = 100;
export const DRAFT_BASE = 3;
export const KNOTS_PER_UNIT = 0.22;

export const THRUST_AHEAD = 7;
export const THRUST_ASTERN = 2.8;
export const FORWARD_DRAG = 0.1;
export const LATERAL_DRAG = 2.6;
export const YAW_MAX = 0.24;
export const RUDDER_RATE = 2.4;

export const FUEL_MAX_BASE = 420;
export const FUEL_PRICE = 3;

/** Telegraph orders, astern to ahead. */
export const TELEGRAPH_ORDERS = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;

export const ORDER_LABELS: Record<number, string> = {
  [-4]: "FULL ASTERN",
  [-3]: "HALF ASTERN",
  [-2]: "SLOW ASTERN",
  [-1]: "DEAD SLOW ASTERN",
  [0]: "STOP",
  [1]: "DEAD SLOW AHEAD",
  [2]: "SLOW AHEAD",
  [3]: "HALF AHEAD",
  [4]: "FULL AHEAD",
};

export const ORDER_SHORT: Record<number, string> = {
  [-4]: "F AST",
  [-3]: "H AST",
  [-2]: "S AST",
  [-1]: "DS AST",
  [0]: "STOP",
  [1]: "DS AHD",
  [2]: "SLOW",
  [3]: "HALF",
  [4]: "FULL",
};

export interface ShipState {
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
  angVel: number;
  /** Commanded telegraph step, -4..4. */
  order: number;
  /** Actual engine response, -1..1 (spools toward order/4). */
  power: number;
  rudderCmd: number;
  rudder: number;
  fuel: number;
  engineHeat: number;
  hull: number;
  cargoTons: number;
  cargoIntegrity: number;
  anchor: boolean;
  grounded: boolean;
  sinking: boolean;
}

export interface RudderInput {
  left: boolean;
  right: boolean;
}

export interface HullCircle {
  x: number;
  y: number;
  r: number;
}

export interface TrafficBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface StepContext {
  world: World;
  weather: Weather;
  elapsed: number;
  traffic: TrafficBody[];
}

export interface StepReport {
  /** Strongest impact this step, 0 when nothing was hit. */
  impact: number;
  hitKind: HullHitKind | null;
  grounded: boolean;
  fuelEmpty: boolean;
  overheated: boolean;
}

export type HullHitKind = "land" | "pier" | "breakwater" | "buoy" | "ship" | "rock";

export interface HullHit {
  kind: HullHitKind;
  nx: number;
  ny: number;
  pen: number;
  /** Normal speed into the obstacle (positive), world units per second. */
  impact: number;
}

export function createShip(x: number, y: number, heading: number): ShipState {
  return {
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    angVel: 0,
    order: 0,
    power: 0,
    rudderCmd: 0,
    rudder: 0,
    fuel: FUEL_MAX_BASE,
    engineHeat: 0,
    hull: HULL_MAX,
    cargoTons: 0,
    cargoIntegrity: 1,
    anchor: false,
    grounded: false,
    sinking: false,
  };
}

export function shipSpeed(ship: ShipState): number {
  return Math.hypot(ship.vx, ship.vy);
}

export function shipKnots(ship: ShipState): number {
  return shipSpeed(ship) * KNOTS_PER_UNIT;
}

/** Heading in compass degrees, 0 = north, clockwise. */
export function compassDegrees(heading: number): number {
  const degrees = (heading * 180) / Math.PI + 90;
  return ((degrees % 360) + 360) % 360;
}

export function compassLabel(heading: number): string {
  const labels = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return labels[Math.round(compassDegrees(heading) / 45) % 8] ?? "N";
}

export function shipDraft(ship: ShipState): number {
  return DRAFT_BASE + ship.cargoTons * 0.006;
}

export function hullCircles(x: number, y: number, heading: number, length = SHIP_LENGTH, beam = SHIP_BEAM): HullCircle[] {
  const offsets = [-length * 0.32, 0, length * 0.32];
  const r = beam / 2 + 1;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  return offsets.map((offset) => ({ x: x + cos * offset, y: y + sin * offset, r }));
}

/* ------------------------------ upgrades ------------------------------ */

export type UpgradeId = "engine" | "rudder" | "tank" | "radar" | "hull";

export interface UpgradeSpec {
  id: UpgradeId;
  name: string;
  desc: string;
  baseCost: number;
  maxLevel: number;
}

export const UPGRADES: readonly UpgradeSpec[] = [
  { id: "engine", name: "Mesin", desc: "Daya dorong +8% dan kecepatan puncak naik per level.", baseCost: 6000, maxLevel: 4 },
  { id: "rudder", name: "Kemudi", desc: "Respon kemudi lebih cepat dan radius putar lebih rapat.", baseCost: 4500, maxLevel: 4 },
  { id: "tank", name: "Tangki", desc: "Kapasitas bahan bakar +120 per level.", baseCost: 3800, maxLevel: 4 },
  { id: "radar", name: "Radar", desc: "Jangkauan radar +140 unit per level.", baseCost: 3200, maxLevel: 4 },
  { id: "hull", name: "Lambung", desc: "Kerusakan tabrakan berkurang 12% per level.", baseCost: 7000, maxLevel: 4 },
];

export function upgradeCost(id: UpgradeId, level: number): number {
  const spec = UPGRADES.find((entry) => entry.id === id);
  if (!spec) return 0;
  return spec.baseCost * (level + 1) * (level + 1);
}

export interface Upgrades {
  engine: number;
  rudder: number;
  tank: number;
  radar: number;
  hull: number;
}

export function freshUpgrades(): Upgrades {
  return { engine: 0, rudder: 0, tank: 0, radar: 0, hull: 0 };
}

export function fuelCapacity(upgrades: Upgrades): number {
  return FUEL_MAX_BASE + upgrades.tank * 120;
}

export function radarRange(upgrades: Upgrades): number {
  return 620 + upgrades.radar * 140;
}

export function damageResistance(upgrades: Upgrades): number {
  return Math.max(0.4, 1 - upgrades.hull * 0.12);
}

/* ------------------------------ cargo ------------------------------ */

export type CargoId = "containers" | "cement" | "fuel" | "sugar" | "timber" | "sand" | "rice" | "steel";

export interface CargoSpec {
  id: CargoId;
  name: string;
  short: string;
}

export const CARGO_TYPES: readonly CargoSpec[] = [
  { id: "containers", name: "Peti Kemas", short: "Kontainer" },
  { id: "cement", name: "Semen Curah", short: "Semen" },
  { id: "fuel", name: "Bahan Bakar", short: "BBM" },
  { id: "sugar", name: "Gula Karung", short: "Gula" },
  { id: "timber", name: "Kayu Gelondongan", short: "Kayu" },
  { id: "sand", name: "Pasir Laut", short: "Pasir" },
  { id: "rice", name: "Beras", short: "Beras" },
  { id: "steel", name: "Baja Gulungan", short: "Baja" },
];

export function cargoSpec(id: CargoId): CargoSpec {
  return CARGO_TYPES.find((entry) => entry.id === id) ?? CARGO_TYPES[0]!;
}

/* ------------------------------ contracts ------------------------------ */

export interface ContractOffer {
  id: string;
  /** Port that offers the job. */
  portId: string;
  cargo: CargoId;
  tons: number;
  fromPort: string;
  toPort: string;
  distance: number;
  reward: number;
  /** Game minutes (clock) the delivery is due. */
  deadlineMinutes: number;
  createdMin: number;
}

export interface ActiveContract extends ContractOffer {
  acceptedMin: number;
  deadlineAt: number;
  integrityStart: number;
}

export interface DeliveryResult {
  contract: ActiveContract;
  onTime: boolean;
  lateMinutes: number;
  integrity: number;
  basePay: number;
  conditionFactor: number;
  lateFactor: number;
  totalPay: number;
  distance: number;
}

function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function portDistance(world: World, a: string, b: string): number {
  const from = portById(world, a);
  const to = portById(world, b);
  if (!from || !to) return 0;
  return Math.hypot(to.basin.x - from.basin.x, to.basin.y - from.basin.y);
}

/**
 * Three offers on a port's board. Everything derives from the port, the hour
 * and the player's reputation, so the board is stable until the hour turns.
 */
export function generateOffers(world: World, portId: string, clockMin: number, reputation: number): ContractOffer[] {
  const port = portById(world, portId);
  if (!port) return [];
  const others = world.ports.filter((entry) => entry.id !== portId);
  if (others.length === 0) return [];
  const hour = Math.floor(clockMin / 60);
  const rand = mulberry32(hashSeed(hashText(portId), hour, reputation));
  const offers: ContractOffer[] = [];
  for (let i = 0; i < 3; i += 1) {
    const to = others[Math.floor(rand() * others.length)] ?? others[0]!;
    const cargo = CARGO_TYPES[Math.floor(rand() * CARGO_TYPES.length)] ?? CARGO_TYPES[0]!;
    const distance = Math.hypot(to.basin.x - port.basin.x, to.basin.y - port.basin.y);
    const tons = 120 + Math.round(rand() * 160 + reputation * 22);
    const raw = 900 + distance * 5.2 + tons * 15;
    const reward = Math.round((raw * (0.88 + rand() * 0.3)) / 50) * 50;
    const deadlineHours = Math.ceil(distance / 900) + 3 + Math.floor(rand() * 2);
    offers.push({
      id: `${portId}-${hour}-${i}`,
      portId,
      cargo: cargo.id,
      tons,
      fromPort: portId,
      toPort: to.id,
      distance,
      reward,
      deadlineMinutes: deadlineHours * 60,
      createdMin: clockMin,
    });
  }
  return offers;
}

export function acceptOffer(offer: ContractOffer, clockMin: number, integrity: number): ActiveContract {
  return { ...offer, acceptedMin: clockMin, deadlineAt: clockMin + offer.deadlineMinutes, integrityStart: integrity };
}

export function payoutFor(contract: ActiveContract, arrivalMin: number, integrity: number): DeliveryResult {
  const lateMinutes = Math.max(0, arrivalMin - contract.deadlineAt);
  const onTime = lateMinutes <= 0;
  const conditionFactor = clamp(0.45 + integrity * 0.55, 0.45, 1);
  const lateFactor = onTime ? 1.12 : clamp(1 - lateMinutes / Math.max(60, contract.deadlineMinutes), 0.4, 1);
  const basePay = contract.reward;
  const totalPay = Math.round((basePay * conditionFactor * lateFactor) / 10) * 10;
  return {
    contract,
    onTime,
    lateMinutes,
    integrity,
    basePay,
    conditionFactor,
    lateFactor,
    totalPay,
    distance: contract.distance,
  };
}

/* ------------------------------ weather & clock ------------------------------ */

export type WeatherState = "clear" | "cloudy" | "fog" | "rain" | "storm";

export interface Weather {
  state: WeatherState;
  /** Radians, direction the wind blows toward. */
  windAngle: number;
  windSpeed: number;
  /** 0..1 sea state used by physics and the wave renderer. */
  waveHeight: number;
}

export const WEATHER_LABELS: Record<WeatherState, string> = {
  clear: "Cerah",
  cloudy: "Berawan",
  fog: "Kabut",
  rain: "Hujan",
  storm: "Badai",
};

export const START_CLOCK = 6 * 60;
/** One real second is two in-game minutes: a full day lasts twelve minutes. */
export const MINUTES_PER_SECOND = 2;

export function weatherAt(clockMin: number, seed: number): Weather {
  const block = Math.floor(clockMin / 150);
  const roll = hashUnit(block, seed);
  const state: WeatherState =
    roll < 0.42 ? "clear" : roll < 0.66 ? "cloudy" : roll < 0.8 ? "fog" : roll < 0.93 ? "rain" : "storm";
  const windAngle = hashUnit(block, seed + 7) * Math.PI * 2;
  const windSpeed = state === "storm" ? 24 + hashUnit(block, seed + 9) * 8 : 3 + hashUnit(block, seed + 9) * 15;
  return { state, windAngle, windSpeed, waveHeight: clamp(windSpeed / 32, 0.12, 1) };
}

export function clockLabel(clockMin: number): string {
  const dayNames = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
  const day = Math.floor(clockMin / 1440);
  const hours = Math.floor((clockMin % 1440) / 60);
  const minutes = Math.floor(clockMin % 60);
  return `${dayNames[((day % 7) + 7) % 7]} ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function clockHours(clockMin: number): number {
  return ((clockMin % 1440) + 1440) % 1440 / 60;
}

export function isNight(clockMin: number): boolean {
  const hours = clockHours(clockMin);
  return hours < 6 || hours >= 18;
}

/** 0 at noon, 1 at midnight, smooth in between (used to blend the night tint). */
export function darkness(clockMin: number): number {
  const hours = clockHours(clockMin);
  const daylight = Math.max(0, Math.sin(((hours - 6) / 12) * Math.PI));
  return clamp(1 - daylight, 0, 1);
}

/* ------------------------------ traffic ------------------------------ */

export interface TrafficShipState {
  routeId: string;
  kind: "ferry" | "tug";
  length: number;
  beam: number;
  /** Distance walked along the path. */
  walked: number;
  dir: 1 | -1;
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
}

interface RouteLengths {
  total: number;
  segments: number[];
}

const routeCache = new WeakMap<World, Map<string, RouteLengths>>();

function routeLengths(world: World, routeId: string): RouteLengths | null {
  let cache = routeCache.get(world);
  if (!cache) {
    cache = new Map();
    routeCache.set(world, cache);
  }
  const existing = cache.get(routeId);
  if (existing) return existing;
  const route = world.traffic.find((entry) => entry.id === routeId);
  if (!route) return null;
  const segments: number[] = [];
  let total = 0;
  for (let i = 0; i < route.path.length - 1; i += 1) {
    const a = route.path[i]!;
    const b = route.path[i + 1]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push(length);
    total += length;
  }
  if (route.loop && route.path.length > 1) {
    const a = route.path[route.path.length - 1]!;
    const b = route.path[0]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push(length);
    total += length;
  }
  const lengths = { total, segments };
  cache.set(routeId, lengths);
  return lengths;
}

function pointAlong(world: World, routeId: string, walked: number): { x: number; y: number } {
  const route = world.traffic.find((entry) => entry.id === routeId);
  const lengths = routeLengths(world, routeId);
  if (!route || !lengths) return { x: 0, y: 0 };
  let remaining = walked;
  for (let i = 0; i < lengths.segments.length; i += 1) {
    const seg = lengths.segments[i] ?? 0;
    if (remaining <= seg || i === lengths.segments.length - 1) {
      const a = route.path[i]!;
      const b = route.path[(i + 1) % route.path.length]!;
      const t = seg > 0 ? clamp(remaining / seg, 0, 1) : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remaining -= seg;
  }
  return { ...route.path[0]! };
}

export function createTraffic(world: World): TrafficShipState[] {
  return world.traffic.map((route, index) => {
    const lengths = routeLengths(world, route.id);
    const walked = (lengths?.total ?? 0) * ((index * 0.37) % 1);
    const pos = pointAlong(world, route.id, walked);
    return {
      routeId: route.id,
      kind: route.kind,
      length: route.length,
      beam: route.beam,
      walked,
      dir: 1,
      x: pos.x,
      y: pos.y,
      heading: 0,
      vx: 0,
      vy: 0,
    };
  });
}

export function stepTraffic(world: World, ships: TrafficShipState[], dt: number): void {
  for (const ship of ships) {
    const route = world.traffic.find((entry) => entry.id === ship.routeId);
    const lengths = routeLengths(world, ship.routeId);
    if (!route || !lengths || lengths.total <= 0) continue;
    const before = pointAlong(world, ship.routeId, ship.walked);
    ship.walked += route.speed * dt * ship.dir;
    if (route.loop) {
      ship.walked = ((ship.walked % lengths.total) + lengths.total) % lengths.total;
    } else if (ship.walked > lengths.total) {
      ship.walked = lengths.total;
      ship.dir = -1;
    } else if (ship.walked < 0) {
      ship.walked = 0;
      ship.dir = 1;
    }
    const after = pointAlong(world, ship.routeId, ship.walked);
    ship.x = after.x;
    ship.y = after.y;
    if (Math.hypot(after.x - before.x, after.y - before.y) > 0.01) {
      ship.heading = Math.atan2(after.y - before.y, after.x - before.x);
    }
    ship.vx = (after.x - before.x) / Math.max(dt, 1e-6);
    ship.vy = (after.y - before.y) / Math.max(dt, 1e-6);
  }
}

export function trafficBodies(ships: readonly TrafficShipState[]): TrafficBody[] {
  const bodies: TrafficBody[] = [];
  for (const ship of ships) {
    const cos = Math.cos(ship.heading);
    const sin = Math.sin(ship.heading);
    const r = ship.beam / 2 + 2;
    for (const offset of [-ship.length * 0.3, 0, ship.length * 0.3]) {
      bodies.push({ x: ship.x + cos * offset, y: ship.y + sin * offset, vx: ship.vx, vy: ship.vy, r });
    }
  }
  return bodies;
}

/* ------------------------------ collisions ------------------------------ */

function collectPortObstacles(world: World): { piers: Quay[]; breakwaters: Segment[] } {
  return {
    piers: world.ports.map((port) => port.pier),
    breakwaters: world.ports.flatMap((port) => port.breakwaters),
  };
}

function hullHit(
  ship: ShipState,
  circle: HullCircle,
  kind: HullHitKind,
  x: number,
  y: number,
  inside: boolean,
  obstacleRadius: number,
): HullHit | null {
  const dx = circle.x - x;
  const dy = circle.y - y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  let nx = dx / dist;
  let ny = dy / dist;
  let pen = obstacleRadius + circle.r - dist;
  if (inside) {
    nx = -nx;
    ny = -ny;
    pen = dist + circle.r;
  }
  if (pen <= 0) return null;
  const vn = ship.vx * nx + ship.vy * ny;
  return { kind, nx, ny, pen, impact: Math.max(0, -vn) };
}

/** Every obstacle the hull touches this step. */
export function hullHits(ship: ShipState, world: World, traffic: readonly TrafficBody[]): HullHit[] {
  const hits: HullHit[] = [];
  const circles = hullCircles(ship.x, ship.y, ship.heading);
  const { piers, breakwaters } = collectPortObstacles(world);
  for (const circle of circles) {
    for (const island of world.islands) {
      const hit = nearestOnPolygon(island.polygon, circle.x, circle.y);
      if (!hit.inside && hit.dist > circle.r) continue;
      const found = hullHit(ship, circle, "land", hit.x, hit.y, hit.inside, 0);
      if (found) hits.push(found);
    }
    for (const pier of piers) {
      const hit = nearestOnRect(pier, circle.x, circle.y);
      if (!hit.inside && hit.dist > circle.r) continue;
      const found = hullHit(ship, circle, "pier", hit.x, hit.y, hit.inside, 0);
      if (found) hits.push(found);
    }
    for (const arm of breakwaters) {
      const hit = nearestOnSegment(arm.ax, arm.ay, arm.bx, arm.by, circle.x, circle.y);
      if (hit.dist > circle.r + arm.r) continue;
      const found = hullHit(ship, circle, "breakwater", hit.x, hit.y, false, arm.r);
      if (found) hits.push(found);
    }
    for (const buoy of world.buoys) {
      const hit = hullHit(ship, circle, "buoy", buoy.x, buoy.y, false, 4);
      if (hit) hits.push(hit);
    }
    for (const rock of world.rocks) {
      const hit = hullHit(ship, circle, "rock", rock.x, rock.y, false, rock.r);
      if (hit) hits.push(hit);
    }
    for (const body of traffic) {
      const hit = hullHit(ship, circle, "ship", body.x, body.y, false, body.r);
      if (hit) hits.push(hit);
    }
  }
  return hits;
}

const HIT_DAMAGE: Record<HullHitKind, number> = {
  land: 0.9,
  pier: 0.8,
  breakwater: 0.7,
  buoy: 0.25,
  ship: 0.75,
  rock: 1.1,
};

/* ------------------------------ stepping ------------------------------ */

export interface ShipParams {
  thrust: number;
  yawMax: number;
  resistance: number;
}

export function shipParams(upgrades: Upgrades): ShipParams {
  return {
    thrust: 1 + upgrades.engine * 0.08,
    yawMax: 1 + upgrades.rudder * 0.1,
    resistance: damageResistance(upgrades),
  };
}

/**
 * One physics step: engine spool, thrust, lateral grip, wind, waves, rudder
 * authority, collisions, grounding, fuel, heat and hull damage.
 */
export function stepShip(
  ship: ShipState,
  dt: number,
  input: RudderInput,
  ctx: StepContext,
  params: ShipParams = shipParams(freshUpgrades()),
): StepReport {
  const report: StepReport = { impact: 0, hitKind: null, grounded: false, fuelEmpty: false, overheated: false };
  if (ship.sinking) {
    ship.vx *= 0.98;
    ship.vy *= 0.98;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    return report;
  }

  const mass = 1 + ship.cargoTons / 600;
  const target = ship.order / 4;
  const spoolRate = Math.abs(target) > Math.abs(ship.power) ? 0.42 : 0.6;
  ship.power += clamp(target - ship.power, -spoolRate * dt, spoolRate * dt);

  const fuelEmpty = ship.fuel <= 0;
  if (fuelEmpty) report.fuelEmpty = true;
  let power = ship.power;
  if (fuelEmpty) power = 0;
  if (ship.engineHeat >= 1) {
    power *= 0.55;
    report.overheated = true;
  }
  if (ship.anchor) power = 0;

  const cos = Math.cos(ship.heading);
  const sin = Math.sin(ship.heading);
  const thrust = (power >= 0 ? power * THRUST_AHEAD : power * THRUST_ASTERN) * params.thrust;

  let vFwd = ship.vx * cos + ship.vy * sin;
  let vLat = -ship.vx * sin + ship.vy * cos;

  // Engine and drag in the hull frame: strong lateral grip, weak forward drag.
  const forwardDrag = FORWARD_DRAG * (1 + Math.abs(vFwd) / 130);
  vFwd += (thrust / mass - vFwd * forwardDrag) * dt;
  vLat += -vLat * LATERAL_DRAG * dt;

  ship.vx = cos * vFwd - sin * vLat;
  ship.vy = sin * vFwd + cos * vLat;

  // Environment: wind pushes the superstructure, waves shove the bow.
  const windPush = (ctx.weather.windSpeed / 22) * 0.85;
  ship.vx += Math.cos(ctx.weather.windAngle) * windPush * dt / mass;
  ship.vy += Math.sin(ctx.weather.windAngle) * windPush * dt / mass;
  const wave = Math.sin(ctx.elapsed * 0.9) * ctx.weather.waveHeight;
  ship.vx += Math.cos(ctx.weather.windAngle + Math.PI / 2) * wave * 0.35 * dt;
  ship.vy += Math.sin(ctx.weather.windAngle + Math.PI / 2) * wave * 0.35 * dt;

  if (ship.anchor) {
    const damp = Math.exp(-2.4 * dt);
    ship.vx *= damp;
    ship.vy *= damp;
  }

  // Rudder: the command eases toward the requested angle and back to centre.
  const rudderTarget = input.left === input.right ? 0 : input.left ? -1 : 1;
  const rudderRate = (input.left || input.right ? RUDDER_RATE : RUDDER_RATE * 1.3) * (1 + params.yawMax * 0.1);
  ship.rudderCmd = rudderTarget;
  ship.rudder += clamp(rudderTarget - ship.rudder, -rudderRate * dt, rudderRate * dt);

  // Rudder authority needs water flow; astern reverses the pivot.
  const speed = Math.hypot(ship.vx, ship.vy);
  const flow = clamp(speed / 24, 0, 1) + Math.abs(power) * 0.08;
  const turn = ship.rudder * YAW_MAX * params.yawMax * flow * (vFwd >= 0 ? 1 : -1);
  ship.angVel += (turn - ship.angVel) * Math.min(1, 3 * dt);
  ship.heading += ship.angVel * dt;

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Grounding: shallow water drags the keel and can open the hull.
  const depth = depthAt(ctx.world, ship.x, ship.y);
  const draft = shipDraft(ship);
  if (depth < draft + 0.4) {
    report.grounded = true;
    ship.grounded = true;
    const bump = Math.max(0, depth - draft);
    const drag = Math.exp(-(1.4 + bump * 2) * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    if (speed > 4) ship.hull = Math.max(0, ship.hull - (speed - 4) * 0.4 * dt * params.resistance);
  } else {
    ship.grounded = false;
  }

  // Collisions: push out, cancel inward velocity, damage by normal impact.
  const hits = hullHits(ship, ctx.world, ctx.traffic);
  for (const hit of hits) {
    ship.x += hit.nx * hit.pen;
    ship.y += hit.ny * hit.pen;
    const vn = ship.vx * hit.nx + ship.vy * hit.ny;
    if (vn < 0) {
      ship.vx -= hit.nx * vn * 1.15;
      ship.vy -= hit.ny * vn * 1.15;
    }
    ship.angVel += (hit.nx * Math.sin(ship.heading) - hit.ny * Math.cos(ship.heading)) * hit.impact * 0.004;
    const damage = Math.max(0, hit.impact - 3) * HIT_DAMAGE[hit.kind] * params.resistance;
    if (damage > 0) {
      ship.hull = Math.max(0, ship.hull - damage * 0.16);
      ship.cargoIntegrity = Math.max(0, ship.cargoIntegrity - damage * 0.012);
    }
    if (hit.impact > report.impact) {
      report.impact = hit.impact;
      report.hitKind = hit.kind;
    }
  }
  if (ship.hull <= 0) ship.sinking = true;

  // Engine: fuel burn, heat and hull stress from sustained full power.
  const rpm = Math.abs(power);
  ship.fuel = Math.max(0, ship.fuel - (0.22 + rpm * 0.42) * dt);
  if (rpm > 0.55) ship.engineHeat = clamp(ship.engineHeat + (rpm - 0.55) * 0.014 * dt, 0, 1);
  else ship.engineHeat = clamp(ship.engineHeat - 0.012 * dt, 0, 1);
  if (ship.engineHeat >= 1 && rpm > 0.5) ship.hull = Math.max(0, ship.hull - 0.25 * dt);

  return report;
}

/* ------------------------------ mooring ------------------------------ */

export interface BerthCheck {
  ok: boolean;
  reason: string | null;
  inBox: boolean;
  speedOk: boolean;
  angleOk: boolean;
  speed: number;
}

export const MOOR_SPEED = 2.5;
export const MOOR_ANGLE = (50 * Math.PI) / 180;

export function checkBerth(berth: Berth, ship: ShipState): BerthCheck {
  const quay: Quay = { x: berth.x, y: berth.y, angle: berth.angle, length: berth.length + 10, width: berth.width + 12 };
  const hit = nearestOnRect(quay, ship.x, ship.y);
  const inBox = hit.inside;
  const speed = Math.hypot(ship.vx, ship.vy);
  const speedOk = speed <= MOOR_SPEED;
  const angleOk = Math.abs(angleDiff(ship.heading, berth.angle)) <= MOOR_ANGLE;
  let reason: string | null = null;
  if (!inBox) reason = "Kapal belum berada di kotak sandar.";
  else if (!speedOk) reason = `Terlalu cepat - kurangi kecepatan di bawah ${MOOR_SPEED.toFixed(1).replace(".", ",")} m/s.`;
  else if (!angleOk) reason = "Sudut kapal terlalu menyilang dermaga.";
  return { ok: inBox && speedOk && angleOk, reason, inBox, speedOk, angleOk, speed };
}

export function snapToBerth(ship: ShipState, berth: Berth): void {
  ship.x = berth.x;
  ship.y = berth.y;
  ship.heading = berth.angle;
  ship.vx = 0;
  ship.vy = 0;
  ship.angVel = 0;
  ship.rudder = 0;
  ship.order = 0;
  ship.power = 0;
  ship.anchor = false;
}

/* ------------------------------ environment helpers ------------------------------ */

/** Distance from the ship to the nearest port, for the radio hint. */
export function nearestPort(world: World, x: number, y: number): Port {
  let best = world.ports[0]!;
  let bestDist = Infinity;
  for (const port of world.ports) {
    const distance = Math.hypot(x - port.basin.x, y - port.basin.y);
    if (distance < bestDist) {
      best = port;
      bestDist = distance;
    }
  }
  return best;
}
