/*
 * Pure Military Empire rules: the base economy, upgrade costs, rival pacing,
 * the reference planner used to validate targets, and the deterministic
 * endless generator.
 *
 * Ported from Gaming/military-empire-tycoon.js. No Phaser, no DOM: the scene,
 * the campaign validator and the unit tests all share this module.
 */

export const MAX_PREDEFINED = 100;

export type BuildingKey = "hq" | "mine" | "refinery" | "barracks" | "trainingCamp";

/** Legacy build-menu order (also the 1-5 hotkeys). */
export const BUILDING_KEYS: readonly BuildingKey[] = [
  "mine",
  "refinery",
  "barracks",
  "trainingCamp",
  "hq",
];

export const BUILDING_LABELS: Record<BuildingKey, string> = {
  mine: "Mine",
  refinery: "Refinery",
  barracks: "Barracks",
  trainingCamp: "Training Camp",
  hq: "HQ",
};

export type Buildings = Record<BuildingKey, number>;

export interface ResourceCost {
  money: number;
  steel: number;
  fuel: number;
}

export interface Capital {
  money: number;
  steel: number;
  fuel: number;
  manpower: number;
}

export interface Modifiers {
  incomeMul: number;
  costMul: number;
  taxMul: number;
}

export interface RivalAi {
  skill: number;
  aggression: number;
}

/** One campaign scenario. Plain serialisable data. */
export interface MilitaryLevel {
  id: number;
  name: string;
  startCapital: Capital;
  startBuildings?: Partial<Buildings>;
  targetMoney: number;
  timeLimitSec: number;
  ai: RivalAi;
  objective: "money";
  modifiers: Modifiers;
  note: string;
  endless?: boolean;
}

export interface Production {
  steel: number;
  fuel: number;
  manpower: number;
  money: number;
}

export const COSTS: Record<BuildingKey, ResourceCost> = {
  mine: { money: 500, steel: 0, fuel: 0 },
  refinery: { money: 500, steel: 50, fuel: 0 },
  barracks: { money: 1000, steel: 100, fuel: 0 },
  trainingCamp: { money: 2000, steel: 200, fuel: 100 },
  hq: { money: 5000, steel: 500, fuel: 500 },
};

export const BASE_BUILDINGS: Buildings = { hq: 1, mine: 0, refinery: 0, barracks: 0, trainingCamp: 0 };

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function hqMultiplier(buildings: Buildings): number {
  return 1 + (buildings.hq - 1) * 0.5;
}

export function makeBuildings(overrides: Partial<Buildings> = {}): Buildings {
  return { ...BASE_BUILDINGS, ...overrides };
}

export function buildCost(kind: BuildingKey, def: Pick<MilitaryLevel, "modifiers"> | null = null): ResourceCost {
  const base = COSTS[kind];
  const mul = def?.modifiers.costMul ?? 1;
  return {
    money: Math.round(base.money * mul),
    steel: Math.round(base.steel * mul),
    fuel: Math.round(base.fuel * mul),
  };
}

export function taxAmount(buildings: Buildings, def: Pick<MilitaryLevel, "modifiers"> | null = null): number {
  return Math.floor(100 * buildings.hq * (def?.modifiers.taxMul ?? 1));
}

/** Production per second for every resource line. */
export function production(buildings: Buildings, def: Pick<MilitaryLevel, "modifiers"> | null = null): Production {
  const mul = hqMultiplier(buildings);
  const incomeMul = def?.modifiers.incomeMul ?? 1;
  return {
    steel: buildings.mine * 5 * mul * incomeMul,
    fuel: buildings.refinery * 5 * mul * incomeMul,
    manpower: buildings.barracks * 2 * mul * incomeMul,
    money: (10 + buildings.trainingCamp * 20) * mul * incomeMul,
  };
}

export function computeScore(resources: Capital, buildings: Buildings): number {
  return Math.floor(
    resources.money +
      resources.steel * 10 +
      resources.fuel * 20 +
      resources.manpower * 50 +
      buildings.hq * 1000 +
      buildings.mine * 500 +
      buildings.refinery * 500 +
      buildings.barracks * 500 +
      buildings.trainingCamp * 1000,
  );
}

/* ---------------------------- deterministic RNG ---------------------------- */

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

/* ------------------------------ reference bot ------------------------------ */

export interface ReferenceResult {
  finalCash: number;
  bestCash: number;
  reachAt: number | null;
  buildings: Buildings;
}

/*
 * The solvability oracle: it tries a set of sensible build plans and keeps the
 * best cash result. Steel is valued 10 and fuel 20 for payback math (same
 * weights as the in-game score).
 */
