/*
 * Pure Prison Empire rules, ported from Gaming/prison-empire-tycoon.js:
 * the prison economy (build cells, hire guards, improve food), the day-by-day
 * simulation (income, guard fines, inspections, unrest, donations), campaign
 * result checks and the deterministic reference bot used to validate targets.
 *
 * No Phaser, no DOM: the Phaser scene, the campaign session, the level
 * validator and the unit tests all share this module.
 *
 * The legacy daily incident roll is seeded from level + day, so it was already
 * deterministic; the port keeps the exact same mulberry32 stream.
 */

export const MAX_PREDEFINED = 100;
export const MAX_LEVEL = MAX_PREDEFINED + 9999;
export const GRID_COLS = 12;
export const GRID_ROWS = 6;
export const MAX_CELLS = GRID_COLS * GRID_ROWS;
export const CELL_INCOME = 50;
export const BASE_COSTS = { cell: 500, guard: 200, food: 300 } as const;

export type PrisonAction = "build-cell" | "hire-guard" | "upgrade-food";
export type PrisonCheatId = "money" | "cells" | "guards" | "win";
export type EndReason = "target" | "time" | "cheat";

export interface PrisonModifiers {
  incomeMul: number;
  costMul: number;
  eventBias: number;
}

export interface PrisonAi {
  skill: number;
  aggression: number;
}

/** One campaign scenario. Plain serialisable data (see levels.ts). */
export interface PrisonLevel {
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  /** Number of days the player may process before the level is lost. */
  dayLimit: number;
  modifiers: PrisonModifiers;
  ai: PrisonAi;
  note: string;
  endless?: boolean;
}

export interface PrisonEvent {
  type: "inspection" | "unrest" | "donation";
  good: boolean;
  amount: number;
  text: string;
}

export interface DailyReport {
  day: number;
  income: number;
  fine: number;
  event: PrisonEvent | null;
}

export interface PrisonResult {
  win: boolean;
  reason: EndReason;
  level: number;
  day: number;
  money: number;
}

export interface PrisonState {
  level: number;
  name: string;
  endless: boolean;
  money: number;
  cells: number;
  guards: number;
  happiness: number;
  security: number;
  day: number;
  dayLimit: number;
  targetMoney: number;
  modifiers: PrisonModifiers;
  ai: PrisonAi;
  eventScale: number;
  peakMoney: number;
  cheated: boolean;
  result: PrisonResult | null;
  message: string;
  lastReport: DailyReport | null;
}

