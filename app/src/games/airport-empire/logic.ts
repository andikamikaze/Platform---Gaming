/*
 * Pure Airport Empire rules, ported from Gaming/airport-empire.js.
 * No Phaser, no DOM: the scene renders an EmpireState and the campaign
 * validator runs the reference economy bot headlessly.
 *
 * Economy: passengers arrive every second from runways and terminals,
 * shops multiply the cash-out value and towers pay passive income. Spend
 * money to upgrade buildings, cash passengers in before the rival airline
 * (or the clock) reaches the level target first.
 */

export const MAX_PREDEFINED = 100;

export const ECON = {
  paxPerRunway: 2,
  paxPerTerminal: 5,
  towerIncome: 10,
  revenuePerPax: 0.5,
  shopBonus: 0.2,
  cost: { runway: 500, terminal: 1000, shop: 300, tower: 2000 },
  baseBuildings: { runway: 1, terminal: 1, shop: 0, tower: 0 },
} as const;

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
export interface AirportLevel {
  /** Legacy numeric level id; also seeds the deterministic event script. */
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

/* -------------------------------- buildings ------------------------------- */

export type BuildingKind = "runway" | "terminal" | "shop" | "tower";

export const BUILDING_KINDS: readonly BuildingKind[] = ["runway", "terminal", "shop", "tower"];

export type Buildings = Record<BuildingKind, number>;

export function isBuildingKind(value: string): value is BuildingKind {
  return (BUILDING_KINDS as readonly string[]).includes(value);
}

export function makeBuildings(overrides: Partial<Buildings> = {}): Buildings {
  return {
    runway: ECON.baseBuildings.runway,
    terminal: ECON.baseBuildings.terminal,
    shop: ECON.baseBuildings.shop,
    tower: ECON.baseBuildings.tower,
    ...overrides,
  };
}

export function passengerRate(buildings: Buildings): number {
  return buildings.runway * ECON.paxPerRunway + buildings.terminal * ECON.paxPerTerminal;
}

export function shopMultiplier(buildings: Buildings): number {
  return 1 + buildings.shop * ECON.shopBonus;
}

/** Upgrade price: scales with the current level of the building and costMul. */
export function buildCost(kind: BuildingKind, buildings: Buildings, def: AirportLevel | null = null): number {
  const costMul = def?.modifiers.costMul ?? 1;
  let base = 0;
  if (kind === "runway") base = ECON.cost.runway * buildings.runway;
  else if (kind === "terminal") base = ECON.cost.terminal * buildings.terminal;
  else if (kind === "shop") base = ECON.cost.shop * (buildings.shop + 1);
  else base = ECON.cost.tower * (buildings.tower + 1);
  return Math.max(1, Math.round(base * costMul));
}

export function collectRevenue(passengers: number, buildings: Buildings, def: AirportLevel | null = null): number {
  const incomeMul = def?.modifiers.incomeMul ?? 1;
  return Math.floor(passengers * ECON.revenuePerPax * shopMultiplier(buildings) * incomeMul);
}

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

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatMoney(value: number): string {
  return "$" + Math.floor(Math.max(0, value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/* ---------------------------- deterministic events --------------------------- */

export type EventType = "rush" | "strike" | "boom" | "fee";

export interface EventSpec {
  label: string;
  paxMul: number;
  incomeMul: number;
  duration: number;
}

export const EVENT_DEFS: Record<EventType, EventSpec> = {
  rush: { label: "Passenger rush", paxMul: 1.5, incomeMul: 1, duration: 15 },
  strike: { label: "Strike", paxMul: 0.65, incomeMul: 1, duration: 15 },
  boom: { label: "Holiday boom", paxMul: 1, incomeMul: 1.3, duration: 15 },
  fee: { label: "Maintenance fee", paxMul: 1, incomeMul: 1, duration: 0 },
};

export interface LevelEvent {
  at: number;
  type: EventType;
  dur: number;
  amount: number;
}

/** Legacy event script: seeded by the level id, biased by eventBias. */
export function levelEvents(def: AirportLevel): LevelEvent[] {
  const rng = mulberry32(((def.id * 2654435761) ^ 0x9e3779b9) >>> 0);
  const count = Math.min(8, 2 + Math.floor((def.id - 1) / 30));
  const bias = def.modifiers.eventBias;
  const goodChance = clamp(0.5 + bias * 0.15, 0.2, 0.8);
  const events: LevelEvent[] = [];
  for (let i = 0; i < count; i += 1) {
    const at = Math.max(1, Math.round(def.timeLimitSec * (0.15 + rng() * 0.65)));
    const good = rng() < goodChance;
    const type: EventType = good ? (rng() < 0.5 ? "rush" : "boom") : rng() < 0.5 ? "strike" : "fee";
    const amount = type === "fee" ? Math.round(30 + def.id * 6 + rng() * 20) : 0;
    events.push({ at, type, dur: EVENT_DEFS[type].duration, amount });
  }
  return events.sort((a, b) => a.at - b.at);
}

export interface EventEffects {
  paxMul: number;
  incomeMul: number;
  label: string;
}

export function activeEventEffects(events: readonly LevelEvent[], second: number): EventEffects {
  let paxMul = 1;
  let incomeMul = 1;
  let label = "";
  for (const ev of events) {
    if (second < ev.at || second >= ev.at + ev.dur) continue;
    const spec = EVENT_DEFS[ev.type];
    paxMul *= spec.paxMul;
    incomeMul *= spec.incomeMul;
    if (!label) label = spec.label;
  }
  return { paxMul, incomeMul, label };
}

/* --------------------------- reference economy bot -------------------------- */

export interface ReferenceOptions {
  target?: number;
  paybackFactor?: number;
  decisionEvery?: number;
}

export interface ReferenceResult {
  finalCash: number;
  bestCash: number;
  reachAt: number | null;
  buildings: Buildings;
}

/**
 * Legacy reference bot (also the solvability oracle): every second it grows
 * the airport, then buys the upgrade with the best payback it can still repay
 * before the clock runs out.
 */
export function simulateReference(def: AirportLevel, options: ReferenceOptions = {}): ReferenceResult {
  const buildings = makeBuildings();
  const events = levelEvents(def);
  const target = Math.max(1, Math.floor(options.target ?? def.targetMoney));
  const paybackFactor = options.paybackFactor ?? 1;
  const decisionEvery = Math.max(1, Math.floor(options.decisionEvery ?? 1));
  let money = def.startMoney;
  let passengers = 0;
  let reachAt: number | null = null;
  let bestCash = money;

  for (let second = 1; second <= def.timeLimitSec; second += 1) {
    const effects = activeEventEffects(events, second);
    passengers += passengerRate(buildings) * effects.paxMul;
    money += buildings.tower * ECON.towerIncome * def.modifiers.incomeMul * effects.incomeMul;
    for (const ev of events) {
      if (ev.at === second && ev.type === "fee") money = Math.max(0, money - ev.amount);
    }
    const liquid = money + collectRevenue(passengers, buildings, def);
    if (reachAt === null && liquid >= target) reachAt = second;

    if (second % decisionEvery === 0) {
      const remaining = def.timeLimitSec - second;
      const paxAt = passengerRate(buildings);
      const optionsList: Array<{ kind: BuildingKind; cost: number; gain: number }> = [
        {
          kind: "runway",
          cost: buildCost("runway", buildings, def),
          gain: ECON.paxPerRunway * ECON.revenuePerPax * shopMultiplier(buildings) * def.modifiers.incomeMul,
        },
        {
          kind: "terminal",
          cost: buildCost("terminal", buildings, def),
          gain: ECON.paxPerTerminal * ECON.revenuePerPax * shopMultiplier(buildings) * def.modifiers.incomeMul,
        },
        {
          kind: "shop",
          cost: buildCost("shop", buildings, def),
          gain: paxAt * ECON.revenuePerPax * ECON.shopBonus * def.modifiers.incomeMul,
        },
        {
          kind: "tower",
          cost: buildCost("tower", buildings, def),
          gain: ECON.towerIncome * def.modifiers.incomeMul,
        },
      ];
      let best: { kind: BuildingKind; cost: number; gain: number; payback: number } | null = null;
      for (const option of optionsList) {
        const payback = option.cost / Math.max(0.001, option.gain);
        if (payback > remaining * paybackFactor) continue;
        if (!best || payback < best.payback) best = { ...option, payback };
      }
      if (best) {
        const collectable = collectRevenue(passengers, buildings, def);
        if (money < best.cost && money + collectable >= best.cost) {
          money += collectable;
          passengers = 0;
        }
        if (money >= best.cost) {
          money -= best.cost;
          buildings[best.kind] += 1;
        }
      }
    }
    bestCash = Math.max(bestCash, money + collectRevenue(passengers, buildings, def));
  }

  const finalCash = Math.floor(money + collectRevenue(passengers, buildings, def));
  return { finalCash, bestCash: Math.floor(bestCash), reachAt, buildings: { ...buildings } };
}

/** Cash if the player never builds anything (tests use it to prove a level needs management). */
export function hoardCash(def: AirportLevel): number {
  const events = levelEvents(def);
  let money = def.startMoney;
  for (let second = 1; second <= def.timeLimitSec; second += 1) {
    const effects = activeEventEffects(events, second);
    money += passengerRate(makeBuildings()) * effects.paxMul * ECON.revenuePerPax * def.modifiers.incomeMul;
    for (const ev of events) {
      if (ev.at === second && ev.type === "fee") money = Math.max(0, money - ev.amount);
    }
  }
  return Math.floor(money);
}

/* ------------------------------- rival airline ------------------------------ */

export function rivalReachSecond(def: AirportLevel): number {
  const skill = clamp(Number(def.ai.skill) || 0, 0, 1);
  const aggression = clamp(Number(def.ai.aggression) || 0, 0, 1);
  const pace = clamp(0.995 - skill * 0.04 - aggression * 0.005, 0.9, 0.995);
  return Math.max(5, Math.round(def.timeLimitSec * pace));
}

export function rivalMoneyAt(def: AirportLevel, second: number): number {
  const reach = rivalReachSecond(def);
  const t = clamp(second / reach, 0, 1);
  const shape = Math.pow(t, 0.8 + (Number(def.ai.aggression) || 0) * 0.4);
  return Math.round(def.startMoney + (def.targetMoney - def.startMoney) * shape);
}

/* ---------------------------- campaign runtime ------------------------------ */

export type EndReason = "target" | "rival" | "time" | "cheat";

export interface FeeFlash {
  amount: number;
  until: number;
}

export interface EmpireState {
  def: AirportLevel;
  endless: boolean;
  money: number;
  passengers: number;
  reputation: number;
  buildings: Buildings;
  events: Array<LevelEvent & { fired: boolean }>;
  elapsed: number;
  bonusTime: number;
  timeLeft: number;
  rivalMoney: number;
  activeEvent: string;
  feeFlash: FeeFlash | null;
  over: boolean;
  won: boolean;
  reason: EndReason | "";
  cheated: boolean;
  freeze: boolean;
  acc: number;
}

export function createLevelState(def: AirportLevel): EmpireState {
  return {
    def,
    endless: Boolean(def.endless),
    money: def.startMoney,
    passengers: 0,
    reputation: 10,
    buildings: makeBuildings(),
    events: levelEvents(def).map((ev) => ({ ...ev, fired: false })),
    elapsed: 0,
    bonusTime: 0,
    timeLeft: def.timeLimitSec,
    rivalMoney: def.startMoney,
    activeEvent: "",
    feeFlash: null,
    over: false,
    won: false,
    reason: "",
    cheated: false,
    freeze: false,
    acc: 0,
  };
}

/** One second of the campaign clock. Mutates the state exactly like the legacy loop. */
export function stepCampaignSecond(state: EmpireState): void {
  if (state.over) return;
  const def = state.def;
  state.elapsed += 1;
  state.timeLeft = Math.max(0, def.timeLimitSec + state.bonusTime - state.elapsed);
  const effects = activeEventEffects(state.events, state.elapsed);
  for (const ev of state.events) {
    if (ev.fired || ev.at !== state.elapsed) continue;
    ev.fired = true;
    if (ev.type === "fee") {
      state.money = Math.max(0, state.money - ev.amount);
      state.feeFlash = { amount: ev.amount, until: state.elapsed + 5 };
    }
  }
  state.activeEvent =
    state.feeFlash && state.elapsed < state.feeFlash.until
      ? `Maintenance fee -$${state.feeFlash.amount}`
      : effects.label;
  state.passengers += passengerRate(state.buildings) * effects.paxMul;
  state.money += state.buildings.tower * ECON.towerIncome * def.modifiers.incomeMul * effects.incomeMul;
  state.rivalMoney = rivalMoneyAt(def, state.elapsed);
  if (state.money >= def.targetMoney) {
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

export interface EconomyAction {
  type: string;
}

/** Build/upgrade or cash out passengers. Returns true when the action landed. */
export function applyEconomyAction(
  state: EmpireState,
  action: EconomyAction,
  def: AirportLevel | null = null,
): boolean {
  const type = action.type || "";
  if (type === "collect_revenue") {
    if (state.passengers <= 0) return false;
    state.money += collectRevenue(state.passengers, state.buildings, def);
    state.passengers = 0;
    return true;
  }
  const kind = type.startsWith("build_") ? type.slice(6) : "";
  if (!isBuildingKind(kind)) return false;
  const cost = buildCost(kind, state.buildings, def);
  if (state.money < cost) return false;
  state.money -= cost;
  state.buildings[kind] += 1;
  state.reputation += kind === "terminal" ? 10 : kind === "tower" ? 20 : kind === "runway" ? 5 : 2;
  return true;
}

/** Campaign wrapper: an action can win the level (e.g. cashing in the last passengers). */
export function applyCampaignAction(state: EmpireState, action: EconomyAction): void {
  if (state.over) return;
  applyEconomyAction(state, action, state.def);
  if (state.money >= state.def.targetMoney) {
    state.over = true;
    state.won = true;
    state.reason = "target";
  }
}

/* -------------------------------- validation -------------------------------- */

/** Structural problems with a level payload; empty when it is fine. */
export function validateAirportLevel(level: AirportLevel): string[] {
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
  if (!modifiers || !Number.isFinite(modifiers.eventBias)) {
    problems.push("modifiers.eventBias must be a finite number.");
  }
  const ai = level.ai;
  if (!ai || !Number.isFinite(ai.skill) || ai.skill < 0 || ai.skill > 1) {
    problems.push("ai.skill must be between 0 and 1.");
  }
  if (!ai || !Number.isFinite(ai.aggression) || ai.aggression < 0 || ai.aggression > 1) {
    problems.push("ai.aggression must be between 0 and 1.");
  }
  return problems;
}