export const REFERENCE_PLANS: readonly (readonly BuildingKey[])[] = [
  [],
  ["trainingCamp", "trainingCamp", "trainingCamp"],
  ["hq", "trainingCamp", "trainingCamp"],
  ["mine", "refinery", "trainingCamp", "trainingCamp", "hq", "trainingCamp"],
  ["mine", "refinery", "hq", "trainingCamp", "trainingCamp", "hq"],
  ["mine", "mine", "refinery", "hq", "trainingCamp", "hq", "trainingCamp"],
  ["mine", "refinery", "trainingCamp", "hq", "trainingCamp", "hq", "trainingCamp"],
];

export function runReferencePlan(def: MilitaryLevel, plan: readonly BuildingKey[]): ReferenceResult {
  const buildings = makeBuildings(def.startBuildings ?? {});
  const capital = def.startCapital;
  let money = capital.money;
  let steel = capital.steel;
  let fuel = capital.fuel;
  let manpower = capital.manpower;
  let index = 0;
  let reachAt: number | null = null;
  let bestCash = money;

  for (let second = 1; second <= def.timeLimitSec; second += 1) {
    const prod = production(buildings, def);
    steel += prod.steel;
    fuel += prod.fuel;
    manpower += prod.manpower;
    money += prod.money + taxAmount(buildings, def);
    if (reachAt === null && money >= def.targetMoney) reachAt = second;
    if (money > bestCash) bestCash = money;

    let guard = 0;
    while (index < plan.length && guard < 5) {
      guard += 1;
      const kind = plan[index];
      if (!kind) break;
      const cost = buildCost(kind, def);
      if (money >= cost.money && steel >= cost.steel && fuel >= cost.fuel) {
        money -= cost.money;
        steel -= cost.steel;
        fuel -= cost.fuel;
        buildings[kind] += 1;
        index += 1;
      } else break;
    }

    const remaining = def.timeLimitSec - second;
    const mul = hqMultiplier(buildings);
    const incomeMul = def.modifiers.incomeMul;
    const taxMul = def.modifiers.taxMul;
    const costMul = def.modifiers.costMul;
    const scalePart =
      buildings.mine * 5 * mul * 10 +
      buildings.refinery * 5 * mul * 20 +
      (10 + buildings.trainingCamp * 20) * mul;
    const trainPayback = ((2000 + 2000 + 2000) * costMul) / Math.max(0.01, 20 * mul * incomeMul);
    const hqPayback =
      ((5000 + 5000 + 10000) * costMul) /
      Math.max(0.01, (0.5 / mul) * scalePart + 100 * taxMul);
    if (trainPayback <= remaining * 0.55) {
      const cost = buildCost("trainingCamp", def);
      if (money >= cost.money && steel >= cost.steel && fuel >= cost.fuel) {
        money -= cost.money;
        steel -= cost.steel;
        fuel -= cost.fuel;
        buildings.trainingCamp += 1;
      }
    } else if (hqPayback <= remaining * 0.5) {
      const cost = buildCost("hq", def);
      if (money >= cost.money && steel >= cost.steel && fuel >= cost.fuel) {
        money -= cost.money;
        steel -= cost.steel;
        fuel -= cost.fuel;
        buildings.hq += 1;
      }
    }
  }

  return { finalCash: Math.floor(money), bestCash: Math.floor(bestCash), reachAt, buildings: { ...buildings } };
}

export function simulateReference(def: MilitaryLevel): ReferenceResult {
  let best: ReferenceResult | null = null;
  for (const plan of REFERENCE_PLANS) {
    const result = runReferencePlan(def, plan);
    if (!best || result.finalCash > best.finalCash) best = result;
  }
  return best ?? runReferencePlan(def, []);
}

/* -------------------------------- rival AI -------------------------------- */

export function rivalReachSecond(def: MilitaryLevel): number {
  const skill = clamp(def.ai.skill, 0, 1);
  const aggression = clamp(def.ai.aggression, 0, 1);
  const pace = clamp(0.99 - skill * 0.1 - aggression * 0.02, 0.7, 0.99);
  return Math.max(5, Math.round(def.timeLimitSec * pace));
}

export function rivalMoneyAt(def: MilitaryLevel, second: number): number {
  const reach = rivalReachSecond(def);
  const t = clamp(second / reach, 0, 1);
  const shape = Math.pow(t, 0.8 + def.ai.aggression * 0.4);
  const start = def.startCapital.money;
  return Math.round(start + (def.targetMoney - start) * shape);
}

