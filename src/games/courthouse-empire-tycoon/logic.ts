/*
 * Pure Courthouse Empire rules, ported from Gaming/courthouse-empire-tycoon.js.
 * No Phaser, no DOM: the scene, the campaign session, the level validator and
 * the unit tests all share this module.
 *
 * The legacy simulation rolled case arrivals with Math.random(). This port
 * keeps the same distribution but draws from a mulberry32 stream stored in the
 * state, so a level replays identically and tests stay deterministic.
 */

export const GRID_COLS = 12;
export const GRID_ROWS = 6;
export const MAX_PREDEFINED = 100;
export const MAX_LEVEL = 9999;
export const BASE_INCOME = 50;

export type BuildingType = "courtroom" | "cell" | "office";
export type CheatId = "money" | "time" | "win";
export type EndReason = "target" | "time" | "cheat";
export type Phase = "play" | "over";

export interface CourthouseModifiers {
  incomeMul: number;
  costMul: number;
  eventBias: number;
}

export interface CourthouseAi {
  skill: number;
  aggression: number;
}

/** One campaign scenario. Plain serialisable data (see levels.ts). */
export interface CourthouseLevel {
  name: string;
  startMoney: number;
  targetMoney: number;
  timeLimitSec: number;
  modifiers: CourthouseModifiers;
  ai: CourthouseAi;
  note: string;
  endless?: boolean;
}

export const BUILDING_ORDER: readonly BuildingType[] = ["courtroom", "cell", "office"];

export const BUILDING_LABELS: Record<BuildingType, string> = {
  courtroom: "Ruang Sidang",
  cell: "Sel Tahanan",
  office: "Kantor",
};

/** Short labels drawn inside a board cell. */
export const BUILDING_SHORT: Record<BuildingType, string> = {
  courtroom: "Sidang",
  cell: "Sel",
  office: "Kantor",
};

export const BASE_COSTS: Record<BuildingType, number> = { courtroom: 500, cell: 300, office: 400 };
export const BASE_CAPACITY = { courtroom: 5, cell: 3 } as const;

export interface Building {
  type: BuildingType;
  x: number;
  y: number;
}

export interface CourthouseResult {
  win: boolean;
  reason: EndReason;
  level: number;
  day: number;
  money: number;
  reputation: number;
}

export interface TickReport {
  day: number;
  arrivals: number;
  processed: number;
  capacity: number;
  income: number;
  offices: number;
  backlogPenalty: number;
}

