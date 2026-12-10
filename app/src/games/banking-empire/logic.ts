/*
 * Pure Banking Empire rules, ported from Gaming/banking-empire.js.
 * No Phaser, no DOM: the scene renders a BankState and the campaign
 * validator runs the reference bank bot headlessly.
 *
 * Economy: every day the bank earns a margin per customer, pays operating
 * costs per branch, grows its customer base from reputation and deposit
 * interest, and may hit a seeded scandal or bonus event. Branches raise both
 * capacity and daily growth; marketing raises reputation; the deposit rate
 * trades margin for growth. Level targets are capped by the reference bot.
 */

export const MAX_PREDEFINED = 100;

/* Legacy economy constants (Gaming/banking-empire.js). */
export const BRANCH_COST = 500_000;
export const MARKETING_COST = 100_000;
export const BRANCH_CAPACITY = 500;
export const OPERATING_COST_PER_BRANCH = 50_000;
export const DAILY_WIN_DAY = 365;

export const START_MONEY = 1_000_000;
export const START_BRANCHES = 1;
export const START_INTEREST = 5;
export const START_REPUTATION = 50;
export const START_CUSTOMERS = 100;

export const MIN_INTEREST = 1;
export const MAX_INTEREST = 15;
export const MAX_REPUTATION = 100;
export const BASE_MARGIN = 5_000;
export const MARGIN_PER_RATE = 200;
export const EVENT_BONUS = 200_000;
export const SCANDAL_REPUTATION = 15;
export const MARKETING_REPUTATION = 10;
export const CUSTOMER_GROWTH = 0.05;
export const BRANCH_GROWTH = 10;

/* ------------------------------- level data ------------------------------- */

export interface BankingAi {
  skill: number;
  aggression: number;
}

export interface BankingModifiers {
  revenueMul?: number;
  costMul?: number;
  growthMul?: number;
  eventChance?: number;
  eventSeverity?: number;
}

/** Plain, serialisable campaign level (legacy LEVELS entry). */
export interface BankingLevel {
  /** Legacy numeric level id; also seeds the deterministic daily events. */
  id: number;
  name: string;
  startCapital: number;
  targetMoney: number;
  dayLimit: number;
  ai: BankingAi;
  objective: string;
  modifiers: BankingModifiers;
  /** Deterministic event seed (never Math.random in campaign play). */
  seed: number;
  note?: string;
  endless?: boolean;
}

export interface LevelParams {
  revenueMul: number;
  costMul: number;
  growthMul: number;
  eventChance: number;
  eventSeverity: number;
}

/* -------------------------------- bank state ------------------------------- */

export type BankEvent = "normal" | "scandal" | "bonus" | "full";

export interface BankState {
  money: number;
  branches: number;
  interestRate: number;
  reputation: number;
  customers: number;
  day: number;
  lastEvent: BankEvent;
  message: string;
}

export type BankOutcome = "playing" | "won" | "lost";

export interface BankActionResult {
  state: BankState;
  ok: boolean;
  message: string;
}

/* --------------------------------- helpers -------------------------------- */

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Seeded PRNG shared by level events and the endless generator. */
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

/** One deterministic roll per campaign day. */
export function dayRoll(seed: number, day: number): number {
  return mulberry32((seed + Math.imul(day, 0x9e3779b9)) >>> 0)();
}

/** Rp 1.234.567 with Indonesian dot grouping, like the legacy toLocaleString("id-ID"). */
export function formatMoney(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `Rp ${sign}${digits}`;
}

/** Rival pressure folded into the level modifiers, exactly like the legacy. */
export function levelParams(def: BankingLevel): LevelParams {
  const modifiers = def.modifiers ?? {};
  const ai = def.ai ?? { skill: 1, aggression: 1 };
  return {
    revenueMul: (modifiers.revenueMul ?? 1) * (1 - (ai.aggression - 1) * 0.01),
    costMul: modifiers.costMul ?? 1,
    growthMul: (modifiers.growthMul ?? 1) * (1 - (ai.skill - 1) * 0.015),
    eventChance: Math.min(0.3, (modifiers.eventChance ?? 0.15) + (ai.aggression - 1) * 0.01),
    eventSeverity: (modifiers.eventSeverity ?? 1) * (1 + (ai.skill - 1) * 0.05),
  };
}

/* ------------------------------- day engine ------------------------------- */

export function createBankState(def: BankingLevel): BankState {
  return {
    money: def.startCapital,
    branches: START_BRANCHES,
    interestRate: START_INTEREST,
    reputation: START_REPUTATION,
    customers: START_CUSTOMERS,
    day: 1,
    lastEvent: "normal",
    message: `Level ${def.id}: ${def.name}. ${def.objective}`,
  };
}

export function marginPerCustomer(interestRate: number, params: LevelParams): number {
  return Math.max(0, BASE_MARGIN - interestRate * MARGIN_PER_RATE) * params.revenueMul;
}

