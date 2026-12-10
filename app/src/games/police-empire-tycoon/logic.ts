/*
 * Pure Police Empire rules, ported from Gaming/police-empire-tycoon.js:
 * the police economy (hire officers, build cells, patrol, upgrade equipment),
 * the per-second station simulation, crime waves, campaign progress helpers
 * and the deterministic reference bot used to validate level targets.
 *
 * No Phaser, no DOM: the Phaser scene, the campaign session and the unit
 * tests all share this module.
 */

export const MAX_PREDEFINED = 100;
export const MAX_LEVEL = 9999;
/** One day is ten simulated seconds (one tick = one second). */
export const DAY_TICKS = 10;
export const TICK_MS = 1000;

export type ActionType = "hire" | "build" | "patrol" | "upgrade";

export const BASE_COSTS: Record<ActionType, number> = {
  hire: 500,
  build: 1000,
  patrol: 100,
  upgrade: 2000,
};
export const BASE_PROCESS_INCOME = 50;

export interface PoliceModifiers {
  incomeMul: number;
  costMul: number;
  crimeBias: number;
  eventBias: number;
}

export interface PoliceAi {
  skill: number;
  aggression: number;
}

/** One campaign scenario. Plain serialisable data (see levels.ts). */
export interface PoliceLevel {
  id: number;
  name: string;
  startCapital: number;
  /** Target police value = cash + asset value of officers and cells. */
  targetMoney: number;
  timeLimitSec: number;
  ai: PoliceAi;
  objective: "networth";
  modifiers: PoliceModifiers;
  note: string;
  endless?: boolean;
}

export const DEFAULT_MODS: PoliceModifiers = { incomeMul: 1, costMul: 1, crimeBias: 0, eventBias: 0 };
export const DEFAULT_AI: PoliceAi = { skill: 0, aggression: 0 };

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/** Deterministic RNG shared by the endless generator and the solo simulation. */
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

/** Stable per-level seed, ported from the legacy campaign. */
export function levelSeed(id: number): number {
  return ((id * 2654435761) ^ 0x9e3779b9) >>> 0;
}

/* ------------------------------- station state ------------------------------ */

export type PolicePhase = "play" | "over";
export type EndReason = "target" | "time" | "reputation" | "cheat";

export interface PoliceResult {
  win: boolean;
  reason: EndReason;
  level: number;
  day: number;
  tick: number;
  money: number;
  value: number;
}

export interface PoliceState {
  level: number;
  levelName: string;
  def: PoliceLevel;
  endless: boolean;
  money: number;
  day: number;
  tick: number;
  officers: number;
  cells: number;
  reputation: number;
  prisoners: number;
  crimeRate: number;
  messages: string[];
  phase: PolicePhase;
  result: PoliceResult | null;
  cheated: boolean;
}

export function cloneLevel(def: PoliceLevel): PoliceLevel {
  return {
    ...def,
    ai: { ...def.ai },
    modifiers: { ...def.modifiers },
  };
}

export function createState(def: PoliceLevel): PoliceState {
  const level = cloneLevel(def);
  return {
    level: level.id,
    levelName: level.name,
    def: level,
    endless: Boolean(level.endless),
    money: level.startCapital,
    day: 1,
    tick: 0,
    officers: 2,
    cells: 2,
    reputation: 50,
    prisoners: 0,
    crimeRate: clamp(30 + (level.modifiers.crimeBias || 0), 0, 100),
    messages: [`Level ${level.id}: ${level.name}`, level.note],
    phase: "play",
    result: null,
    cheated: false,
  };
}

export function addMessage(state: PoliceState, message: string): void {
  state.messages.unshift(message);
  if (state.messages.length > 5) state.messages.pop();
}

export function actionCost(state: PoliceState, type: ActionType): number {
  return Math.round((BASE_COSTS[type] || 0) * (state.def.modifiers.costMul ?? 1));
}

/** Cash plus the asset value of the officers and cells bought above the start. */
export function netWorth(state: PoliceState): number {
  const hireCost = actionCost(state, "hire");
  const buildCost = actionCost(state, "build");
  return state.money + (state.officers - 2) * hireCost + (state.cells - 2) * buildCost;
}

export function endLevel(state: PoliceState, win: boolean, reason: EndReason): void {
  if (state.phase === "over") return;
  state.phase = "over";
  state.result = {
    win,
    reason,
    level: state.level,
    day: state.day,
    tick: state.tick,
    money: state.money,
    value: netWorth(state),
  };
}