export interface CourthouseState {
  levelIndex: number;
  level: CourthouseLevel;
  money: number;
  day: number;
  reputation: number;
  casesPending: number;
  buildings: Building[];
  buildMode: BuildingType | null;
  speed: number;
  phase: Phase;
  result: CourthouseResult | null;
  cheated: boolean;
  extraDays: number;
  rng: number;
  lastTick: TickReport | null;
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** mulberry32: the deterministic stream shared by the level generator and the day sim. */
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

/** mulberry32 step; mutates the state seed and returns 0..1. */
function nextRandom(state: CourthouseState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function seedForLevel(index: number): number {
  return (Math.imul(Math.max(1, Math.floor(index)), 7919) + 13) >>> 0 || 1;
}

export function cloneLevel(level: CourthouseLevel): CourthouseLevel {
  return {
    name: level.name,
    startMoney: level.startMoney,
    targetMoney: level.targetMoney,
    timeLimitSec: level.timeLimitSec,
    modifiers: { ...level.modifiers },
    ai: { ...level.ai },
    note: level.note,
    endless: level.endless,
  };
}

export function createCourthouseState(
  level: CourthouseLevel,
  levelIndex: number,
  seed = seedForLevel(levelIndex),
): CourthouseState {
  return {
    levelIndex,
    level: cloneLevel(level),
    money: level.startMoney,
    day: 0,
    reputation: 10,
    casesPending: 0,
    buildings: [],
    buildMode: null,
    speed: 1,
    phase: "play",
    result: null,
    cheated: false,
    extraDays: 0,
    rng: (seed >>> 0) || 1,
    lastTick: null,
  };
}

export function countBuildings(state: CourthouseState, type: BuildingType): number {
  let total = 0;
  for (const building of state.buildings) if (building.type === type) total += 1;
  return total;
}

export function buildingCost(state: CourthouseState, type: BuildingType): number {
  return Math.round(BASE_COSTS[type] * (state.level.modifiers.costMul || 1));
}

export function capacityNow(state: CourthouseState): number {
  const raw =
    countBuildings(state, "courtroom") * BASE_CAPACITY.courtroom +
    countBuildings(state, "cell") * BASE_CAPACITY.cell;
  return Math.max(0, Math.floor(raw * (1 - 0.2 * (state.level.ai.skill || 0))));
}

export function timeLimit(state: CourthouseState): number {
  return state.level.timeLimitSec + state.extraDays;
}

export type BuildReason = "phase" | "bounds" | "occupied" | "money" | "";

export interface BuildCheck {
  ok: boolean;
  reason: BuildReason;
}

export function canBuild(
  state: CourthouseState,
  type: BuildingType,
  x: number,
  y: number,
): BuildCheck {
  if (state.phase !== "play") return { ok: false, reason: "phase" };
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= GRID_COLS ||
    y >= GRID_ROWS
  ) {
    return { ok: false, reason: "bounds" };
  }
  if (state.buildings.some((building) => building.x === x && building.y === y)) {
    return { ok: false, reason: "occupied" };
  }
  if (state.money < buildingCost(state, type)) return { ok: false, reason: "money" };
  return { ok: true, reason: "" };
}

export function build(state: CourthouseState, type: BuildingType, x: number, y: number): boolean {
  const check = canBuild(state, type, x, y);
  if (!check.ok) return false;
  state.money -= buildingCost(state, type);
  state.buildings.push({ type, x, y });
  return true;
}

/** Toggles the selected building type, mirroring the legacy control bar. */
export function selectBuildMode(state: CourthouseState, type: BuildingType): void {
  state.buildMode = state.buildMode === type ? null : type;
}

export function cycleSpeed(state: CourthouseState): number {
  state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 3 : 1;
  return state.speed;
}

/**
 * One simulation day, ported from the legacy tick(): cases arrive, capacity
 * processes them for income, backlog hurts reputation, then the win/lose
 * checks run (target first, like the legacy order).
 */
export function tickDay(state: CourthouseState): TickReport | null {
  if (state.phase !== "play") return null;

  state.day += 1;
  const modifiers = state.level.modifiers;
  const ai = state.level.ai;
  const arrivals = Math.max(0, 1 + Math.floor(nextRandom(state) * 4) + (modifiers.eventBias || 0));
  state.casesPending += arrivals;

  const capacity = capacityNow(state);
  const processed = Math.min(state.casesPending, capacity);
  state.casesPending -= processed;

  const income = Math.round(processed * BASE_INCOME * (modifiers.incomeMul ?? 1));
  state.money += income;

  const offices = countBuildings(state, "office");
  state.reputation += Math.floor(processed / 5) + offices;

  let backlogPenalty = 0;
  if (capacity > 0 && state.casesPending > capacity * 2) {
    backlogPenalty = 1 + Math.floor((ai.aggression || 0) * 2);
    state.reputation = Math.max(0, state.reputation - backlogPenalty);
  }

  const report: TickReport = {
    day: state.day,
    arrivals,
    processed,
    capacity,
    income,
    offices,
    backlogPenalty,
  };
  state.lastTick = report;

  if (state.money >= state.level.targetMoney) endLevel(state, true, "target");
  else if (state.day >= timeLimit(state)) endLevel(state, false, "time");

  return report;
}

export function endLevel(state: CourthouseState, win: boolean, reason: EndReason): void {
  if (state.phase === "over") return;
  state.phase = "over";
  state.result = {
    win,
    reason,
    level: state.levelIndex,
    day: state.day,
    money: state.money,
    reputation: state.reputation,
  };
}

/** Legacy cheat card: +$1000, +30 days, or an instant win. All mark the level cheated. */
export function applyCheat(state: CourthouseState, id: CheatId): void {
  if (state.phase !== "play") return;
  state.cheated = true;
  if (id === "money") {
    state.money += 1000;
    if (state.money >= state.level.targetMoney) endLevel(state, true, "cheat");
  } else if (id === "time") {
    state.extraDays += 30;
  } else {
    state.money = Math.max(state.money, state.level.targetMoney);
    endLevel(state, true, "cheat");
  }
}

export function validateCourthouseLevel(level: CourthouseLevel): string[] {
  const problems: string[] = [];
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push(`Starting money ${level.startMoney} must be a non-negative number.`);
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= level.startMoney) {
    problems.push(`Target money ${level.targetMoney} must exceed the starting money.`);
  }
  if (!Number.isInteger(level.timeLimitSec) || level.timeLimitSec < 1 || level.timeLimitSec > 2000) {
    problems.push(`Time limit ${level.timeLimitSec} must be an integer 1-2000 days.`);
  }
  const modifiers = level.modifiers;
  if (!Number.isFinite(modifiers.incomeMul) || modifiers.incomeMul <= 0 || modifiers.incomeMul > 5) {
    problems.push(`Income multiplier ${modifiers.incomeMul} must be in (0, 5].`);
  }
  if (!Number.isFinite(modifiers.costMul) || modifiers.costMul <= 0 || modifiers.costMul > 5) {
    problems.push(`Cost multiplier ${modifiers.costMul} must be in (0, 5].`);
  }
  if (!Number.isInteger(modifiers.eventBias) || modifiers.eventBias < -3 || modifiers.eventBias > 3) {
    problems.push(`Event bias ${modifiers.eventBias} must be an integer -3..3.`);
  }
  if (!Number.isFinite(level.ai.skill) || level.ai.skill < 0 || level.ai.skill > 1) {
    problems.push(`AI skill ${level.ai.skill} must be in [0, 1].`);
  }
  if (!Number.isFinite(level.ai.aggression) || level.ai.aggression < 0 || level.ai.aggression > 1) {
    problems.push(`AI aggression ${level.ai.aggression} must be in [0, 1].`);
  }
  if (typeof level.note !== "string") problems.push("Level note must be a string.");
  return problems;
}