/* --------------------------- endless generator ---------------------------- */

/**
 * Deterministic endless scenario for 101+, ported from the legacy generator.
 * `base` is the final campaign level; targets are capped so the reference bot
 * can still win before the rival and the clock.
 */
export function endlessLevel(index: number, base: MilitaryLevel): MilitaryLevel {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(index) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const def: MilitaryLevel = {
    id: num,
    name: `Perang Abadi ${k}`,
    startCapital: {
      money: Math.round(base.startCapital.money + k * 40),
      steel: Math.round(base.startCapital.steel + k * 12),
      fuel: Math.round(base.startCapital.fuel + k * 8),
      manpower: base.startCapital.manpower,
    },
    startBuildings: {},
    targetMoney: Math.round((base.targetMoney * Math.pow(1.05, k)) / 10) * 10,
    timeLimitSec: Math.min(300, base.timeLimitSec + Math.floor(k * 1.5)),
    ai: {
      skill: round2(Math.min(1, 0.9 + k * 0.004)),
      aggression: round2(clamp(0.8 + Math.sin(k + rng()) * 0.1, 0.1, 1)),
    },
    modifiers: {
      incomeMul: round2(Math.min(6, base.modifiers.incomeMul + k * 0.06)),
      costMul: round2(Math.min(1.6, base.modifiers.costMul + k * 0.006)),
      taxMul: round2(Math.max(0.12, base.modifiers.taxMul - k * 0.004)),
    },
    objective: "money",
    endless: true,
    note: "Skenario endless deterministik: target dan rival naik tiap level.",
  };

  // Keep endless levels solvable with the same par rule as the campaign.
  const ref = simulateReference(def);
  let cap = Math.max(def.startCapital.money + 200, Math.floor((ref.finalCash * 0.68) / 10) * 10);
  def.targetMoney = Math.min(def.targetMoney, cap);
  const check = simulateReference(def);
  const rival = rivalReachSecond(def);
  if (check.reachAt === null || check.reachAt >= rival - 2) {
    cap = Math.max(def.startCapital.money + 100, Math.floor((ref.finalCash * 0.58) / 10) * 10);
    def.targetMoney = Math.min(def.targetMoney, cap);
  }
  return def;
}

/* ----------------------------- level validation ---------------------------- */

export function validateMilitaryLevel(level: MilitaryLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push(`Level id ${level.id} must be a positive integer.`);
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  const capital = level.startCapital;
  for (const key of ["money", "steel", "fuel", "manpower"] as const) {
    if (!Number.isFinite(capital[key]) || capital[key] < 0) {
      problems.push(`Starting ${key} must be a non-negative number.`);
    }
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= 0) {
    problems.push(`Target money ${level.targetMoney} must be positive.`);
  }
  if (!Number.isInteger(level.timeLimitSec) || level.timeLimitSec < 10 || level.timeLimitSec > 600) {
    problems.push(`Time limit ${level.timeLimitSec} must be an integer 10-600 seconds.`);
  }
  if (!Number.isFinite(level.ai.skill) || level.ai.skill < 0 || level.ai.skill > 1) {
    problems.push(`AI skill ${level.ai.skill} must be within 0-1.`);
  }
  if (!Number.isFinite(level.ai.aggression) || level.ai.aggression < 0 || level.ai.aggression > 1) {
    problems.push(`AI aggression ${level.ai.aggression} must be within 0-1.`);
  }
  if (level.objective !== "money") problems.push(`Unknown objective "${String(level.objective)}".`);
  const modifiers = level.modifiers;
  for (const key of ["incomeMul", "costMul", "taxMul"] as const) {
    if (!Number.isFinite(modifiers[key]) || modifiers[key] <= 0) {
      problems.push(`Modifier ${key} must be positive.`);
    }
  }
  if (level.startBuildings) {
    for (const [key, value] of Object.entries(level.startBuildings)) {
      if (!(key in BASE_BUILDINGS)) problems.push(`Unknown starting building "${key}".`);
      if (!Number.isInteger(value) || (value ?? 0) < 0) problems.push(`Starting ${key} count must be a non-negative integer.`);
    }
  }
  if (typeof level.note !== "string") problems.push("Level note must be a string.");
  return problems;
}

/* --------------------------- campaign state machine ------------------------ */

export type CampaignReason = "" | "target" | "rival" | "time" | "cheat";

export interface CampaignState {
  def: MilitaryLevel;
  endless: boolean;
  resources: Capital;
  buildings: Buildings;
  score: number;
  elapsed: number;
  bonusTime: number;
  timeLeft: number;
  rivalMoney: number;
  over: boolean;
  won: boolean;
  reason: CampaignReason;
  cheated: boolean;
  freeze: boolean;
  resultShown: boolean;
}

