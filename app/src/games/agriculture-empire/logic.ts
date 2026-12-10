/*
 * Agriculture Empire - pure rules, economy and level logic.
 *
 * Ported from Gaming/agriculture-empire.js (the legacy DOM/canvas version):
 * the 6x6 field, the three crops, the level modifiers, the reference bot used
 * to balance targets and the deterministic endless generator all live here.
 * No Phaser, no DOM: the scene renders an EmpireState and the campaign
 * validator re-runs the bot headlessly.
 */

export const COLS = 6;
export const ROWS = 6;
export const PLOTS = COLS * ROWS;
export const MAX_PREDEFINED = 100;
export const MAX_LEVEL = MAX_PREDEFINED + 9999;

export type CropId = "wheat" | "corn" | "tomato";
export type ToolId = CropId | "harvest";
export type CheatId = "money" | "grow" | "time" | "win";

export interface CropDef {
  name: string;
  cost: number;
  sell: number;
  growthTime: number;
  color: string;
}

export const CROPS: Record<CropId, CropDef> = {
  wheat: { name: "Gandum", cost: 10, sell: 25, growthTime: 3000, color: "#fde047" },
  corn: { name: "Jagung", cost: 20, sell: 50, growthTime: 5000, color: "#fbbf24" },
  tomato: { name: "Tomat", cost: 50, sell: 120, growthTime: 8000, color: "#ef4444" },
};

export const CROP_IDS: readonly CropId[] = ["wheat", "corn", "tomato"];
export const TOOL_IDS: readonly ToolId[] = ["wheat", "corn", "tomato", "harvest"];
export const CHEAT_IDS: readonly CheatId[] = ["money", "grow", "time", "win"];

export interface LevelModifiers {
  incomeMul: number;
  costMul: number;
  growthMul: number;
}

export const DEFAULT_MODIFIERS: LevelModifiers = { incomeMul: 1, costMul: 1, growthMul: 1 };

/** One campaign scenario. Plain, serialisable data (legacy LEVELS entry). */
export interface AgricultureLevel {
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  timeLimitSec: number;
  modifiers: LevelModifiers;
  note: string;
  endless?: boolean;
}

export interface EmpireCell {
  type: CropId | null;
  /** Level-clock milliseconds when the crop was planted. */
  plantedAt: number;
}

export type EmpirePhase = "play" | "over";
export type EmpireEndReason = "target" | "time" | "cheat";

export interface EmpireResult {
  won: boolean;
  reason: EmpireEndReason;
  level: number;
}

export interface EmpireState {
  money: number;
  tool: ToolId;
  grid: EmpireCell[];
  elapsedMs: number;
  remainingMs: number;
  phase: EmpirePhase;
  cheated: boolean;
  result: EmpireResult | null;
}

export interface InteractResult {
  ok: boolean;
  msg: string;
  sold?: number;
  harvested?: CropId;
  planted?: CropId;
}

/* --------------------------------- utils --------------------------------- */

/** Seeded mulberry32 (the legacy RNG). Never Math.random. */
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

/* ------------------------------ level numbers ----------------------------- */

export function modifiersOf(level: AgricultureLevel): LevelModifiers {
  return level.modifiers ?? DEFAULT_MODIFIERS;
}

export function effectiveCost(level: AgricultureLevel, crop: CropId): number {
  return Math.round(CROPS[crop].cost * modifiersOf(level).costMul);
}

export function effectiveSell(level: AgricultureLevel, crop: CropId): number {
  return Math.round(CROPS[crop].sell * modifiersOf(level).incomeMul);
}

export function growthMsFor(level: AgricultureLevel, crop: CropId): number {
  return CROPS[crop].growthTime * modifiersOf(level).growthMul;
}

/* ------------------------------- field state ------------------------------ */

export function emptyGrid(): EmpireCell[] {
  return Array.from({ length: PLOTS }, () => ({ type: null, plantedAt: 0 }));
}

/** True when the crop on this plot has fully grown on the level clock. */
export function cellReady(
  cell: EmpireCell | undefined,
  level: AgricultureLevel,
  elapsedMs: number,
): boolean {
  if (!cell?.type) return false;
  return elapsedMs - cell.plantedAt >= growthMsFor(level, cell.type);
}

