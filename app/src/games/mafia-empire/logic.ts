/*
 * Pure Mafia Empire rules: the criminal economy, the six actions, rival
 * pressure, the reference bot used to balance levels and the deterministic
 * endless generator.
 *
 * Ported from Gaming/mafia-empire.js. No Phaser, no DOM: the scene, the level
 * validator and the unit tests all share this module.
 */

export const CAMPAIGN_TOTAL = 100;
export const CAMPAIGN_MAX = CAMPAIGN_TOTAL + 9999;
export const TERRITORY_COLS = 5;
export const TERRITORY_SLOTS = 10;
export const MAX_TERRITORIES = 10;
export const EXPAND_INFLUENCE = 50;

export type MafiaObjective = "money" | "networth";
export type MafiaActionType = "extort" | "recruit" | "bribe" | "weapons" | "laundering" | "expand";
export type MafiaCheat = "money" | "time" | "win";
export type MafiaEndReason = "target" | "time" | "rival" | "cheat";

export interface MafiaAi {
  skill: number;
  aggression: number;
  rivalEtaSec: number;
}

export interface MafiaModifiers {
  extortMul: number;
  passiveMul: number;
  costMul: number;
  territoryMul: number;
}

export interface MafiaUpgrades {
  weapons: number;
  laundering: number;
}

/** One campaign scenario. Plain serialisable data. */
export interface MafiaLevel {
  id: number;
  name: string;
  startCapital: number;
  targetMoney: number;
  timeLimitSec: number;
  ai: MafiaAi;
  objective: MafiaObjective;
  modifiers: MafiaModifiers;
  note: string;
  endless?: boolean;
}

export interface MafiaState {
  money: number;
  thugs: number;
  influence: number;
  day: number;
  territories: number;
  upgrades: MafiaUpgrades;
  rank: string;
}

export interface MafiaHint {
  action: MafiaActionType;
  text: string;
}

export const DEFAULT_MODIFIERS: MafiaModifiers = {
  extortMul: 1,
  passiveMul: 1,
  costMul: 1,
  territoryMul: 0.1,
};

export const RANK_BASE = "Geng Jalanan";

/** Highest territory milestone first, like the legacy updateRank(). */
export const RANK_TIERS: ReadonlyArray<{ min: number; label: string }> = [
  { min: 5, label: "Kerajaan Kriminal" },
  { min: 3, label: "Keluarga Mafia" },
  { min: 1, label: "Sindikat Lokal" },
];

/** Legacy control order; also the keyboard 1-6 order and the touch-pad order. */
export const ACTION_ORDER: readonly MafiaActionType[] = [
  "extort",
  "recruit",
  "bribe",
  "weapons",
  "laundering",
  "expand",
];

export const ACTION_LABELS: Record<MafiaActionType, string> = {
  extort: "Pemerasan",
  recruit: "Rekrut Preman",
  bribe: "Suap",
  weapons: "Beli Senjata",
  laundering: "Cuci Uang",
  expand: "Ekspansi Wilayah",
};

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatMoney(value: number): string {
  return Math.floor(Number(value) || 0).toLocaleString("en-US");
}