export interface ReferenceRun {
  won: boolean;
  days: number;
  money: number;
}

function firstEmpty(state: CourthouseState): { x: number; y: number } | null {
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      if (!state.buildings.some((building) => building.x === x && building.y === y)) return { x, y };
    }
  }
  return null;
}

/**
 * Greedy reference player used by the level validator and the tests: it builds
 * just enough capacity to clear the daily arrivals, then saves the rest toward
 * the target. It proves a level is reachable without the real UI.
 */
export function referenceRun(level: CourthouseLevel, levelIndex = 1): ReferenceRun {
  const state = createCourthouseState(level, levelIndex);
  const desiredCapacity = 5 + Math.max(0, level.modifiers.eventBias);
  let guard = 0;
  while (state.phase === "play" && guard < 5000) {
    guard += 1;
    while (capacityNow(state) < desiredCapacity) {
      const type: BuildingType | null =
        state.money >= buildingCost(state, "courtroom")
          ? "courtroom"
          : state.money >= buildingCost(state, "cell")
            ? "cell"
            : null;
      if (!type) break;
      const spot = firstEmpty(state);
      if (!spot) break;
      if (!build(state, type, spot.x, spot.y)) break;
    }
    tickDay(state);
  }
  return { won: state.result?.win ?? false, days: state.day, money: state.money };
}