export function makeEmpireState(level: AgricultureLevel, tool: ToolId = "wheat"): EmpireState {
  return {
    money: level.startMoney,
    tool,
    grid: emptyGrid(),
    elapsedMs: 0,
    remainingMs: Math.max(0, Math.round(level.timeLimitSec * 1000)),
    phase: "play",
    cheated: false,
    result: null,
  };
}

function checkTarget(state: EmpireState, level: AgricultureLevel): void {
  if (state.phase !== "play" || state.money < level.targetMoney) return;
  state.phase = "over";
  state.result = { won: true, reason: "target", level: level.id };
}

/** One click on a plot: harvest with the basket, otherwise plant the tool crop. */
export function interact(state: EmpireState, level: AgricultureLevel, index: number): InteractResult {
  if (state.phase !== "play") return { ok: false, msg: "" };
  const cell = state.grid[index];
  if (!cell) return { ok: false, msg: "" };

  if (state.tool === "harvest") {
    if (!cell.type) return { ok: false, msg: "Nothing to harvest here" };
    if (!cellReady(cell, level, state.elapsedMs)) return { ok: false, msg: "Not ready yet" };
    const crop = cell.type;
    const sold = effectiveSell(level, crop);
    state.money += sold;
    state.grid[index] = { type: null, plantedAt: 0 };
    checkTarget(state, level);
    return { ok: true, msg: `+Rp ${sold}`, sold, harvested: crop };
  }

  if (cell.type) return { ok: false, msg: "This plot is already planted" };
  const cost = effectiveCost(level, state.tool);
  if (state.money < cost) return { ok: false, msg: "Not enough money for this seed" };
  state.money -= cost;
  state.grid[index] = { type: state.tool, plantedAt: state.elapsedMs };
  return { ok: true, msg: `Planted ${CROPS[state.tool].name}`, planted: state.tool };
}

/** Advances the level clock. The season ends when the remaining time hits 0. */
export function tick(state: EmpireState, level: AgricultureLevel, dtMs: number): void {
  if (state.phase !== "play" || !Number.isFinite(dtMs) || dtMs <= 0) return;
  state.elapsedMs += dtMs;
  state.remainingMs = Math.max(0, state.remainingMs - dtMs);
  if (state.remainingMs > 0) return;
  state.phase = "over";
  state.result = { won: false, reason: "time", level: level.id };
}

export function applyCheat(state: EmpireState, level: AgricultureLevel, id: CheatId): void {
  if (state.phase !== "play") return;
  state.cheated = true;
  if (id === "money") {
    state.money += 100;
    checkTarget(state, level);
  } else if (id === "grow") {
    for (const cell of state.grid) {
      if (cell.type) cell.plantedAt = state.elapsedMs - growthMsFor(level, cell.type);
    }
  } else if (id === "time") {
    state.remainingMs += 30000;
  } else if (id === "win") {
    state.money = Math.max(state.money, level.targetMoney);
    state.phase = "over";
    state.result = { won: true, reason: "cheat", level: level.id };
  }
}

/* ------------------------------- reference bot ---------------------------- */

interface PlantedCrop {
  type: CropId;
  readyAt: number;
}

/**
 * Reference bot: 3 actions per second on 36 plots. It harvests ready crops,
 * then plants the crop with the best profit per second that still ripens in
 * time. The legacy game used it to validate campaign targets and to derive
 * endless targets.
 */