export interface Costs {
  cell: number;
  guard: number;
  food: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** mulberry32: the deterministic stream shared by the endless generator and events. */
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

/** Building costs after the level cost multiplier, like the legacy levelCosts(). */
export function levelCosts(source: { modifiers: PrisonModifiers }): Costs {
  const costMul = source.modifiers.costMul || 1;
  return {
    cell: Math.round(BASE_COSTS.cell * costMul),
    guard: Math.round(BASE_COSTS.guard * costMul),
    food: Math.round(BASE_COSTS.food * costMul),
  };
}

function mergeModifiers(partial: Partial<PrisonModifiers>): PrisonModifiers {
  return { incomeMul: 1, costMul: 1, eventBias: 0, ...partial };
}

function mergeAi(partial: Partial<PrisonAi>): PrisonAi {
  return { skill: 0.2, aggression: 0.2, ...partial };
}

/** Fresh prison state for one level, ported from the legacy makeLevelState(). */
export function createPrisonState(def: PrisonLevel): PrisonState {
  const startMoney = Math.max(0, Math.round(def.startMoney || 0));
  const dayLimit = Math.max(1, Math.floor(def.dayLimit || 12));
  return {
    level: def.id,
    name: def.name || `Level ${def.id}`,
    endless: Boolean(def.endless),
    money: startMoney,
    cells: 3,
    guards: 1,
    happiness: 80,
    security: 20,
    day: 1,
    dayLimit,
    targetMoney: Math.max(0, Math.round(def.targetMoney || 0)),
    modifiers: mergeModifiers(def.modifiers),
    ai: mergeAi(def.ai),
    eventScale: Math.max(40, Math.round(30 + startMoney * 0.15 + dayLimit * 2)),
    peakMoney: startMoney,
    cheated: false,
    result: null,
    message: def.note || "Selamat datang di Prison Empire!",
    lastReport: null,
  };
}

export function dailyIncome(state: PrisonState): number {
  const base = Math.floor(state.cells * CELL_INCOME * (Math.max(0, state.happiness) / 100));
  return Math.max(0, Math.floor(base * state.modifiers.incomeMul));
}

/**
 * Daily incident, ported verbatim from the legacy rollDailyEvent(): the RNG is
 * seeded from level + day so replaying a level gives the same events.
 */
export function rollDailyEvent(state: PrisonState): PrisonEvent | null {
  const rng = mulberry32(((state.level * 2654435761) ^ (state.day * 40503)) >>> 0);
  const skill = clamp(state.ai.skill, 0, 1);
  const aggression = clamp(state.ai.aggression, 0, 1);
  const bias = clamp(state.modifiers.eventBias || 0, 0, 1);
  let chance = 0.1 + bias * 0.35 + aggression * 0.15;
  if (state.security < 35) chance += 0.1;
  if (state.happiness < 40) chance += 0.08;
  chance = Math.min(0.8, chance);
  if (rng() >= chance) return null;

  const scale = state.eventScale || 100;
  const roll = rng();
  if (roll < 0.5) {
    /* Inspeksi: keamanan bagus = hibah, buruk = denda. */
    if (state.security >= 55) {
      const grant = Math.round(scale * (0.5 + skill * 0.8) * (1 + bias * 0.2));
      state.money += grant;
      state.happiness = Math.min(100, state.happiness + 2);
      return { type: "inspection", good: true, amount: grant, text: `Inspeksi bersih: hibah $${grant}!` };
    }
    const fine = Math.round(scale * (0.4 + skill * 0.9) * (1 + aggression * 0.4));
    state.money = Math.max(0, state.money - fine);
    state.happiness = Math.max(0, state.happiness - 3);
    return { type: "inspection", good: false, amount: -fine, text: `Inspeksi: denda $${fine}.` };
  }
  if (roll < 0.78) {
    /* Kerusuhan: kepuasan rendah memperparah. */
    const dmg = Math.round(scale * (0.3 + skill * 0.5));
    const lossHap = 4 + Math.round(aggression * 8);
    state.money = Math.max(0, state.money - dmg);
    state.happiness = Math.max(0, state.happiness - lossHap);
    return { type: "unrest", good: false, amount: -dmg, text: `Kerusuhan: -$${dmg}, kepuasan -${lossHap}.` };
  }
  /* Donasi yayasan. */
  const gift = Math.round(scale * (0.4 + skill * 0.6));
  state.money += gift;
  return { type: "donation", good: true, amount: gift, text: `Donasi yayasan: +$${gift}.` };
}

/** One prison day, ported from the legacy processNextDay(). */
export function processNextDay(state: PrisonState): DailyReport {
  const income = dailyIncome(state);
  state.money += income;
  state.happiness = Math.max(0, state.happiness - 2);

  const requiredGuards = Math.ceil(state.cells / 3);
  let fine = 0;
  if (state.guards < requiredGuards) {
    state.happiness = Math.max(0, state.happiness - 5);
    fine = 100;
    state.money = Math.max(0, state.money - fine);
  }
  state.security = Math.min(100, state.guards * 20);

  const event = rollDailyEvent(state);
  const processedDay = state.day;
  state.day += 1;
  state.peakMoney = Math.max(state.peakMoney, state.money);

  let message = `Hari ${processedDay}: pendapatan $${income}.`;
  if (fine) message += ` Denda keamanan $${fine}.`;
  if (event) message += ` ${event.text}`;
  state.message = message;

  const report: DailyReport = { day: processedDay, income, fine, event };
  state.lastReport = report;
  return report;
}

/** Target first, then the day limit, exactly like the legacy checkLevelResult(). */
export function checkLevelResult(state: PrisonState): PrisonResult | null {
  if (state.result) return state.result;
  if (state.money >= state.targetMoney) {
    state.result = { win: true, reason: "target", level: state.level, day: state.day, money: state.money };
  } else if (state.day > state.dayLimit) {
    state.result = { win: false, reason: "time", level: state.level, day: state.day, money: state.money };
  }
  return state.result;
}

/** Processes one day and settles the level result. Returns the day report. */
export function advanceDay(state: PrisonState): DailyReport | null {
  if (state.result) return null;
  const report = processNextDay(state);
  checkLevelResult(state);
  return report;
}

/** Applies one paid prison action. Sets state.message like the legacy controls. */
export function applyAction(state: PrisonState, action: PrisonAction): ActionResult {
  if (state.result) return { ok: false, message: state.message };
  const costs = levelCosts(state);
  let ok = false;

  if (action === "build-cell") {
    if (state.cells >= MAX_CELLS) {
      state.message = "Tidak ada lahan tersisa!";
    } else if (state.money >= costs.cell) {
      state.money -= costs.cell;
      state.cells += 1;
      state.security = Math.min(100, state.security + 5);
      state.message = `Sel baru dibangun (-$${costs.cell}).`;
      ok = true;
    } else {
      state.message = "Uang tidak cukup!";
    }
  } else if (action === "hire-guard") {
    if (state.money >= costs.guard) {
      state.money -= costs.guard;
      state.guards += 1;
      state.security = Math.min(100, state.guards * 20);
      state.message = "Penjaga baru direkrut!";
      ok = true;
    } else {
      state.message = "Uang tidak cukup!";
    }
  } else if (state.money >= costs.food) {
    state.money -= costs.food;
    state.happiness = Math.min(100, state.happiness + 15);
    state.message = "Makanan ditingkatkan! Kepuasan naik.";
    ok = true;
  } else {
    state.message = "Uang tidak cukup!";
  }

  return { ok, message: state.message };
}

/** Legacy cheat card: +$1000, +3 cells, +2 guards or an instant win. */
export function applyCheat(state: PrisonState, cheat: PrisonCheatId): void {
  if (state.result) return;
  state.cheated = true;
  if (cheat === "money") state.money += 1000;
  else if (cheat === "cells") state.cells = Math.min(MAX_CELLS, state.cells + 3);
  else if (cheat === "guards") state.guards += 2;
  else state.result = { win: true, reason: "cheat", level: state.level, day: state.day, money: state.money };
  checkLevelResult(state);
}

/** Structural problems of one scenario, used by the campaign validator. */
export function validatePrisonLevel(level: PrisonLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) {
    problems.push(`Level id ${level.id} must be a positive integer.`);
  }
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push(`Starting money ${level.startMoney} must be a non-negative number.`);
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= level.startMoney) {
    problems.push(`Target money ${level.targetMoney} must exceed the starting money.`);
  }
  if (!Number.isInteger(level.dayLimit) || level.dayLimit < 1 || level.dayLimit > 365) {
    problems.push(`Day limit ${level.dayLimit} must be an integer 1-365.`);
  }
  const modifiers = level.modifiers;
  if (!Number.isFinite(modifiers.incomeMul) || modifiers.incomeMul <= 0 || modifiers.incomeMul > 5) {
    problems.push(`Income multiplier ${modifiers.incomeMul} must be in (0, 5].`);
  }
  if (!Number.isFinite(modifiers.costMul) || modifiers.costMul <= 0 || modifiers.costMul > 5) {
    problems.push(`Cost multiplier ${modifiers.costMul} must be in (0, 5].`);
  }
  if (!Number.isFinite(modifiers.eventBias) || modifiers.eventBias < -1 || modifiers.eventBias > 2) {
    problems.push(`Event bias ${modifiers.eventBias} must be in [-1, 2].`);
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

/* ----------------------------- reference bot ------------------------------- */

/** Peak cash of a player who does nothing but advance days. */
export function idleRunPeak(def: PrisonLevel): number {
  const state = createPrisonState({ ...def, targetMoney: Number.MAX_SAFE_INTEGER });
  let peak = state.money;
  while (state.day <= state.dayLimit) {
    processNextDay(state);
    peak = Math.max(peak, state.money);
  }
  return peak;
}

export interface ReferenceRun {
  peak: number;
  final: number;
}

/**
 * Deterministic reference player, ported from simulateReferenceBot(): it keeps
 * the required guards, buys food when happiness drops, and builds cells only
 * when the payback over the remaining days is clear. The legacy table was
 * balanced so every target is at most 75% of this bot's peak.
 */
export function simulateReferenceBot(def: PrisonLevel): ReferenceRun {
  const costs = levelCosts(def);
  const state = createPrisonState({ ...def, targetMoney: Number.MAX_SAFE_INTEGER });
  let peak = state.money;
  while (state.day <= state.dayLimit) {
    const daysLeft = state.dayLimit - state.day + 1;
    const incMul = state.modifiers.incomeMul;
    const hap = state.happiness / 100;

    const required = Math.ceil(state.cells / 3);
    if (state.guards < required && state.money >= costs.guard) {
      state.money -= costs.guard;
      state.guards += 1;
    }
    if (state.happiness <= 45 && state.money >= costs.food) {
      state.money -= costs.food;
      state.happiness = Math.min(100, state.happiness + 15);
    }

    const needsGuard = Math.ceil((state.cells + 1) / 3) > Math.ceil(state.cells / 3);
    const invest = costs.cell + (needsGuard ? costs.guard : 0);
    if (state.cells < MAX_CELLS && state.money >= invest && daysLeft >= 4) {
      const expected = CELL_INCOME * hap * incMul * daysLeft;
      if (expected >= invest * 1.15) {
        state.money -= costs.cell;
        state.cells += 1;
        if (needsGuard && state.money >= costs.guard) {
          state.money -= costs.guard;
          state.guards += 1;
        }
      }
    }

    processNextDay(state);
    peak = Math.max(peak, state.money);
  }
  /* Bot boleh memilih tidak melakukan apa-apa: idle adalah strategi sah. */
  peak = Math.max(peak, idleRunPeak(def));
  return { peak, final: state.money };
}

export function referenceBotResult(def: PrisonLevel): number {
  return simulateReferenceBot(def).peak;
}

/** Legacy target cap: 75% of the bot peak, rounded down to tens, minimum 100. */
export function roundTarget(reference: number): number {
  const cap = Math.floor((reference * 0.75) / 10) * 10;
  return Math.max(100, cap);
}

/** True when the reference bot can reach the target before the day limit. */
export function isLevelSolvable(level: PrisonLevel): boolean {
  return referenceBotResult(level) >= level.targetMoney;
}
