/*
 * Pure Public Empire Tycoon rules, ported from Gaming/public-empire-tycoon.js.
 * No Phaser, no DOM: the scene renders a SimState and the campaign validator
 * runs the reference transit bot headlessly.
 *
 * Economy: passengers arrive at six stops, buses dispatched onto three routes
 * board them for a fare, and overflow at a full stop drains city reputation.
 * Spend money on buses and stop-capacity upgrades to hit the level target
 * before the clock (or reputation) runs out.
 */

export const MAX_PREDEFINED = 100;

export const SIM = {
  TICK_MS: 100,
  BASE_SPAWN: 0.12,
  FARE: 10,
  DISPATCH_COST: 100,
  UPGRADE_COST: 300,
  UPGRADE_CAP: 15,
  BUS_CAPACITY: 25,
  WAIT_TICKS: 3,
  MOVE_PER_TICK: 4,
} as const;

/* ------------------------------- city layout ------------------------------ */

export interface StopLayout {
  id: number;
  x: number;
  y: number;
  name: string;
  capacity: number;
}

export const STOP_LAYOUT: readonly StopLayout[] = [
  { id: 1, x: 150, y: 150, name: "Terminal A", capacity: 20 },
  { id: 2, x: 480, y: 150, name: "Pasar", capacity: 30 },
  { id: 3, x: 810, y: 150, name: "Stasiun", capacity: 40 },
  { id: 4, x: 150, y: 390, name: "Kampus", capacity: 25 },
  { id: 5, x: 480, y: 390, name: "Mall", capacity: 35 },
  { id: 6, x: 810, y: 390, name: "Terminal B", capacity: 20 },
];

export interface RouteLayout {
  id: number;
  name: string;
  stopIds: readonly number[];
  color: string;
}

export const ROUTE_LAYOUT: readonly RouteLayout[] = [
  { id: 1, name: "Rute Merah", stopIds: [1, 2, 3], color: "#ef4444" },
  { id: 2, name: "Rute Biru", stopIds: [4, 5, 6], color: "#3b82f6" },
  { id: 3, name: "Rute Hijau", stopIds: [1, 5, 3], color: "#22c55e" },
];

/* ------------------------------- level data ------------------------------- */

export interface LevelModifiers {
  incomeMul: number;
  costMul: number;
  eventBias: number;
}

export interface RivalAi {
  skill: number;
  aggression: number;
}

/** Plain, serialisable campaign level (legacy LEVELS entry). */
export interface PublicEmpireLevel {
  /** Legacy numeric level id; also seeds the deterministic simulation. */
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  timeLimitSec: number;
  modifiers: LevelModifiers;
  ai: RivalAi;
  note?: string;
  endless?: boolean;
}

const DEFAULT_MODIFIERS: LevelModifiers = { incomeMul: 1, costMul: 1, eventBias: 1 };
const DEFAULT_AI: RivalAi = { skill: 0.35, aggression: 1 };