export function referenceBotResult(
  level: AgricultureLevel,
  options: { actionPerSec?: number; plots?: number } = {},
): number {
  const mods = modifiersOf(level);
  const end = Math.max(1, level.timeLimitSec || 1);
  const dt = 1 / Math.max(0.1, options.actionPerSec ?? 3);
  const maxPlots = Math.max(1, Math.floor(options.plots ?? PLOTS));
  let money = Math.max(0, level.startMoney || 0);
  const planted: PlantedCrop[] = [];
  let t = 0;

  while (t < end) {
    t += dt;
    let readyIndex = -1;
    let readySell = -1;
    for (let i = 0; i < planted.length; i += 1) {
      const entry = planted[i];
      if (!entry || entry.readyAt > t) continue;
      const sell = Math.round(CROPS[entry.type].sell * mods.incomeMul);
      if (sell > readySell) {
        readySell = sell;
        readyIndex = i;
      }
    }
    if (readyIndex >= 0) {
      money += readySell;
      planted.splice(readyIndex, 1);
      continue;
    }
    if (planted.length >= maxPlots) continue;

    let best: { type: CropId; cost: number; grow: number } | null = null;
    let bestScore = -1;
    for (const type of CROP_IDS) {
      const crop = CROPS[type];
      const cost = Math.round(crop.cost * mods.costMul);
      if (money < cost) continue;
      const sell = Math.round(crop.sell * mods.incomeMul);
      const grow = crop.growthTime * mods.growthMul;
      const score = (sell - cost) / grow;
      if (score > bestScore) {
        bestScore = score;
        best = { type, cost, grow };
      }
    }
    if (best && t + best.grow / 1000 <= end) {
      money -= best.cost;
      planted.push({ type: best.type, readyAt: t + best.grow / 1000 });
    }
  }
  return money;
}

/* ------------------------------ endless levels ---------------------------- */

const ENDLESS_A = [
  "Ladang Liar",
  "Pasar Dunia",
  "Musim Gila",
  "Panen Kilat",
  "Tanah Acak",
  "Cuaca Ekstrem",
  "Target Nekat",
  "Kebun Abadi",
];
const ENDLESS_B = ["Gandum", "Jagung", "Tomat", "Campur", "Kering", "Hujan", "Pasar", "Fajar"];

/** Legacy generateEndlessLevel with its seeded RNG kept deterministic. */
export function generateEndlessLevel(n: number): AgricultureLevel {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)] ?? (arr[0] as T);
  const timeLimitSec = 55 + (k % 4) * 5;
  const startMoney = Math.max(30, 60 - Math.floor(k / 10));
  const modifiers: LevelModifiers = {
    incomeMul: Math.round((0.95 + rng() * 0.3) * 100) / 100,
    costMul: Math.round((1 + Math.min(0.2, k * 0.0015)) * 100) / 100,
    growthMul: Math.round((1 + Math.min(0.15, k * 0.001)) * 100) / 100,
  };
  const def: AgricultureLevel = {
    id: num,
    name: `${pick(ENDLESS_A)} ${pick(ENDLESS_B)} #${num}`,
    startMoney,
    targetMoney: 0,
    timeLimitSec,
    modifiers,
    note: "Skenario endless acak (seeded): capai target uang sebelum waktu habis.",
    endless: true,
  };
  const bot = referenceBotResult(def);
  const frac = 0.55 + Math.min(0.12, k * 0.001);
  def.targetMoney = Math.max(100, Math.floor((bot * frac) / 10) * 10);
  return def;
}

/* -------------------------------- validation ------------------------------ */

/** Structural problems with a level payload; empty when it is fine. */
export function validateEmpireLevel(level: AgricultureLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push("Start money must be a non-negative number.");
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney < 1) {
    problems.push("Target money must be at least 1.");
  }
  if (!Number.isFinite(level.timeLimitSec) || level.timeLimitSec < 5) {
    problems.push("Time limit must be at least 5 seconds.");
  }
  const mods = level.modifiers;
  if (!mods) {
    problems.push("Level modifiers are missing.");
    return problems;
  }
  for (const key of ["incomeMul", "costMul", "growthMul"] as const) {
    const value = mods[key];
    if (!Number.isFinite(value) || value <= 0) problems.push(`Modifier ${key} must be a positive number.`);
  }
  return problems;
}

/**
 * Conservative feasibility check for the campaign validator: the target must
 * sit under the reference bot's profit, so a competent player can finish.
 */
export function isEmpireLevelSolvable(level: AgricultureLevel): boolean {
  if (validateEmpireLevel(level).length > 0) return false;
  return level.targetMoney <= referenceBotResult(level);
}