export function formatTime(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/* ------------------------------- economy ---------------------------------- */

export function modifiersOf(level: MafiaLevel): MafiaModifiers {
  return level.modifiers ?? DEFAULT_MODIFIERS;
}

export function rankOf(territories: number): string {
  for (const tier of RANK_TIERS) {
    if (territories >= tier.min) return tier.label;
  }
  return RANK_BASE;
}

export function updateRank(state: MafiaState): void {
  state.rank = rankOf(state.territories);
}

export function makeInitialState(money = 100): MafiaState {
  return {
    money,
    thugs: 2,
    influence: 0,
    day: 1,
    territories: 0,
    upgrades: { weapons: 0, laundering: 0 },
    rank: RANK_BASE,
  };
}

export function territoryBonus(state: MafiaState, level: MafiaLevel): number {
  return 1 + state.territories * (Number(modifiersOf(level).territoryMul) || 0);
}

export function recruitCost(level: MafiaLevel): number {
  return Math.round(50 * modifiersOf(level).costMul);
}

export function bribeCost(level: MafiaLevel): number {
  return Math.round(100 * modifiersOf(level).costMul);
}

export function weaponCost(state: MafiaState, level: MafiaLevel): number {
  return Math.round(500 * (state.upgrades.weapons + 1) * modifiersOf(level).costMul);
}

export function launderingCost(state: MafiaState, level: MafiaLevel): number {
  return Math.round(1000 * (state.upgrades.laundering + 1) * modifiersOf(level).costMul);
}

export function expandCost(level: MafiaLevel): number {
  return Math.round(500 * modifiersOf(level).costMul);
}

export function extortIncome(state: MafiaState, level: MafiaLevel): number {
  const base = 10 + state.thugs * 5 * (1 + state.upgrades.weapons * 0.5);
  return Math.floor(base * modifiersOf(level).extortMul * territoryBonus(state, level));
}

export function passiveIncome(state: MafiaState, level: MafiaLevel): number {
  const base = state.thugs * 2 * (1 + state.upgrades.laundering * 0.2);
  return Math.floor(base * modifiersOf(level).passiveMul * territoryBonus(state, level));
}

/** Legacy net worth: cash plus the book value of every asset. */
export function netWorth(state: MafiaState): number {
  return Math.floor(
    state.money +
      state.thugs * 50 +
      state.influence * 10 +
      state.territories * 500 +
      state.upgrades.weapons * 250 +
      state.upgrades.laundering * 500,
  );
}

export function metricOf(state: MafiaState, objective: MafiaObjective): number {
  return objective === "networth" ? netWorth(state) : Math.floor(state.money);
}

export function canAfford(state: MafiaState, action: MafiaActionType, level: MafiaLevel): boolean {
  switch (action) {
    case "recruit":
      return state.money >= recruitCost(level);
    case "bribe":
      return state.money >= bribeCost(level);
    case "weapons":
      return state.money >= weaponCost(state, level);
    case "laundering":
      return state.money >= launderingCost(state, level);
    case "expand":
      return (
        state.money >= expandCost(level) &&
        state.influence >= EXPAND_INFLUENCE &&
        state.territories < MAX_TERRITORIES
      );
    default:
      return true;
  }
}

/**
 * Applies one action in place, mirroring the legacy applyAction(). Returns
 * false when the action was unaffordable (extortion always succeeds).
 */
export function applyAction(state: MafiaState, action: MafiaActionType, level: MafiaLevel): boolean {
  switch (action) {
    case "extort": {
      state.money += extortIncome(state, level);
      state.day += 0.1;
      break;
    }
    case "recruit": {
      const cost = recruitCost(level);
      if (state.money < cost) return false;
      state.money -= cost;
      state.thugs += 1;
      state.day += 0.1;
      break;
    }
    case "bribe": {
      const cost = bribeCost(level);
      if (state.money < cost) return false;
      state.money -= cost;
      state.influence += 10;
      state.day += 0.1;
      break;
    }
    case "weapons": {
      const cost = weaponCost(state, level);
      if (state.money < cost) return false;
      state.money -= cost;
      state.upgrades.weapons += 1;
      state.day += 0.5;
      break;
    }
    case "laundering": {
      const cost = launderingCost(state, level);
      if (state.money < cost) return false;
      state.money -= cost;
      state.upgrades.laundering += 1;
      state.day += 0.5;
      break;
    }
    case "expand": {
      const cost = expandCost(level);
      if (state.money < cost || state.influence < EXPAND_INFLUENCE || state.territories >= MAX_TERRITORIES) {
        return false;
      }
      state.money -= cost;
      state.influence -= EXPAND_INFLUENCE;
      state.territories += 1;
      state.day += 1;
      break;
    }
    default:
      return false;
  }
  updateRank(state);
  return true;
}

/* -------------------------------- rival ----------------------------------- */

export function rivalEtaOf(level: MafiaLevel): number {
  return Math.max(12, Number(level.ai.rivalEtaSec) || Number(level.timeLimitSec) || 45);
}

export function aiTierName(skill: number): string {
  const s = Number(skill) || 0;
  if (s >= 0.9) return "Legenda";
  if (s >= 0.75) return "Don";
  if (s >= 0.6) return "Underboss";
  if (s >= 0.45) return "Capo";
  if (s >= 0.3) return "Bandar";
  if (s >= 0.15) return "Preman";
  return "Rookie";
}

/** Rival bar gained per second at `elapsedSec` into the level. */
export function rivalRate(state: MafiaState, level: MafiaLevel, elapsedSec: number): number {
  const x = Math.min(1, Math.max(0, elapsedSec) / Math.max(1, level.timeLimitSec));
  const rivalMul = 1 - Math.min(0.5, state.territories * 0.1);
  return (1 / rivalEtaOf(level)) * (1 + level.ai.aggression * x) * rivalMul;
}

/* --------------------------------- rng ------------------------------------ */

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

function pick<T>(items: readonly T[], rng: () => number): T {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error("Cannot pick from an empty list.");
  return item;
}

/* ----------------------------- reference bot ------------------------------ */

export interface ReferenceBotOptions {
  actionsPerSec?: number;
}

export interface ReferenceBotResult {
  money: number;
  networth: number;
  rival: number;
  rivalAtTarget: number | null;
  targetReachedAt: number | null;
  won: boolean;
  thugs: number;
}

/**
 * Legacy reference bot used to prove targets:
 * - 3 actions/second (a reasonable human click rate);
 * - for the first 70% of the clock it recruits whenever it can afford to;
 * - then it hoards by extorting;
 * - it never buys weapons/laundering/territories, so the result is a lower bound;
 * - the rival advances exactly like the live game.
 */
export function referenceBotResult(level: MafiaLevel, options: ReferenceBotOptions = {}): ReferenceBotResult {
  const actionsPerSec = options.actionsPerSec ?? 3;
  const mods = modifiersOf(level);
  const extortMul = mods.extortMul ?? 1;
  const passiveMul = mods.passiveMul ?? 1;
  const costMul = mods.costMul ?? 1;
  const territoryMul = mods.territoryMul ?? 0.1;
  const s = makeInitialState(Math.max(0, level.startCapital || 0));
  const seconds = Math.max(1, level.timeLimitSec || 1);
  const dt = 1 / Math.max(0.5, actionsPerSec || 3);
  const hoardAfter = seconds * 0.7;
  const baseEta = rivalEtaOf(level);
  const target = level.targetMoney || Infinity;
  let t = 0;
  let rival = 0;
  let targetReachedAt: number | null = null;
  let rivalAtTarget: number | null = null;

  const terrMul = (): number => 1 + s.territories * territoryMul;
  const extort = (): number =>
    Math.floor((10 + s.thugs * 5 * (1 + s.upgrades.weapons * 0.5)) * extortMul * terrMul());
  const passive = (): number =>
    Math.floor(s.thugs * 2 * (1 + s.upgrades.laundering * 0.2) * passiveMul * terrMul());
  const recruit = (): number => 50 * costMul;

  while (t < seconds - 1e-9) {
    t += dt;
    const rivalMul = 1 - Math.min(0.5, s.territories * 0.1);
    rival += (1 / baseEta) * (1 + level.ai.aggression * (t / seconds)) * rivalMul * dt;
    s.money += passive() * dt;
    if (targetReachedAt === null && metricOf(s, level.objective) >= target) {
      targetReachedAt = t;
      rivalAtTarget = rival;
    }
    if (t < hoardAfter && s.money >= recruit()) {
      s.money -= recruit();
      s.thugs += 1;
    } else {
      s.money += extort();
    }
  }

  return {
    money: Math.floor(s.money),
    networth: netWorth(s),
    rival: Math.min(1, rival),
    rivalAtTarget,
    targetReachedAt,
    won: targetReachedAt !== null && (rivalAtTarget ?? 2) < 1,
    thugs: s.thugs,
  };
}

/* --------------------------- endless generator ---------------------------- */

const ENDLESS_A: readonly string[] = [
  "Kota Tenggelam",
  "Pelabuhan Liar",
  "Distrik Hitam",
  "Bursa Bayangan",
  "Istana Kartel",
  "Jalanan Panas",
  "Gudang Beku",
  "Markas Rahasia",
];

const ENDLESS_B: readonly string[] = ["Utara", "Selatan", "Timur", "Barat", "Pusat", "Luar", "Bawah", "Merah"];

/** Level 101+ endless: deterministic from the level number (legacy mulberry32). */
export function generateEndlessLevel(n: number): MafiaLevel {
  const num = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(Number(n) || CAMPAIGN_TOTAL + 1));
  const k = num - CAMPAIGN_TOTAL;
  const rng = mulberry32((num * 2654435761) >>> 0);

  const timeLimitSec = Math.min(160, 96 + (k % 6) * 8);
  const startCapital = Math.max(25, 65 - Math.floor(k / 20) * 5);
  const skill = Math.min(0.99, 0.9 + k * 0.002);
  const aggression = Math.min(0.99, 0.86 + k * 0.002);
  const objective: MafiaObjective = rng() < 0.3 ? "networth" : "money";
  const modifiers: MafiaModifiers = {
    extortMul: round2(0.86 + rng() * 0.2),
    passiveMul: round2(1 + rng() * 0.7),
    costMul: round2(1.2 + Math.min(0.35, k * 0.003)),
    territoryMul: round2(0.12 + Math.min(0.08, k * 0.0008)),
  };

  const def: MafiaLevel = {
    id: num,
    name: `${pick(ENDLESS_A, rng)} ${pick(ENDLESS_B, rng)} #${num}`,
    startCapital,
    targetMoney: 0,
    timeLimitSec,
    ai: { skill: round2(skill), aggression: round2(aggression), rivalEtaSec: 0 },
    objective,
    modifiers,
    note: "Skenario endless (seeded): capai target sebelum rival menguasai kota.",
    endless: true,
  };

  const full = referenceBotResult(def);
  const metric = objective === "networth" ? full.networth : full.money;
  def.targetMoney = Math.max(500, Math.floor((metric * 0.58) / 100) * 100);

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const reach = referenceBotResult(def);
    const tTarget = reach.targetReachedAt ?? timeLimitSec * 0.9;
    def.ai.rivalEtaSec = Math.max(15, Math.round(tTarget * 1.3 * (1 + aggression * 0.5)));
    const check = referenceBotResult(def);
    if (check.won) break;
    def.targetMoney = Math.max(500, Math.floor((def.targetMoney * 0.88) / 100) * 100);
  }
  return def;
}