/* --------------------------------- helpers -------------------------------- */

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function levelSeed(n: number): number {
  return Math.imul(Math.floor(n) || 1, 2654435761) >>> 0;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatMoney(value: number): string {
  return `$${Math.floor(Math.max(0, value))}`;
}

/** Legacy campaign clock: whole seconds remaining, e.g. "42s". */
export function formatTime(seconds: number): string {
  return `${Math.max(0, Math.ceil(seconds))}s`;
}

/* --------------------------------- sim core -------------------------------- */

export type BusState = "waiting" | "moving";

export interface SimStop extends StopLayout {
  passengers: number;
}

export interface SimRoute {
  id: number;
  name: string;
  stopIds: number[];
  color: string;
}

export interface SimBus {
  id: string;
  routeId: number;
  currentStopIndex: number;
  progress: number;
  passengers: number;
  maxPassengers: number;
  state: BusState;
  waitTime: number;
}

export interface SimState {
  def: PublicEmpireLevel;
  rng: () => number;
  money: number;
  reputation: number;
  time: number;
  stops: SimStop[];
  routes: SimRoute[];
  buses: SimBus[];
  busSeq: number;
  dispatched: number;
  upgrades: number;
}

export function createSim(def: PublicEmpireLevel, rng: (() => number) | null = null): SimState {
  return {
    def,
    rng: rng ?? mulberry32(levelSeed(def.id)),
    money: def.startMoney,
    reputation: 100,
    time: 0,
    stops: STOP_LAYOUT.map((stop) => ({ ...stop, passengers: 0 })),
    routes: ROUTE_LAYOUT.map((route) => ({ ...route, stopIds: [...route.stopIds] })),
    buses: [],
    busSeq: 0,
    dispatched: 0,
    upgrades: 0,
  };
}

function modsOf(sim: SimState): LevelModifiers {
  return sim.def.modifiers ?? DEFAULT_MODIFIERS;
}

function aiOf(sim: SimState): RivalAi {
  return sim.def.ai ?? DEFAULT_AI;
}

/** One 100 ms city tick. Mutates the state exactly like the legacy loop. */
export function stepSim(sim: SimState): void {
  if (sim.reputation <= 0) return;
  const mods = modsOf(sim);
  const ai = aiOf(sim);
  const rand = sim.rng;
  sim.time += 1;

  /* Passengers arrive at every stop; a full stop pressures reputation. */
  for (const stop of sim.stops) {
    if (rand() >= SIM.BASE_SPAWN * mods.eventBias) continue;
    if (stop.passengers < stop.capacity) {
      stop.passengers += 1;
    } else if (rand() < (ai.skill || 0)) {
      const free = sim.stops.filter((other) => other.id !== stop.id && other.passengers < other.capacity);
      if (free.length) {
        const chosen = free[Math.floor(rand() * free.length)];
        if (chosen) chosen.passengers += 1;
      } else {
        sim.reputation = Math.max(0, sim.reputation - 0.5 * ai.aggression);
      }
    } else {
      sim.reputation = Math.max(0, sim.reputation - 0.5 * ai.aggression);
    }
  }

  /* Buses loop their route: wait 3 ticks, board passengers, then drive. */
  for (const bus of sim.buses) {
    const route = sim.routes.find((item) => item.id === bus.routeId);
    if (!route) continue;
    if (bus.state === "waiting") {
      const stop = sim.stops.find((item) => item.id === route.stopIds[bus.currentStopIndex]);
      if (stop && stop.passengers > 0 && bus.passengers < bus.maxPassengers) {
        const canBoard = Math.min(stop.passengers, bus.maxPassengers - bus.passengers);
        stop.passengers -= canBoard;
        bus.passengers += canBoard;
        sim.money += Math.round(canBoard * SIM.FARE * mods.incomeMul);
      }
      bus.waitTime += 1;
      if (bus.waitTime >= SIM.WAIT_TICKS) {
        bus.state = "moving";
        bus.progress = 0;
        bus.waitTime = 0;
      }
    } else {
      bus.progress += SIM.MOVE_PER_TICK;
      if (bus.progress >= 100) {
        bus.currentStopIndex = (bus.currentStopIndex + 1) % route.stopIds.length;
        bus.state = "waiting";
        bus.progress = 0;
        if (bus.currentStopIndex === 0) bus.passengers = 0;
      }
    }
  }
}

export function dispatchCostOf(sim: SimState): number {
  return Math.round(SIM.DISPATCH_COST * modsOf(sim).costMul);
}

export function upgradeCostOf(sim: SimState): number {
  return Math.round(SIM.UPGRADE_COST * modsOf(sim).costMul);
}

export function simDispatch(sim: SimState, routeId: number): boolean {
  const cost = dispatchCostOf(sim);
  if (sim.money < cost) return false;
  const route = sim.routes.find((item) => item.id === routeId);
  if (!route) return false;
  const busAtStart = sim.buses.find(
    (bus) => bus.routeId === routeId && bus.currentStopIndex === 0 && bus.state === "waiting",
  );
  if (busAtStart) return false;
  sim.money -= cost;
  sim.dispatched += 1;
  sim.busSeq += 1;
  sim.buses.push({
    id: `bus_${sim.busSeq}`,
    routeId,
    currentStopIndex: 0,
    progress: 0,
    passengers: 0,
    maxPassengers: SIM.BUS_CAPACITY,
    state: "waiting",
    waitTime: 0,
  });
  return true;
}

export function simUpgrade(sim: SimState): boolean {
  const cost = upgradeCostOf(sim);
  if (sim.money < cost) return false;
  sim.money -= cost;
  sim.upgrades += 1;
  for (const stop of sim.stops) stop.capacity += SIM.UPGRADE_CAP;
  return true;
}

/** Passengers currently waiting across a route's stops (used by the scene). */
export function routeDemand(sim: SimState, routeId: number): number {
  const route = sim.routes.find((item) => item.id === routeId);
  if (!route) return 0;
  return route.stopIds.reduce(
    (sum, id) => sum + (sim.stops.find((stop) => stop.id === id)?.passengers ?? 0),
    0,
  );
}

/* ---------------------------- reference transit bot ------------------------ */

/** The legacy management bot: upgrade under pressure, else add a bus to the busiest route. */
export function botAct(sim: SimState): void {
  if (sim.reputation <= 0) return;
  const upCost = upgradeCostOf(sim);
  const pressure = Math.max(...sim.stops.map((stop) => stop.passengers / stop.capacity));
  const nearFull = sim.stops.some((stop) => stop.capacity - stop.passengers <= 2);
  if (sim.money >= upCost && (nearFull || pressure >= 0.85)) {
    simUpgrade(sim);
    return;
  }
  const cost = dispatchCostOf(sim);
  if (sim.money < cost) return;
  let best: SimRoute | null = null;
  let bestDemand = 0;
  for (const route of sim.routes) {
    const busy = sim.buses.some(
      (bus) => bus.routeId === route.id && bus.currentStopIndex === 0 && bus.state === "waiting",
    );
    if (busy) continue;
    const demand = routeDemand(sim, route.id);
    if (demand > bestDemand) {
      bestDemand = demand;
      best = route;
    }
  }
  if (best && bestDemand >= 6) simDispatch(sim, best.id);
}

export interface ReferenceOptions {
  actionsPerSec?: number;
}

export interface ReferenceResult {
  finalMoney: number;
  peakMoney: number;
  clearedAtSec: number | null;
  reputationLeft: number;
  dispatched: number;
  upgrades: number;
  dead: boolean;
}

/**
 * Legacy reference bot run: two actions per second, deterministic seeded city.
 * Also the campaign solvability oracle: a level is winnable when the bot
 * reaches targetMoney before the time (or reputation) runs out.
 */
export function referenceBotResult(level: PublicEmpireLevel, options: ReferenceOptions = {}): ReferenceResult {
  const actionsPerSec = options.actionsPerSec ?? 2;
  const def: PublicEmpireLevel = {
    ...level,
    modifiers: { ...DEFAULT_MODIFIERS, ...(level.modifiers ?? {}) },
    ai: { ...DEFAULT_AI, ...(level.ai ?? {}) },
  };
  const rng = mulberry32(levelSeed(def.id));
  const sim = createSim(def, rng);
  const ticks = Math.max(1, Math.round((def.timeLimitSec || 1) * 10));
  const actionEvery = Math.max(1, Math.round(10 / Math.max(0.5, actionsPerSec)));
  const target = def.targetMoney > 0 ? def.targetMoney : Infinity;
  let peak = sim.money;
  let clearedAtTick: number | null = null;
  for (let tick = 0; tick < ticks; tick += 1) {
    if (tick % actionEvery === 0) botAct(sim);
    stepSim(sim);
    if (sim.money > peak) peak = sim.money;
    if (clearedAtTick === null && sim.money >= target) clearedAtTick = tick;
    if (sim.reputation <= 0) break;
  }
  return {
    finalMoney: sim.money,
    peakMoney: peak,
    clearedAtSec: clearedAtTick === null ? null : Math.round(clearedAtTick / 10),
    reputationLeft: Math.round(sim.reputation * 10) / 10,
    dispatched: sim.dispatched,
    upgrades: sim.upgrades,
    dead: sim.reputation <= 0,
  };
}

/* -------------------------------- validation -------------------------------- */

/** Structural problems with a level payload; empty when it is fine. */
export function validatePublicEmpireLevel(level: PublicEmpireLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) problems.push("startMoney must be >= 0.");
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= 0) problems.push("targetMoney must be > 0.");
  if (!Number.isFinite(level.timeLimitSec) || level.timeLimitSec <= 0) {
    problems.push("timeLimitSec must be > 0.");
  }
  const modifiers = level.modifiers;
  if (!modifiers || !Number.isFinite(modifiers.incomeMul) || modifiers.incomeMul <= 0) {
    problems.push("modifiers.incomeMul must be > 0.");
  }
  if (!modifiers || !Number.isFinite(modifiers.costMul) || modifiers.costMul <= 0) {
    problems.push("modifiers.costMul must be > 0.");
  }
  if (!modifiers || !Number.isFinite(modifiers.eventBias) || modifiers.eventBias < 0) {
    problems.push("modifiers.eventBias must be a finite number >= 0.");
  }
  const ai = level.ai;
  if (!ai || !Number.isFinite(ai.skill) || ai.skill < 0 || ai.skill > 1) {
    problems.push("ai.skill must be between 0 and 1.");
  }
  if (!ai || !Number.isFinite(ai.aggression) || ai.aggression < 0) {
    problems.push("ai.aggression must be a finite number >= 0.");
  }
  return problems;
}

/** A level is solvable when the reference bot clears its money target. */
export function isLevelSolvable(level: PublicEmpireLevel): boolean {
  return referenceBotResult(level).clearedAtSec !== null;
}
