/*
 * Pure Port Empire rules, ported from Gaming/port-empire-tycoon.js.
 * No Phaser, no DOM: the scene renders a PortState, the campaign validator
 * runs the reference policy headlessly and the unit tests drive processDay.
 *
 * Economy: ships arrive every day. Cranes process cargo (15 per crane per
 * day); unloading earns $10/cargo, loading earns $15/cargo and a fully served
 * ship departs for a $500 bonus. Warehouses hold port cargo (100 each) and
 * every crane/warehouse charges daily upkeep.
 */

export const MAX_PREDEFINED = 100;

export const CRANE_BASE_COST = 1500;
export const WAREHOUSE_BASE_COST = 2000;
export const CRANE_UPKEEP = 50;
export const WAREHOUSE_UPKEEP = 100;
export const SHIP_WAIT_LIMIT = 5;
export const WAREHOUSE_CAPACITY = 100;
export const CRANE_POWER = 15;

export const SHIP_NAMES: readonly string[] = [
  "MV Ocean",
  "SS Cargo",
  "Blue Wave",
  "Titan",
  "Neptune",
  "Star Voyager",
];

/** Legacy NO_LEVEL_START: facilities when a level does not override them. */
export const DEFAULT_START = Object.freeze({
  docks: 3,
  cranes: 2,
  warehouses: 2,
  reputation: 100,
});

/* ------------------------------- level data ------------------------------- */

export interface PortStart {
  docks: number;
  cranes: number;
  warehouses: number;
  reputation: number;
}

export interface PortModifiers {
  incomeMul: number;
  costMul: number;
  eventBias: number;
}

export interface PortAi {
  skill: number;
  aggression: number;
}

/** Plain, serialisable campaign level (legacy LEVELS entry). */
export interface PortLevel {
  /** Legacy numeric level id; also seeds the deterministic ship traffic. */
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  /** Hard deadline in days (the game is turn/day based). */
  dayLimit: number;
  /** Optional facility overrides for the level start. */
  start?: Partial<PortStart>;
  modifiers: PortModifiers;
  ai: PortAi;
  /** Deterministic ship-traffic seed. */
  seed: number;
  note?: string;
}

/* --------------------------------- ships ---------------------------------- */

export type ShipStatus = "waiting" | "docked" | "departed" | "left";

export interface Ship {
  id: number;
  name: string;
  cargoToUnload: number;
  cargoToLoad: number;
  status: ShipStatus;
  daysWaiting: number;
  daysInPort: number;
  noDockDay: number;
}

/* -------------------------------- campaign -------------------------------- */

export type PortResult = "won" | "bankrupt" | "rival" | "timeout";

export interface PortState {
  levelNum: number;
  levelName: string;
  note: string;
  money: number;
  day: number;
  daysPlayed: number;
  docks: number;
  cranes: number;
  warehouses: number;
  ships: Ship[];
  portCargo: number;
  reputation: number;
  gameOver: boolean;
  result: PortResult | null;
  message: string;
  rngSeed: number;
  nextShipId: number;
  targetMoney: number;
  dayLimit: number;
  incomeMul: number;
  costMul: number;
  eventBias: number;
  aiSkill: number;
  aiAggression: number;
  rivalEnabled: boolean;
  rivalDaily: number;
  rivalMoney: number;
  cheated: boolean;
}

export interface RngState {
  rngSeed: number;
}

export interface ReferenceResult {
  levelNum: number;
  money: number;
  peakMoney: number;
  peakDay: number;
  day: number;
  daysPlayed: number;
  won: boolean;
  result: PortResult | null;
  targetDay: number;
  rivalAtTarget: number;
  rivalMoney: number;
  reputation: number;
}