/* ------------------------------- hinting ---------------------------------- */

/** Small heuristic hint; the legacy game had no hint button, this keeps it useful. */
export function suggestAction(
  state: MafiaState,
  level: MafiaLevel,
  remainingSec: number,
  rival: number,
): MafiaHint {
  const time = Math.max(0, remainingSec);
  const metric = metricOf(state, level.objective);
  const missing = Math.max(0, level.targetMoney - metric);
  const income = extortIncome(state, level);

  if (time < 12) {
    return { action: "extort", text: `Time is short: extort for +$${formatMoney(income)}.` };
  }
  if (
    rival > 0.55 &&
    state.territories < MAX_TERRITORIES &&
    state.influence >= EXPAND_INFLUENCE &&
    state.money >= expandCost(level)
  ) {
    return {
      action: "expand",
      text: `Rival at ${Math.floor(rival * 100)}%: expand a territory to slow them 10%.`,
    };
  }
  if (
    state.money >= launderingCost(state, level) &&
    time > 15 &&
    passiveIncome(state, level) * Math.max(1, time / 2) > launderingCost(state, level)
  ) {
    return { action: "laundering", text: "Laundering pays for itself: upgrade passive income." };
  }
  if (state.money >= weaponCost(state, level) && time > 12 && income * 8 > weaponCost(state, level)) {
    return { action: "weapons", text: "Weapons boost extortion: upgrade now." };
  }
  if (state.thugs < 12 && state.money >= recruitCost(level)) {
    return { action: "recruit", text: "Recruit a thug: more extortion and passive income." };
  }
  if (missing <= income) {
    return { action: "extort", text: "One more extortion reaches the target." };
  }
  return {
    action: "extort",
    text: `Extort for +$${formatMoney(income)}; target is $${formatMoney(missing)} away.`,
  };
}

