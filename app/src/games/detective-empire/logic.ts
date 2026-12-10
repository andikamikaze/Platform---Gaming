/*
 * Detective Empire - pure agency rules, economy and level logic.
 *
 * Ported from Gaming/detective-empire.js (the legacy DOM/canvas version):
 * hiring, case assignment, the day cycle, upkeep, campaign modifiers and the
 * deterministic reference bot used to balance level targets all live here.
 * No Phaser, no DOM: the scene renders an AgencyState and the campaign
 * validator re-runs the bot headlessly.
 */

export const CAMPAIGN_TOTAL = 100;
export const MAX_LEVEL = 9999;

export const BASE_HIRE_COST = 300;
export const BASE_UPKEEP = 100;
export const UPKEEP_PER_DETECTIVE = 50;
/** Display cap; the agency may keep more detectives than the board shows. */
export const MAX_DETECTIVES = 5;
export const CASE_TTL_DAYS = 4;

export const DETECTIVE_NAMES: readonly string[] = [
  "Sherlock",
  "Watson",
  "Poirot",
  "Marple",
  "Holmes",
  "Chandler",
  "Spade",
  "Marlowe",
  "Nancy",
  "Hardy",
];

export const CASE_TITLES: readonly string[] = [
  "Kucing Hilang",
  "Lukisan Dicuri",
  "Espionase Korporat",
  "Misteri Pembunuhan",
  "Pasangan Selingkuh",
  "Rumah Berhantu",
  "Dokumen Rahasia",
  "Penipuan Asuransi",
];

export interface LevelModifiers {
  incomeMul: number;
  costMul: number;
  difficultyBias: number;
  caseFlow: number;
}

export const DEFAULT_MODIFIERS: LevelModifiers = {
  incomeMul: 1,
  costMul: 1,
  difficultyBias: 0,
  caseFlow: 1,
};

/** One campaign scenario. Plain, serialisable data (legacy LEVELS entry). */
export interface DetectiveLevelData {
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  dayLimit: number;
  modifiers: LevelModifiers;
  note: string;
  endless?: boolean;
}

export type DetectiveStatus = "idle" | "working";
export type CaseStatus = "available" | "assigned" | "completed";

export interface Detective {
  id: string;
  name: string;
  logic: number;
  stealth: number;
  charisma: number;
  status: DetectiveStatus;
}

export interface CaseFile {
  id: string;
  title: string;
  difficulty: number;
  reward: number;
  reqLogic: number;
  reqStealth: number;
  reqCharisma: number;
  status: CaseStatus;
  assignedDetectiveId: string | null;
  createdDay: number;
}

export type AgencyOutcome = "playing" | "win" | "lose";

export interface AgencyState {
  level: number;
  levelName: string;
  money: number;
  day: number;
  dayLimit: number;
  targetMoney: number;
  reputation: number;
  modifiers: LevelModifiers;
  detectives: Detective[];
  cases: CaseFile[];
  selectedDetectiveId: string | null;
  selectedCaseId: string | null;
  messages: string[];
  hireCount: number;
  gameOver: boolean;
  result: "win" | "lose" | null;
}