/**
 * One operational day, ported 1:1 from the legacy simulateDay():
 * revenue minus operating cost, then customer growth capped by capacity,
 * then a seeded event roll (only when the network is not full).
 */
export function simulateDay(state: BankState, seed: number, params: LevelParams): BankState {
  const next: BankState = { ...state };
  next.day += 1;

  const cost = Math.round(next.branches * OPERATING_COST_PER_BRANCH * params.costMul);
  const revenue = Math.round(next.customers * marginPerCustomer(next.interestRate, params));
  next.money += revenue - cost;

  let growthFactor = next.reputation / 50;
  if (next.interestRate > 8) growthFactor *= 1.2;
  if (next.interestRate < 3) growthFactor *= 0.8;
  growthFactor *= params.growthMul;

  next.customers +=
    Math.floor(next.customers * CUSTOMER_GROWTH * growthFactor) + Math.floor(next.branches * BRANCH_GROWTH);
  const maxCustomers = next.branches * BRANCH_CAPACITY;
  if (next.customers > maxCustomers) {
    next.customers = maxCustomers;
    next.lastEvent = "full";
  } else {
    const roll = dayRoll(seed, next.day);
    if (roll < params.eventChance / 2) {
      next.reputation = Math.max(0, Math.round(next.reputation - SCANDAL_REPUTATION * params.eventSeverity));
      next.lastEvent = "scandal";
    } else if (roll < params.eventChance) {
      next.money += Math.round(EVENT_BONUS * params.eventSeverity);
      next.lastEvent = "bonus";
    } else {
      next.lastEvent = "normal";
    }
  }
  return next;
}

function eventMessage(state: BankState): string {
  switch (state.lastEvent) {
    case "full":
      return "Branches are full! Open a new branch to hold more customers.";
    case "scandal":
      return "A small banking scandal broke out! Reputation dropped.";
    case "bonus":
      return "National economic bonus! Extra income arrived.";
    default:
      return `Day ${state.day}: banking operations ran smoothly.`;
  }
}

/* ------------------------------- player moves ------------------------------ */

export function openBranch(state: BankState): BankActionResult {
  if (state.money < BRANCH_COST) {
    const message = "Not enough funds to open a new branch.";
    return { state: { ...state, message }, ok: false, message };
  }
  const next: BankState = {
    ...state,
    money: state.money - BRANCH_COST,
    branches: state.branches + 1,
    message: "New branch opened! Customer capacity increased.",
  };
  return { state: next, ok: true, message: next.message };
}

export function changeInterest(state: BankState, delta: number): BankActionResult {
  const rate = clamp(state.interestRate + Math.sign(delta), MIN_INTEREST, MAX_INTEREST);
  if (rate === state.interestRate) {
    const message =
      delta > 0
        ? `Interest rate is already capped at ${MAX_INTEREST}%.`
        : `Interest rate is already at the minimum ${MIN_INTEREST}%.`;
    return { state: { ...state, message }, ok: false, message };
  }
  const next: BankState = {
    ...state,
    interestRate: rate,
    message: delta > 0 ? "Deposit interest rate raised." : "Deposit interest rate lowered.",
  };
  return { state: next, ok: true, message: next.message };
}

export function runMarketing(state: BankState): BankActionResult {
  if (state.money < MARKETING_COST) {
    const message = "Not enough funds for a marketing campaign.";
    return { state: { ...state, message }, ok: false, message };
  }
  const previous = state.reputation;
  const next: BankState = {
    ...state,
    money: state.money - MARKETING_COST,
    reputation: Math.min(MAX_REPUTATION, state.reputation + MARKETING_REPUTATION),
    message:
      previous >= MAX_REPUTATION
        ? "Marketing ran, but reputation is already at 100%."
        : "Marketing campaign succeeded! Reputation increased.",
  };
  return { state: next, ok: true, message: next.message };
}

/** Advance one day and report the level outcome, in the legacy check order. */
export function advanceDay(state: BankState, def: BankingLevel): BankActionResult {
  const next = simulateDay(state, def.seed, levelParams(def));
  next.message = eventMessage(next);
  return { state: next, ok: true, message: next.message };
}

export function checkOutcome(state: BankState, def: BankingLevel): BankOutcome {
  if (state.money >= def.targetMoney) return "won";
  if (state.money <= 0) return "lost";
  if (state.day > def.dayLimit) return "lost";
  return "playing";
}

/* --------------------------- reference economy bot -------------------------- */

export interface ReferencePolicy {
  rate: number;
  branchAt: number;
  reserve: number;
}

/**
 * Legacy reference policy: keep the deposit rate at 5%, open a branch once the
 * network is 80% full, and market until reputation is 100.
 */
export const REFERENCE_POLICY: ReferencePolicy = Object.freeze({ rate: 5, branchAt: 0.8, reserve: 300_000 });

/**
 * Reference bot used to prove every level target is reachable (the campaign
 * caps targets at 75% of this result). Also the headless solvability oracle.
 */