export type CampaignAction =
  | { type: "collect_bonus" }
  | { type: "build"; building: BuildingKey };

export function createCampaignState(def: MilitaryLevel): CampaignState {
  const capital = def.startCapital;
  return {
    def,
    endless: Boolean(def.endless),
    resources: {
      money: Number(capital.money) || 0,
      steel: Number(capital.steel) || 0,
      fuel: Number(capital.fuel) || 0,
      manpower: Number(capital.manpower) || 0,
    },
    buildings: makeBuildings(def.startBuildings ?? {}),
    score: 0,
    elapsed: 0,
    bonusTime: 0,
    timeLeft: def.timeLimitSec,
    rivalMoney: Number(capital.money) || 0,
    over: false,
    won: false,
    reason: "",
    cheated: false,
    freeze: false,
    resultShown: false,
  };
}

/** One simulated second: production, rival pacing and win/lose checks. */
export function stepCampaignSecond(state: CampaignState): void {
  if (state.over) return;
  const def = state.def;
  state.elapsed += 1;
  state.timeLeft = Math.max(0, def.timeLimitSec + state.bonusTime - state.elapsed);
  const prod = production(state.buildings, def);
  state.resources.steel += prod.steel;
  state.resources.fuel += prod.fuel;
  state.resources.manpower += prod.manpower;
  state.resources.money += prod.money;
  state.score = computeScore(state.resources, state.buildings);
  state.rivalMoney = rivalMoneyAt(def, state.elapsed);

  if (state.resources.money >= def.targetMoney) {
    state.over = true;
    state.won = true;
    state.reason = "target";
  } else if (state.rivalMoney >= def.targetMoney) {
    state.over = true;
    state.reason = "rival";
  } else if (state.timeLeft <= 0) {
    state.over = true;
    state.reason = "time";
  }
}

export function applyCampaignAction(state: CampaignState, action: CampaignAction): boolean {
  if (state.over) return false;
  if (action.type === "collect_bonus") {
    state.resources.money += taxAmount(state.buildings, state.def);
  } else {
    const cost = buildCost(action.building, state.def);
    if (
      state.resources.money < cost.money ||
      state.resources.steel < cost.steel ||
      state.resources.fuel < cost.fuel
    ) {
      return false;
    }
    state.resources.money -= cost.money;
    state.resources.steel -= cost.steel;
    state.resources.fuel -= cost.fuel;
    state.buildings[action.building] += 1;
  }
  state.score = computeScore(state.resources, state.buildings);
  if (state.resources.money >= state.def.targetMoney) {
    state.over = true;
    state.won = true;
    state.reason = "target";
  }
  return true;
}

/* ------------------------ free-play sandbox (rooms) ------------------------ */

export interface SandboxState {
  resources: Capital;
  buildings: Buildings;
  score: number;
}

/** Room free-play state from the legacy online mode (rooms arrive later). */
export function createSandboxState(): SandboxState {
  return {
    resources: { money: 1000, steel: 0, fuel: 0, manpower: 10 },
    buildings: makeBuildings(),
    score: 0,
  };
}

export function stepSandbox(state: SandboxState, dt: number): void {
  const mul = hqMultiplier(state.buildings);
  state.resources.steel += state.buildings.mine * 5 * mul * dt;
  state.resources.fuel += state.buildings.refinery * 5 * mul * dt;
  state.resources.manpower += state.buildings.barracks * 2 * mul * dt;
  state.resources.money += (10 + state.buildings.trainingCamp * 20) * mul * dt;
  state.score = computeScore(state.resources, state.buildings);
}

export function applySandboxAction(state: SandboxState, action: CampaignAction): boolean {
  if (action.type === "collect_bonus") {
    state.resources.money += 100 * state.buildings.hq;
  } else {
    const cost = COSTS[action.building];
    if (
      state.resources.money < cost.money ||
      state.resources.steel < cost.steel ||
      state.resources.fuel < cost.fuel
    ) {
      return false;
    }
    state.resources.money -= cost.money;
    state.resources.steel -= cost.steel;
    state.resources.fuel -= cost.fuel;
    state.buildings[action.building] += 1;
  }
  state.score = computeScore(state.resources, state.buildings);
  return true;
}

/* --------------------------------- display -------------------------------- */

export function formatTime(totalSeconds: number): string {
  const total = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function formatMoney(value: number): string {
  const floored = Math.floor(Math.max(0, value));
  return `$${floored.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}