/* --------------------------------- utils --------------------------------- */

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export function fmtMoney(value: number): string {
  const rounded = Math.round(Number(value) || 0);
  return `$${String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

/** Stable 32-bit seed from several numbers (legacy hashSeed). */
export function hashSeed(...parts: number[]): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < parts.length; i += 1) {
    h ^= ((parts[i] ?? 0) | 0) + 0x9e3779b9 + (h << 6) + (h >>> 2);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

/** Seeded mulberry32 (the legacy campaign RNG). Never Math.random. */
export function mulberry32(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(values: readonly T[], rng: () => number, fallback: T): T {
  const index = Math.min(values.length - 1, Math.floor(rng() * values.length));
  return values[index] ?? fallback;
}

/* ---------------------------- deterministic data --------------------------- */

/**
 * Campaign case: level + day + index always produce the same case.
 * Ported from campaignCase() in Gaming/detective-empire.js.
 */
export function campaignCase(
  levelId: number,
  day: number,
  index: number,
  modifiers: LevelModifiers = DEFAULT_MODIFIERS,
): CaseFile {
  const rng = mulberry32(hashSeed(levelId, day, index, 7331));
  const diff = clamp(Math.floor(day / 3) + 1 + (modifiers.difficultyBias || 0), 1, 8);
  const baseReward = diff * 500 + Math.floor(rng() * 200);
  const reward = Math.max(120, Math.round(baseReward * (modifiers.incomeMul || 1)));
  const cap = Math.min(5, Math.max(1, diff + 1));
  const requirement = (): number => 1 + Math.floor(rng() * cap);
  return {
    id: `c-${levelId}-${day}-${index}`,
    title: pick(CASE_TITLES, rng, "Kasus Misterius"),
    difficulty: diff,
    reward,
    reqLogic: requirement(),
    reqStealth: requirement(),
    reqCharisma: requirement(),
    status: "available",
    assignedDetectiveId: null,
    createdDay: day,
  };
}

/** Campaign detective: level + hire order always produce the same detective. */
export function campaignDetective(levelId: number, hireIndex: number): Detective {
  const rng = mulberry32(hashSeed(levelId, hireIndex, 4271));
  const name = pick(DETECTIVE_NAMES, rng, "Detective");
  const number = Math.floor(rng() * 99);
  return {
    id: `d-${levelId}-${hireIndex}`,
    name: `${name} ${number}`,
    logic: 1 + Math.floor(rng() * 5),
    stealth: 1 + Math.floor(rng() * 5),
    charisma: 1 + Math.floor(rng() * 5),
    status: "idle",
  };
}

/** How many new cases appear on one day of a level. */
export function campaignCaseCount(
  levelId: number,
  day: number,
  modifiers: LevelModifiers = DEFAULT_MODIFIERS,
): number {
  const rng = mulberry32(hashSeed(levelId, day, 991));
  return Math.max(1, (modifiers.caseFlow || 1) + (rng() < 0.55 ? 1 : 0));
}

/* ------------------------------- agency state ------------------------------ */

export function createAgencyState(level: DetectiveLevelData): AgencyState {
  const count = Math.max(2, campaignCaseCount(level.id, 1, level.modifiers));
  const cases: CaseFile[] = [];
  for (let i = 0; i < count; i += 1) cases.push(campaignCase(level.id, 1, i, level.modifiers));
  return {
    level: level.id,
    levelName: level.name,
    money: level.startMoney,
    day: 1,
    dayLimit: level.dayLimit,
    targetMoney: level.targetMoney,
    reputation: 10,
    modifiers: { ...level.modifiers },
    detectives: [],
    cases,
    selectedDetectiveId: null,
    selectedCaseId: null,
    messages: [
      `Level ${level.id}: ${level.name}`,
      `Target ${fmtMoney(level.targetMoney)} dalam ${level.dayLimit} hari.`,
    ],
    hireCount: 0,
    gameOver: false,
    result: null,
  };
}

export function hireCost(state: AgencyState): number {
  return Math.round(BASE_HIRE_COST * state.modifiers.costMul);
}

export function upkeepCost(state: AgencyState): number {
  return Math.round((BASE_UPKEEP + state.detectives.length * UPKEEP_PER_DETECTIVE) * state.modifiers.costMul);
}

export function visibleDetectives(state: AgencyState): Detective[] {
  return state.detectives.slice(0, MAX_DETECTIVES);
}

/** Available cases, highest reward first in campaign mode, capped for the board. */
export function visibleCases(state: AgencyState): CaseFile[] {
  return state.cases
    .filter((entry) => entry.status === "available")
    .sort((a, b) => b.reward - a.reward)
    .slice(0, MAX_DETECTIVES);
}

export function pushMessage(state: AgencyState, message: string): void {
  state.messages.push(message);
  if (state.messages.length > 3) state.messages.shift();
}

export function hireDetective(state: AgencyState): boolean {
  if (state.gameOver) return false;
  const cost = hireCost(state);
  if (state.money < cost) {
    pushMessage(state, "Uang tidak cukup untuk merekrut!");
    return false;
  }
  state.money -= cost;
  state.detectives.push(campaignDetective(state.level, state.hireCount));
  state.hireCount += 1;
  pushMessage(state, `Detektif baru direkrut! (-${fmtMoney(cost)})`);
  return true;
}

export function selectDetective(state: AgencyState, id: string): void {
  if (state.gameOver) return;
  state.selectedDetectiveId = id === state.selectedDetectiveId ? null : id;
}

export function selectCase(state: AgencyState, id: string): void {
  if (state.gameOver) return;
  state.selectedCaseId = id === state.selectedCaseId ? null : id;
}

/** How many of the three requirements this detective meets. */
export function caseMet(detective: Detective, caseFile: CaseFile): number {
  let met = 0;
  if (detective.logic >= caseFile.reqLogic) met += 1;
  if (detective.stealth >= caseFile.reqStealth) met += 1;
  if (detective.charisma >= caseFile.reqCharisma) met += 1;
  return met;
}

export function assignSelected(state: AgencyState): boolean {
  if (state.gameOver) return false;
  if (!state.selectedDetectiveId || !state.selectedCaseId) {
    pushMessage(state, "Pilih detektif dan kasus terlebih dahulu!");
    return false;
  }
  const detective = state.detectives.find((entry) => entry.id === state.selectedDetectiveId);
  const caseFile = state.cases.find((entry) => entry.id === state.selectedCaseId);
  if (detective && caseFile && detective.status === "idle" && caseFile.status === "available") {
    detective.status = "working";
    caseFile.status = "assigned";
    caseFile.assignedDetectiveId = detective.id;
    pushMessage(state, `${detective.name} ditugaskan ke kasus: ${caseFile.title}`);
    state.selectedDetectiveId = null;
    state.selectedCaseId = null;
    return true;
  }
  pushMessage(state, "Detektif tidak siap atau kasus tidak tersedia!");
  return false;
}

function finishLevel(state: AgencyState, result: "win" | "lose", reason: string): void {
  state.gameOver = true;
  state.result = result;
  if (result === "win") {
    state.messages = [`Level ${state.level} selesai! Uang akhir ${fmtMoney(state.money)}.`];
  } else {
    state.messages = [reason || "Level gagal.", `Uang akhir ${fmtMoney(state.money)}.`];
  }
}

/**
 * Advances one day: assigned cases resolve (2 of 3 requirements = success),
 * stale cases expire, new cases arrive and upkeep is paid. Ends the level on
 * target, bankruptcy or when the day limit is exceeded.
 */
export function advanceDay(state: AgencyState): AgencyOutcome {
  if (state.gameOver) return state.result === "win" ? "win" : "lose";
  state.day += 1;
  const dailyLog: string[] = [];

  for (const caseFile of state.cases) {
    if (caseFile.status !== "assigned" || !caseFile.assignedDetectiveId) continue;
    const detective = state.detectives.find((entry) => entry.id === caseFile.assignedDetectiveId);
    if (!detective) continue;
    const met = caseMet(detective, caseFile);
    if (met >= 2) {
      state.money += caseFile.reward;
      state.reputation += 1;
      dailyLog.push(`${detective.name} menyelesaikan: ${caseFile.title}! (+${fmtMoney(caseFile.reward)})`);
    } else {
      state.reputation = Math.max(0, state.reputation - 1);
      dailyLog.push(`${detective.name} gagal menyelesaikan: ${caseFile.title}.`);
    }
    detective.status = "idle";
    caseFile.status = "completed";
  }

  state.cases = state.cases.filter((entry) => entry.status !== "completed");
  state.cases = state.cases.filter(
    (entry) => entry.status !== "available" || state.day - entry.createdDay <= CASE_TTL_DAYS,
  );

  const count = campaignCaseCount(state.level, state.day, state.modifiers);
  for (let i = 0; i < count; i += 1) {
    state.cases.push(campaignCase(state.level, state.day, i, state.modifiers));
  }

  const upkeep = upkeepCost(state);
  state.money -= upkeep;
  dailyLog.push(`Biaya operasional harian: -${fmtMoney(upkeep)}`);

  state.messages = dailyLog.slice(-3);
  state.selectedDetectiveId = null;
  state.selectedCaseId = null;

  if (state.money >= state.targetMoney) {
    finishLevel(state, "win", "");
    return "win";
  }
  if (state.money < 0) {
    finishLevel(state, "lose", "Agensi bangkrut: uang habis.");
    return "lose";
  }
  if (state.day > state.dayLimit) {
    finishLevel(state, "lose", "Batas hari habis sebelum target tercapai.");
    return "lose";
  }
  return "playing";
}

/* ------------------------------ reference bot ----------------------------- */

export interface ReferenceResult {
  peak: number;
  won: boolean;
  dayWon: number | null;
  bankrupt: boolean;
}

/**
 * Reference bot used by the legacy game to balance campaign and endless
 * targets: hire while affordable, assign the most valuable case to every idle
 * detective (preferring cases with at least 2 requirements met), then resolve
 * the day exactly like the real game. Deterministic and headless.
 */
export function referenceAgencyResult(level: DetectiveLevelData): ReferenceResult {
  let money = level.startMoney;
  let day = 1;
  let hireCount = 0;
  const detectives: Detective[] = [];
  let cases: CaseFile[] = [];
  const initial = Math.max(2, campaignCaseCount(level.id, 1, level.modifiers));
  for (let i = 0; i < initial; i += 1) cases.push(campaignCase(level.id, 1, i, level.modifiers));
  let peak = money;
  let won = false;
  let dayWon: number | null = null;
  const maxDetectives = Math.min(MAX_DETECTIVES, (level.modifiers.caseFlow || 1) + 2);

  while (day <= level.dayLimit) {
    const hire = Math.round(BASE_HIRE_COST * level.modifiers.costMul);
    while (detectives.length < maxDetectives) {
      const upkeepAfter = Math.round(
        (BASE_UPKEEP + (detectives.length + 1) * UPKEEP_PER_DETECTIVE) * level.modifiers.costMul,
      );
      if (money < hire + upkeepAfter) break;
      money -= hire;
      detectives.push(campaignDetective(level.id, hireCount));
      hireCount += 1;
    }

    const used = new Set<string>();
    const pool = cases
      .filter((entry) => entry.status === "available")
      .sort((a, b) => b.reward - a.reward)
      .slice(0, MAX_DETECTIVES);
    for (const detective of detectives) {
      if (detective.status !== "idle") continue;
      let best: CaseFile | null = null;
      let bestValue = Number.NEGATIVE_INFINITY;
      for (const caseFile of pool) {
        if (caseFile.status !== "available" || used.has(caseFile.id)) continue;
        const met = caseMet(detective, caseFile);
        const value = (met >= 2 ? 1e9 : 0) + met * 1e6 + caseFile.reward;
        if (value > bestValue) {
          bestValue = value;
          best = caseFile;
        }
      }
      if (best && bestValue >= 1e9) {
        best.status = "assigned";
        best.assignedDetectiveId = detective.id;
        detective.status = "working";
        used.add(best.id);
      }
    }

    day += 1;
    for (const caseFile of cases) {
      if (caseFile.status !== "assigned") continue;
      const detective = detectives.find((entry) => entry.id === caseFile.assignedDetectiveId);
      if (!detective) continue;
      if (caseMet(detective, caseFile) >= 2) money += caseFile.reward;
      detective.status = "idle";
      caseFile.status = "completed";
    }
    cases = cases.filter((entry) => entry.status !== "completed");
    cases = cases.filter(
      (entry) => entry.status !== "available" || day - entry.createdDay <= CASE_TTL_DAYS,
    );
    const count = campaignCaseCount(level.id, day, level.modifiers);
    for (let i = 0; i < count; i += 1) cases.push(campaignCase(level.id, day, i, level.modifiers));
    money -= Math.round((BASE_UPKEEP + detectives.length * UPKEEP_PER_DETECTIVE) * level.modifiers.costMul);
    if (money > peak) peak = money;
    if (!won && money >= level.targetMoney) {
      won = true;
      dayWon = day;
    }
    if (money < 0) break;
  }

  return { peak, won, dayWon, bankrupt: money < 0 };
}

/* -------------------------------- validation ------------------------------- */

/** Structural problems with a level payload; empty when it is fine. */
export function validateEmpireLevel(level: DetectiveLevelData): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push("Start money must be a non-negative number.");
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= level.startMoney) {
    problems.push("Target money must be greater than the start money.");
  }
  if (!Number.isInteger(level.dayLimit) || level.dayLimit < 1) {
    problems.push("Day limit must be a positive integer.");
  }
  const mods = level.modifiers;
  if (!mods) {
    problems.push("Level modifiers are missing.");
    return problems;
  }
  for (const key of ["incomeMul", "costMul"] as const) {
    const value = mods[key];
    if (!Number.isFinite(value) || value <= 0) problems.push(`Modifier ${key} must be a positive number.`);
  }
  if (!Number.isFinite(mods.difficultyBias)) problems.push("Modifier difficultyBias must be a number.");
  if (!Number.isFinite(mods.caseFlow) || mods.caseFlow < 1) {
    problems.push("Modifier caseFlow must be at least 1.");
  }
  return problems;
}

/**
 * Conservative feasibility check for the campaign validator: the reference
 * bot must reach the target before the day limit, so a competent player can
 * finish the level.
 */
export function isEmpireLevelSolvable(level: DetectiveLevelData): boolean {
  if (validateEmpireLevel(level).length > 0) return false;
  const result = referenceAgencyResult(level);
  return result.won && result.peak >= level.targetMoney;
}