/* ------------------------------ validation -------------------------------- */

function inRange(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/** Structural checks for one campaign level (static or generated). */
export function validateMafiaLevel(level: MafiaLevel): string[] {
  const problems: string[] = [];
  const push = (message: string): void => {
    problems.push(message);
  };

  if (!Number.isInteger(level.id) || level.id < 1 || level.id > CAMPAIGN_MAX) {
    push(`Level id ${level.id} must be an integer 1-${CAMPAIGN_MAX}.`);
  }
  if (typeof level.name !== "string" || level.name.trim() === "") push("Level name is empty.");
  if (!inRange(level.startCapital, 0, 1_000_000)) push(`Start capital ${level.startCapital} is invalid.`);
  if (!inRange(level.targetMoney, 1, 1_000_000_000)) push(`Target ${level.targetMoney} is invalid.`);
  if (!Number.isInteger(level.timeLimitSec) || level.timeLimitSec < 1 || level.timeLimitSec > 600) {
    push(`Time limit ${level.timeLimitSec} must be an integer 1-600.`);
  }
  if (!level.ai) {
    push("AI profile is missing.");
  } else {
    if (!inRange(level.ai.skill, 0, 1)) push(`AI skill ${level.ai.skill} outside 0..1.`);
    if (!inRange(level.ai.aggression, 0, 1)) push(`AI aggression ${level.ai.aggression} outside 0..1.`);
    if (!inRange(level.ai.rivalEtaSec, 0, 10_000)) push(`Rival ETA ${level.ai.rivalEtaSec} is invalid.`);
  }
  if (level.objective !== "money" && level.objective !== "networth") {
    push(`Unknown objective "${String(level.objective)}".`);
  }
  if (!level.modifiers) {
    push("Modifiers are missing.");
  } else {
    for (const key of ["extortMul", "passiveMul", "costMul"] as const) {
      if (!inRange(level.modifiers[key], 0.1, 10)) push(`${key} ${level.modifiers[key]} outside 0.1..10.`);
    }
    if (!inRange(level.modifiers.territoryMul, 0, 1)) {
      push(`territoryMul ${level.modifiers.territoryMul} outside 0..1.`);
    }
  }
  if (typeof level.note !== "string") push("Level note must be a string.");
  return problems;
}