/* --------------------------------- helpers -------------------------------- */

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/** Deterministic RNG state stored as a plain number (safe for room sync). */
export function nextRandom(state: RngState): number {
  state.rngSeed = (state.rngSeed + 0x6d2b79f5) >>> 0;
  let t = state.rngSeed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rivalDailyFor(level: PortLevel): number {
  const targetGap = Math.max(0, (level.targetMoney || 0) - (level.startMoney || 0));
  if (targetGap <= 0 || !level.dayLimit) return 0;
  const skill = clamp(Number(level.ai?.skill) || 0, 0, 100);
  const raceFrac = 1.25 - skill * 0.0015; // skill 0 -> 125% of deadline, 100 -> 110%
  const raceDays = Math.max(3, Math.round(level.dayLimit * raceFrac));
  return Math.max(1, Math.round(targetGap / raceDays));
}

export function cargoCapacity(state: Pick<PortState, "warehouses">): number {
  return state.warehouses * WAREHOUSE_CAPACITY;
}

export function craneCost(state: Pick<PortState, "costMul">): number {
  return Math.round(CRANE_BASE_COST * state.costMul);
}

export function warehouseCost(state: Pick<PortState, "costMul">): number {
  return Math.round(WAREHOUSE_BASE_COST * state.costMul);
}

export function dailyUpkeep(state: Pick<PortState, "cranes" | "warehouses" | "costMul">): number {
  // Upkeep stays near the base rate: costMul is an investment tax, not a
  // permanent bleed, otherwise expensive levels become unsolvable.
  return Math.round(
    (state.cranes * CRANE_UPKEEP + state.warehouses * WAREHOUSE_UPKEEP) *
      (1 + (state.costMul - 1) * 0.35),
  );
}

export function shipsByStatus(state: Pick<PortState, "ships">, status: ShipStatus): Ship[] {
  return state.ships.filter((ship) => ship.status === status);
}

/* ------------------------------- level setup ------------------------------ */

export function createInitialState(level: PortLevel): PortState {
  const start: PortStart = { ...DEFAULT_START, ...(level.start ?? {}) };
  const rivalDaily = rivalDailyFor(level);
  return {
    levelNum: level.id || 0,
    levelName: level.name || "Port Shift",
    note: level.note || "",
    money: Math.round(Number(level.startMoney) || 5000),
    day: 1,
    daysPlayed: 0,
    docks: Math.max(1, Math.floor(start.docks)),
    cranes: Math.max(0, Math.floor(start.cranes)),
    warehouses: Math.max(1, Math.floor(start.warehouses)),
    ships: [],
    portCargo: 0,
    reputation: Math.max(1, Math.floor(start.reputation)),
    gameOver: false,
    result: null,
    message: "",
    rngSeed: (Number(level.seed) || 1) >>> 0,
    nextShipId: 1,
    targetMoney: Math.max(0, Math.round(Number(level.targetMoney) || 0)),
    dayLimit: Math.max(0, Math.floor(Number(level.dayLimit) || 0)),
    incomeMul: Number(level.modifiers?.incomeMul) || 1,
    costMul: Number(level.modifiers?.costMul) || 1,
    eventBias: clamp(Number(level.modifiers?.eventBias) || 0, 0, 1),
    aiSkill: clamp(Number(level.ai?.skill) || 0, 0, 100),
    aiAggression: clamp(Number(level.ai?.aggression) || 0, 0, 100),
    rivalEnabled: rivalDaily > 0,
    rivalDaily,
    rivalMoney: rivalDaily > 0 ? Math.round(Number(level.startMoney) || 0) : 0,
    cheated: false,
  };
}

export function spawnShips(state: PortState): void {
  const spawnMax = 2 + Math.round(state.eventBias * 2); // 2..4 -> 1..4 ships
  const count = 1 + Math.floor(nextRandom(state) * spawnMax);
  const minCargo = 10 + Math.round(state.eventBias * 6);
  const spread = 40 + Math.round(state.eventBias * 20);
  for (let i = 0; i < count; i += 1) {
    const name = SHIP_NAMES[Math.floor(nextRandom(state) * SHIP_NAMES.length)] ?? "MV Ocean";
    const number = 100 + Math.floor(nextRandom(state) * 900);
    const cargoToUnload = minCargo + Math.floor(nextRandom(state) * spread);
    // Each ship imports at least as much as it exports, so the port can never
    // deadlock with ships that have nothing left to unload and no stock to load.
    const cargoToLoad = Math.min(cargoToUnload, minCargo + Math.floor(nextRandom(state) * spread));
    state.ships.push({
      id: state.nextShipId++,
      name: `${name} ${number}`,
      cargoToUnload,
      cargoToLoad,
      status: "waiting",
      daysWaiting: 0,
      daysInPort: 0,
      noDockDay: 0,
    });
  }
}

/* ------------------------------- day tick --------------------------------- */

/** One "Next Day" tick. Mutates state; returns state.result or null. */
export function processDay(state: PortState): PortResult | null {
  if (state.gameOver) return state.result;
  state.day += 1;
  state.daysPlayed += 1;

  const income = state.incomeMul;
  const processingPower = state.cranes * CRANE_POWER;
  let remainingPower = processingPower;
  const dockedShips = state.ships.filter((ship) => ship.status === "docked");
  for (const ship of dockedShips) ship.daysInPort += 1;

  // Pass 1 - unload into the warehouse (all ships first, so stock exists for loading).
  for (const ship of dockedShips) {
    const unloadAmount = Math.min(
      ship.cargoToUnload,
      remainingPower,
      cargoCapacity(state) - state.portCargo,
    );
    if (unloadAmount > 0) {
      ship.cargoToUnload -= unloadAmount;
      state.portCargo += unloadAmount;
      state.money += Math.round(unloadAmount * 10 * income);
      remainingPower -= unloadAmount;
    }
  }

  // Pass 2 - load from the shared warehouse stock.
  for (const ship of dockedShips) {
    const loadAmount = Math.min(ship.cargoToLoad, remainingPower, state.portCargo);
    if (loadAmount > 0) {
      ship.cargoToLoad -= loadAmount;
      state.portCargo -= loadAmount;
      state.money += Math.round(loadAmount * 15 * income);
      remainingPower -= loadAmount;
    }
  }

  const released: Ship[] = [];
  for (const ship of dockedShips) {
    if (ship.cargoToUnload <= 0 && ship.cargoToLoad <= 0) {
      ship.status = "departed";
      state.money += Math.round(500 * income);
      state.reputation += 2;
      state.message = `${ship.name} departed successfully!`;
    } else if (ship.cargoToUnload <= 0 && ship.cargoToLoad > 0 && state.portCargo <= 0) {
      // Nothing left to unload and no stock to load: release the berth instead
      // of deadlocking the dock forever. The ship rejoins at the back of the queue.
      ship.status = "waiting";
      ship.daysWaiting = Math.max(1, ship.daysWaiting);
      ship.noDockDay = state.day;
      released.push(ship);
    }
  }
  state.ships = state.ships.filter((ship) => ship.status !== "departed");
  if (released.length) {
    state.ships = state.ships.filter((ship) => !released.includes(ship));
    state.ships.push(...released);
  }

  // Patience: ships waiting more than 5 days leave (reputation hit, rival gains).
  for (const ship of state.ships) {
    if (ship.status !== "waiting") continue;
    ship.daysWaiting += 1;
    if (ship.daysWaiting > SHIP_WAIT_LIMIT) {
      ship.status = "left";
      state.reputation -= 15;
      state.message = `${ship.name} left due to long wait!`;
      if (state.rivalEnabled) state.rivalMoney += Math.round(60 + state.aiAggression * 2.2);
    }
  }
  state.ships = state.ships.filter((ship) => ship.status !== "left");

  // Dock waiting ships (stable order; a ship released today waits one day).
  let availableDocks = state.docks - state.ships.filter((ship) => ship.status === "docked").length;
  for (const ship of state.ships) {
    if (availableDocks <= 0) break;
    if (ship.status === "waiting" && ship.noDockDay !== state.day) {
      ship.status = "docked";
      ship.daysInPort = 1;
      availableDocks -= 1;
    }
  }

  spawnShips(state);

  const upkeep = dailyUpkeep(state);
  state.money -= upkeep;

  // Rival port bot advances; it starts with the same capital as the player.
  if (state.rivalEnabled) state.rivalMoney += state.rivalDaily;

  if (!state.message.includes("departed") && !state.message.includes("left")) {
    state.message = `Day ${state.day} started. Upkeep: $${upkeep}.`;
  }

  const metTarget = state.targetMoney > 0 && state.money >= state.targetMoney;
  if (metTarget) {
    state.gameOver = true;
    state.result = "won";
    state.message = `Target reached! $${state.money} / $${state.targetMoney}`;
  } else if (state.reputation <= 0 || state.money < -2000) {
    state.gameOver = true;
    state.result = "bankrupt";
    state.message = "Port went bankrupt or reputation was ruined.";
  } else if (state.rivalEnabled && state.rivalMoney >= state.targetMoney) {
    state.gameOver = true;
    state.result = "rival";
    state.message = "The rival port reached the target first.";
  } else if (state.dayLimit > 0 && state.daysPlayed >= state.dayLimit) {
    state.gameOver = true;
    state.result = "timeout";
    state.message = "The day limit is over - target not reached.";
  }
  return state.result;
}

/* -------------------------------- actions --------------------------------- */

export function applyBuildAction(state: PortState, type: string): boolean {
  if (state.gameOver) return false;
  if (type === "build_crane") {
    const cost = craneCost(state);
    if (state.money < cost) return false;
    state.money -= cost;
    state.cranes += 1;
    state.message = "Built a new Crane!";
    return true;
  }
  if (type === "build_warehouse") {
    const cost = warehouseCost(state);
    if (state.money < cost) return false;
    state.money -= cost;
    state.warehouses += 1;
    state.message = "Built a new Warehouse!";
    return true;
  }
  return false;
}

/**
 * Reference policy used by the solvability harness (and useful as a par bot):
 * invest in cranes while the queue is longer than one day of processing, and
 * in warehouse space when unload capacity would be wasted.
 */
export function referencePolicy(state: PortState): string[] {
  if (state.gameOver) return [];
  const daysLeft = state.dayLimit > 0 ? state.dayLimit - state.daysPlayed : 999;
  const growth = daysLeft > 3 && state.daysPlayed < state.dayLimit * 0.6;
  const craneCap = Math.min(14, 6 + state.docks * 3);
  const waiting = state.ships.filter((ship) => ship.status === "waiting").length;
  const backlog = state.ships.reduce(
    (n, ship) => n + (ship.status === "docked" ? ship.cargoToUnload + ship.cargoToLoad : 0),
    0,
  );
  const spare = cargoCapacity(state) - state.portCargo;

  // Storage only when unloading is actually blocked.
  if (
    spare < 40 &&
    state.warehouses < 6 &&
    state.money >= warehouseCost(state) + 250 &&
    daysLeft > 3
  ) {
    return ["build_warehouse"];
  }
  // Cranes while there is a queue worth processing (or room to grow).
  if (
    state.cranes < craneCap &&
    state.money >= craneCost(state) + 250 &&
    (growth || waiting > 3 || backlog > state.cranes * 20)
  ) {
    return ["build_crane"];
  }
  return [];
}

/**
 * Runs the reference policy on a level. Used offline to validate every
 * predefined target and at runtime to price endless levels.
 */
export function runReferenceBot(level: PortLevel): ReferenceResult {
  const state = createInitialState(level);
  const limit = state.dayLimit > 0 ? state.dayLimit : 400;
  let targetDay = 0;
  let rivalAtTarget = 0;
  let peakMoney = state.money;
  let peakDay = 0;
  while (!state.gameOver && state.daysPlayed < limit) {
    for (let guard = 0; guard < 6; guard += 1) {
      const actions = referencePolicy(state);
      const action = actions[0];
      if (!action || !applyBuildAction(state, action)) break;
    }
    processDay(state);
    if (state.money > peakMoney) {
      peakMoney = state.money;
      peakDay = state.daysPlayed;
    }
    if (state.result === "won" && !targetDay) {
      targetDay = state.daysPlayed;
      rivalAtTarget = state.rivalMoney;
    }
  }
  return {
    levelNum: state.levelNum,
    money: state.money,
    peakMoney,
    peakDay,
    day: state.day,
    daysPlayed: state.daysPlayed,
    won: state.result === "won",
    result: state.result,
    targetDay,
    rivalAtTarget,
    rivalMoney: state.rivalMoney,
    reputation: state.reputation,
  };
}

/* ------------------------------ formatting -------------------------------- */

export function formatMoney(value: number): string {
  const rounded = Math.floor(value);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}$${Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export function levelLabel(levelNum: number): string {
  const n = Math.max(1, Math.floor(Number(levelNum) || 1));
  return n <= MAX_PREDEFINED ? `${n}/${MAX_PREDEFINED}` : `${n} \u221e`;
}

/* ------------------------------- validation -------------------------------- */

/** Structural problems with a level payload; empty when it is fine. */
export function validatePortLevel(level: PortLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) problems.push("startMoney must be >= 0.");
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= 0) {
    problems.push("targetMoney must be > 0.");
  }
  if (!Number.isFinite(level.dayLimit) || level.dayLimit <= 0) problems.push("dayLimit must be > 0.");
  const modifiers = level.modifiers;
  if (!modifiers || !Number.isFinite(modifiers.incomeMul) || modifiers.incomeMul <= 0) {
    problems.push("modifiers.incomeMul must be > 0.");
  }
  if (!modifiers || !Number.isFinite(modifiers.costMul) || modifiers.costMul <= 0) {
    problems.push("modifiers.costMul must be > 0.");
  }
  if (
    !modifiers ||
    !Number.isFinite(modifiers.eventBias) ||
    modifiers.eventBias < 0 ||
    modifiers.eventBias > 1
  ) {
    problems.push("modifiers.eventBias must be between 0 and 1.");
  }
  const ai = level.ai;
  if (!ai || !Number.isFinite(ai.skill) || ai.skill < 0 || ai.skill > 100) {
    problems.push("ai.skill must be between 0 and 100.");
  }
  if (!ai || !Number.isFinite(ai.aggression) || ai.aggression < 0 || ai.aggression > 100) {
    problems.push("ai.aggression must be between 0 and 100.");
  }
  if (!Number.isInteger(level.seed) || level.seed < 0) {
    problems.push("seed must be a non-negative integer.");
  }
  if (level.start) {
    const start = level.start;
    if (start.docks !== undefined && (!Number.isFinite(start.docks) || start.docks < 1)) {
      problems.push("start.docks must be >= 1.");
    }
    if (start.cranes !== undefined && (!Number.isFinite(start.cranes) || start.cranes < 0)) {
      problems.push("start.cranes must be >= 0.");
    }
    if (start.warehouses !== undefined && (!Number.isFinite(start.warehouses) || start.warehouses < 1)) {
      problems.push("start.warehouses must be >= 1.");
    }
    if (start.reputation !== undefined && (!Number.isFinite(start.reputation) || start.reputation < 1)) {
      problems.push("start.reputation must be >= 1.");
    }
  }
  return problems;
}