/**
 * Advances the station by one second. `rand` is the seeded stream from
 * mulberry32(levelSeed(level.id)) so runs stay deterministic.
 */
export function tickSim(state: PoliceState, rand: () => number): PoliceResult | null {
  if (state.phase !== "play") return state.result;
  state.tick += 1;
  const mods = state.def.modifiers;
  const ai = state.def.ai;

  // Daily processing: every ten ticks prisoners are processed for income.
  if (state.tick % DAY_TICKS === 0) {
    state.day = Math.floor(state.tick / DAY_TICKS) + 1;
    const processed = Math.min(state.prisoners, Math.max(1, Math.floor(state.officers / 2)));
    if (processed > 0) {
      state.prisoners -= processed;
      const income = Math.round(processed * BASE_PROCESS_INCOME * (mods.incomeMul ?? 1));
      state.money += income;
      state.reputation = Math.min(100, state.reputation + 1);
      addMessage(state, `Memproses ${processed} tahanan. +$${income}`);
    }
  }

  // Crime rises naturally; syndicate skill makes it faster.
  if (state.tick % 5 === 0) {
    let inc = 1;
    if (rand() < (ai.skill || 0) * 0.75) inc += 1;
    state.crimeRate = Math.min(100, state.crimeRate + inc);
  }

  // Random events every twenty ticks: crime waves or automatic arrests.
  if (state.tick % 20 === 0) {
    const waveChance = Math.max(0.1, Math.min(0.8, 0.5 - 0.25 * (ai.aggression || 0) + 0.1 * (mods.eventBias || 0)));
    if (state.crimeRate > 70 && rand() < waveChance) {
      const fine = 100 + Math.round(200 * (ai.aggression || 0));
      const repLoss = 3 + Math.round(6 * (ai.aggression || 0));
      state.money = Math.max(0, state.money - fine);
      state.reputation = Math.max(0, state.reputation - repLoss);
      addMessage(state, `Gelombang kejahatan! -$${fine}, Reputasi -${repLoss}`);
    } else if (state.officers > 0 && state.prisoners < state.cells && rand() > 0.7 + 0.1 * (ai.skill || 0)) {
      const caught = Math.min(state.cells - state.prisoners, Math.floor(rand() * 3) + 1);
      if (caught > 0) {
        state.prisoners += caught;
        addMessage(state, `Patroli otomatis menangkap ${caught} penjahat!`);
      }
    }
  }

  if (state.reputation <= 0) {
    endLevel(state, false, "reputation");
    return state.result;
  }
  if (netWorth(state) >= state.def.targetMoney) {
    endLevel(state, true, "target");
    return state.result;
  }
  if (state.tick >= state.def.timeLimitSec) {
    endLevel(state, false, "time");
    return state.result;
  }
  return null;
}

/* ---------------------------------- actions --------------------------------- */

/** Applies one paid station action. Returns false when it cannot be afforded. */
export function applyAction(state: PoliceState, action: ActionType, rand: () => number): boolean {
  if (state.phase !== "play") return false;
  const cost = actionCost(state, action);
  if (state.money < cost) return false;
  state.money -= cost;

  if (action === "hire") {
    state.officers += 1;
    state.reputation = Math.min(100, state.reputation + 2);
    addMessage(state, "Petugas baru direkrut!");
  } else if (action === "build") {
    state.cells += 1;
    addMessage(state, "Sel baru dibangun!");
  } else if (action === "patrol") {
    state.crimeRate = Math.max(0, state.crimeRate - 5);
    const caught = Math.min(state.cells - state.prisoners, Math.floor(rand() * 3) + 1);
    state.prisoners += caught;
    state.reputation = Math.min(100, state.reputation + 1);
    addMessage(state, `Patroli menangkap ${caught} penjahat!`);
  } else {
    state.reputation = Math.min(100, state.reputation + 10);
    addMessage(state, "Peralatan ditingkatkan! Reputasi naik.");
  }
  return true;
}

/* ---------------------------------- cheats ---------------------------------- */

export type PoliceCheatId = "money" | "time" | "win";

export function applyCheat(state: PoliceState, cheat: PoliceCheatId): void {
  if (state.phase !== "play") return;
  state.cheated = true;
  if (cheat === "money") {
    state.money += 1000;
    addMessage(state, "Cheat: +$1000");
  } else if (cheat === "time") {
    state.def.timeLimitSec += 30;
    addMessage(state, "Cheat: +30 detik");
  } else {
    endLevel(state, true, "cheat");
  }
}