export function referenceBotResult(def: BankingLevel, policy: ReferencePolicy = REFERENCE_POLICY): number {
  const params = levelParams(def);
  let state: BankState = {
    money: def.startCapital,
    branches: START_BRANCHES,
    interestRate: policy.rate,
    reputation: START_REPUTATION,
    customers: START_CUSTOMERS,
    day: 1,
    lastEvent: "normal",
    message: "",
  };

  for (let day = 0; day < def.dayLimit; day += 1) {
    const capacity = state.branches * BRANCH_CAPACITY;
    if (state.money >= BRANCH_COST + policy.reserve && state.customers >= capacity * policy.branchAt) {
      state = { ...state, money: state.money - BRANCH_COST, branches: state.branches + 1 };
    }
    if (state.money >= MARKETING_COST + policy.reserve && state.reputation < MAX_REPUTATION) {
      state = { ...state, money: state.money - MARKETING_COST, reputation: Math.min(MAX_REPUTATION, state.reputation + MARKETING_REPUTATION) };
    }
    state = { ...state, interestRate: policy.rate };
    state = simulateDay(state, def.seed, params);
    if (state.money <= 0) return state.money;
  }
  return state.money;
}

export function isBankingLevelSolvable(def: BankingLevel): boolean {
  return referenceBotResult(def) >= def.targetMoney;
}

/* ------------------------------ endless mode ------------------------------- */

const ENDLESS_A = [
  "Bank Abadi",
  "Tanpa Batas",
  "Pasar Dunia",
  "Krisis Abadi",
  "Modal Tak Terbatas",
  "Jaringan Global",
  "Raksasa Keuangan",
  "Legenda Baru",
] as const;

const ENDLESS_B = [
  "Nusantara",
  "Global",
  "Digital",
  "Syariah",
  "Investasi",
  "Ritel",
  "Korporat",
  "Masa Depan",
] as const;

function pick<T>(rng: () => number, items: readonly T[], fallback: T): T {
  return items[Math.floor(rng() * items.length)] ?? fallback;
}

/** Level 101+ endless generator, ported from the legacy generateEndlessLevel(). */
export function generateEndlessLevel(n: number): BankingLevel {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const dayLimit = 120 + Math.min(80, k * 3);
  const startCapital = Math.max(350_000, 700_000 - k * 4_000);
  const ai: BankingAi = {
    skill: Math.min(8, 5 + Math.floor(k / 15)),
    aggression: Math.min(8, 4 + Math.floor(k / 20)),
  };
  const modifiers: BankingModifiers = {
    revenueMul: Number((0.86 - Math.min(0.12, k * 0.002)).toFixed(2)),
    costMul: Number((1.22 + Math.min(0.3, k * 0.004)).toFixed(2)),
    growthMul: Number((0.9 - Math.min(0.1, k * 0.002)).toFixed(2)),
  };
  const def: BankingLevel = {
    id: num,
    name: `${pick(rng, ENDLESS_A, ENDLESS_A[0])} ${pick(rng, ENDLESS_B, ENDLESS_B[0])} #${num}`,
    startCapital,
    targetMoney: 0,
    dayLimit,
    ai,
    objective: "",
    modifiers,
    seed: (num * 2654435761) >>> 0,
    note: "Seeded endless scenario: rivals get stronger and the target comes from the reference bot.",
    endless: true,
  };
  const bot = referenceBotResult(def);
  def.targetMoney = Math.max(1_000_000, Math.floor((Math.max(0, bot) * 0.7) / 100_000) * 100_000);
  def.objective = `Reach ${formatMoney(def.targetMoney)} within ${dayLimit} days without going bankrupt.`;
  return def;
}

/* -------------------------------- validation ------------------------------- */

/** Structural problems with a level payload; empty when it is fine. */
export function validateBankingLevel(level: BankingLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startCapital) || level.startCapital <= 0) {
    problems.push("startCapital must be > 0.");
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= 0) {
    problems.push("targetMoney must be > 0.");
  }
  if (!Number.isInteger(level.dayLimit) || level.dayLimit < 1) {
    problems.push("dayLimit must be a positive integer.");
  }
  if (!level.objective || !level.objective.trim()) problems.push("Objective is empty.");
  if (!Number.isFinite(level.seed)) problems.push("seed must be a finite number.");
  const ai = level.ai;
  if (!ai || !Number.isFinite(ai.skill) || ai.skill < 1 || ai.skill > 10) {
    problems.push("ai.skill must be between 1 and 10.");
  }
  if (!ai || !Number.isFinite(ai.aggression) || ai.aggression < 1 || ai.aggression > 10) {
    problems.push("ai.aggression must be between 1 and 10.");
  }
  const modifiers = level.modifiers ?? {};
  for (const key of ["revenueMul", "costMul", "growthMul"] as const) {
    const value = modifiers[key];
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
      problems.push(`modifiers.${key} must be > 0.`);
    }
  }
  for (const key of ["eventChance", "eventSeverity"] as const) {
    const value = modifiers[key];
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
      problems.push(`modifiers.${key} must be >= 0.`);
    }
  }
  return problems;
}