/* ------------------------------ level helpers ------------------------------- */

export function levelLabel(n: number): string {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  return num <= MAX_PREDEFINED ? `Level ${num}/${MAX_PREDEFINED}` : `Endless ${num - MAX_PREDEFINED} (Lv ${num})`;
}

/** Structural problems of one scenario, used by the campaign validator. */
export function validatePoliceLevel(level: PoliceLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push(`Level id ${level.id} must be a positive integer.`);
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startCapital) || level.startCapital < 0) {
    problems.push(`Start capital ${level.startCapital} must be a non-negative number.`);
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= level.startCapital) {
    problems.push(`Target value ${level.targetMoney} must exceed the start capital.`);
  }
  if (!Number.isInteger(level.timeLimitSec) || level.timeLimitSec < 10 || level.timeLimitSec > 3600) {
    problems.push(`Time limit ${level.timeLimitSec} must be an integer 10-3600 seconds.`);
  }
  if (!Number.isFinite(level.ai.skill) || level.ai.skill < 0 || level.ai.skill > 1) {
    problems.push(`AI skill ${level.ai.skill} must be 0-1.`);
  }
  if (!Number.isFinite(level.ai.aggression) || level.ai.aggression < 0 || level.ai.aggression > 1) {
    problems.push(`AI aggression ${level.ai.aggression} must be 0-1.`);
  }
  if (level.objective !== "networth") problems.push(`Unknown objective "${String(level.objective)}".`);
  const mods = level.modifiers;
  if (!Number.isFinite(mods.incomeMul) || mods.incomeMul <= 0) {
    problems.push(`Income multiplier ${mods.incomeMul} must be positive.`);
  }
  if (!Number.isFinite(mods.costMul) || mods.costMul <= 0) {
    problems.push(`Cost multiplier ${mods.costMul} must be positive.`);
  }
  if (!Number.isFinite(mods.crimeBias) || mods.crimeBias < -100 || mods.crimeBias > 100) {
    problems.push(`Crime bias ${mods.crimeBias} must be -100..100.`);
  }
  if (!Number.isFinite(mods.eventBias) || mods.eventBias < -5 || mods.eventBias > 5) {
    problems.push(`Event bias ${mods.eventBias} must be -5..5.`);
  }
  if (typeof level.note !== "string" || !level.note.trim()) problems.push("Level note is empty.");
  return problems;
}

/* ----------------------------- reference bot ------------------------------- */

/**
 * Deterministic reference player used to prove a scenario's target is
 * reachable in the time limit (the legacy table was balanced against a bot
 * like this). It invests in processing capacity, patrols while cells have
 * room, and upgrades when reputation or cash allow.
 */
function botAction(state: PoliceState, rand: () => number): void {
  const patrolCost = actionCost(state, "patrol");
  const hireCost = actionCost(state, "hire");
  const buildCost = actionCost(state, "build");
  const upgradeCost = actionCost(state, "upgrade");
  const money = state.money;
  const processCap = Math.max(1, Math.floor(state.officers / 2));
  const backlog = state.prisoners >= processCap * 2;

  if (state.reputation < 35 && money >= upgradeCost + patrolCost) {
    applyAction(state, "upgrade", rand);
    return;
  }
  if (state.prisoners >= state.cells && money >= buildCost + patrolCost * 2) {
    applyAction(state, "build", rand);
    return;
  }
  if (!backlog && state.officers < 12 && money >= hireCost + patrolCost * 4) {
    applyAction(state, "hire", rand);
    return;
  }
  if (state.prisoners < state.cells && money >= patrolCost) {
    applyAction(state, "patrol", rand);
    return;
  }
  if (money >= upgradeCost + patrolCost * 6) applyAction(state, "upgrade", rand);
}

/** True when the reference bot reaches the target before time or reputation run out. */
export function isLevelSolvable(level: PoliceLevel): boolean {
  const state = createState(level);
  const rand = mulberry32(levelSeed(level.id));
  let guard = 0;
  const maxTicks = level.timeLimitSec + 60;
  while (state.phase === "play" && guard < maxTicks) {
    guard += 1;
    botAction(state, rand);
    tickSim(state, rand);
  }
  return state.result?.win === true;
}
