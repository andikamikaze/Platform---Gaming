/*
 * Livestock Empire - pure rules and economy.
 *
 * Ported from Gaming/livestock-empire.js (the legacy DOM/canvas tycoon):
 * species economy, shared maturity, the day cycle, the reference policy used
 * to validate campaign targets and the deterministic endless generator.
 * No Phaser, no DOM: the scene renders a LivestockState and the campaign
 * validator simulates each level headlessly.
 */

/* ------------------------------- species --------------------------------- */

export type LivestockId = "chicken" | "cow" | "sheep";

export interface SpeciesDef {
  label: string;
  cost: number;
  sell: number;
  /** Feed eaten per animal at the end of a day. */
  upkeep: number;
  color: string;
}

export const SPECIES: Record<LivestockId, SpeciesDef> = {
  chicken: { label: "Chicken", cost: 10, sell: 25, upkeep: 1, color: "#FFFFFF" },
  cow: { label: "Cow", cost: 100, sell: 250, upkeep: 5, color: "#444444" },
  sheep: { label: "Sheep", cost: 50, sell: 120, upkeep: 2, color: "#EEEEEE" },
};

export const LIVESTOCK_IDS: readonly LivestockId[] = ["chicken", "cow", "sheep"];

/** Levels 1..100 are handcrafted; 101+ comes from the endless generator. */
export const CAMPAIGN_MAX = 100;

/** Maturity gained per feed unit and per fed day. */
export const MATURITY_STEP = 5;
/** Feed is bought and used in batches of ten. */
export const FEED_BATCH = 10;
/** Base price of one feed unit before level modifiers. */
export const FEED_BASE_COST = 2;

/* ------------------------------- level data ------------------------------- */

export interface LevelModifiers {
  incomeMul: number;
  costMul: number;
}

/** Plain, serialisable level payload (legacy LEVELS entry). */
export interface LivestockLevel {
  id: number;
  name: string;
  startMoney: number;
  startFeed: number;
  targetMoney: number;
  dayLimit: number;
  salesPerDay: number;
  species: LivestockId[];
  modifiers: LevelModifiers;
  note: string;
  endless?: boolean;
}

/* --------------------------------- utils --------------------------------- */

/** Seeded mulberry32 (the legacy generator RNG). Never Math.random. */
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

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

export function formatMoney(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/* ------------------------------- economy --------------------------------- */

export function buyCost(type: LivestockId, modifiers: LevelModifiers): number {
  return Math.ceil(SPECIES[type].cost * (modifiers.costMul || 1));
}

export function sellPrice(type: LivestockId, modifiers: LevelModifiers): number {
  return Math.max(1, Math.round(SPECIES[type].sell * (modifiers.incomeMul || 1)));
}

export function feedUnitCost(modifiers: LevelModifiers): number {
  return Math.ceil(FEED_BASE_COST * (modifiers.costMul || 1));
}

/* ------------------------------ game state ------------------------------- */

export type LivestockPhase = "play" | "won" | "lost";

export interface LivestockState {
  level: number;
  levelName: string;
  levelNote: string;
  endless: boolean;
  day: number;
  dayLimit: number;
  money: number;
  startMoney: number;
  feed: number;
  livestock: Record<LivestockId, number>;
  /** Shared per species: one maturity bar per herd type. */
  maturity: Record<LivestockId, number>;
  species: LivestockId[];
  salesPerDay: number;
  salesToday: number;
  soldToday: Record<LivestockId, boolean>;
  targetMoney: number;
  modifiers: LevelModifiers;
  phase: LivestockPhase;
  notice: string;
  /** Deterministic RNG state for feed distribution (never Math.random). */
  rngState: number;
}

export type LivestockAction =
  | { type: "buy"; kind: LivestockId; max?: boolean; amount?: number }
  | { type: "buyFeed"; amount?: number }
  | { type: "feed"; amount?: number }
  | { type: "sell"; kind: LivestockId }
  | { type: "nextDay" };

function emptyCounts(): Record<LivestockId, number> {
  return { chicken: 0, cow: 0, sheep: 0 };
}

function emptySold(): Record<LivestockId, boolean> {
  return { chicken: false, cow: false, sheep: false };
}

export function makeLivestockState(level: LivestockLevel): LivestockState {
  return {
    level: level.id,
    levelName: level.name,
    levelNote: level.note,
    endless: Boolean(level.endless),
    day: 1,
    dayLimit: level.dayLimit,
    money: level.startMoney,
    startMoney: level.startMoney,
    feed: level.startFeed,
    livestock: emptyCounts(),
    maturity: emptyCounts(),
    species: [...level.species],
    salesPerDay: level.salesPerDay,
    salesToday: 0,
    soldToday: emptySold(),
    targetMoney: level.targetMoney,
    modifiers: { ...level.modifiers },
    phase: "play",
    notice: "",
    rngState: (level.id * 2654435761) >>> 0,
  };
}

export function herdSize(state: LivestockState): number {
  return state.livestock.chicken + state.livestock.cow + state.livestock.sheep;
}

/** Advances the state RNG; deterministic per level so tests can replay it. */
function nextRandom(state: LivestockState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function endLevel(state: LivestockState, win: boolean): void {
  if (state.phase !== "play") return;
  state.phase = win ? "won" : "lost";
}

export function checkTarget(state: LivestockState): void {
  if (state.phase !== "play") return;
  if (state.money >= state.targetMoney) endLevel(state, true);
}

function feedHerd(state: LivestockState, amount: number): void {
  let remaining = amount;
  const pool = LIVESTOCK_IDS.filter((id) => state.livestock[id] > 0 && state.maturity[id] < 100);
  while (remaining > 0 && pool.length > 0) {
    let total = 0;
    for (const id of pool) total += state.livestock[id];
    let roll = nextRandom(state) * total;
    let target: LivestockId = pool[0] ?? "chicken";
    for (const id of pool) {
      roll -= state.livestock[id];
      if (roll < 0) {
        target = id;
        break;
      }
    }
    state.maturity[target] = Math.min(100, state.maturity[target] + MATURITY_STEP);
    remaining -= 1;
    if (state.maturity[target] >= 100) {
      const index = pool.indexOf(target);
      if (index >= 0) pool.splice(index, 1);
    }
  }
}

/**
 * Legacy applyAction: buy, buy feed, feed, sell and next day, mutating the
 * state in place. Every successful action re-checks the money target.
 */
export function applyAction(state: LivestockState, action: LivestockAction): void {
  if (state.phase !== "play") return;
  const m = state.modifiers;

  if (action.type === "buy") {
    const type = action.kind;
    if (!state.species.includes(type)) {
      state.notice = `${SPECIES[type].label} is not available on this level.`;
      return;
    }
    const unit = buyCost(type, m);
    let amount: number;
    if (action.max) {
      const need = Math.max(0, Math.ceil((100 - state.maturity[type]) / MATURITY_STEP));
      const feedShort = Math.max(0, need - state.feed);
      const feedBuyUnits = Math.ceil(feedShort / FEED_BATCH) * FEED_BATCH;
      const reserve = feedBuyUnits * feedUnitCost(m);
      amount = Math.max(0, Math.floor((state.money - reserve) / unit));
    } else {
      amount = Math.max(1, Math.floor(Number(action.amount) || 1));
    }
    if (amount <= 0) {
      state.notice = "Not enough money for livestock + feed.";
      return;
    }
    const cost = unit * amount;
    if (state.money < cost) {
      state.notice = "Not enough money.";
      return;
    }
    state.money -= cost;
    state.livestock[type] += amount;
    state.notice = "";
  } else if (action.type === "buyFeed") {
    const amount = Math.max(1, Math.floor(Number(action.amount) || FEED_BATCH));
    const cost = amount * feedUnitCost(m);
    if (state.money < cost) {
      state.notice = "Not enough money for feed.";
      return;
    }
    state.money -= cost;
    state.feed += amount;
    state.notice = "";
  } else if (action.type === "feed") {
    const amount = Math.max(1, Math.floor(Number(action.amount) || FEED_BATCH));
    if (state.feed < amount) {
      state.notice = "Not enough feed.";
      return;
    }
    state.feed -= amount;
    feedHerd(state, amount);
    state.notice = "";
  } else if (action.type === "sell") {
    const type = action.kind;
    if (!state.species.includes(type)) {
      state.notice = `${SPECIES[type].label} is not available on this level.`;
      return;
    }
    if (state.soldToday[type]) {
      state.notice = `${SPECIES[type].label} was already sold today.`;
      return;
    }
    if (state.salesToday >= state.salesPerDay) {
      state.notice = "Daily sales quota used. Advance to the next day.";
      return;
    }
    if (state.livestock[type] > 0 && state.maturity[type] >= 100) {
      const amount = state.livestock[type];
      const price = sellPrice(type, m);
      state.livestock[type] = 0;
      state.maturity[type] = 0;
      state.money += price * amount;
      state.soldToday[type] = true;
      state.salesToday += 1;
      state.notice = `Sold ${amount.toLocaleString("en-US")} ${SPECIES[type].label.toLowerCase()}${
        amount === 1 ? "" : "s"
      } (+${formatMoney(price * amount)}).`;
    } else {
      state.notice = "Livestock is not mature yet or none owned.";
    }
  } else if (action.type === "nextDay") {
    state.day += 1;
    const requiredFeed =
      state.livestock.chicken * SPECIES.chicken.upkeep +
      state.livestock.cow * SPECIES.cow.upkeep +
      state.livestock.sheep * SPECIES.sheep.upkeep;
    if (state.feed >= requiredFeed) {
      state.feed -= requiredFeed;
      for (const id of LIVESTOCK_IDS) {
        if (state.livestock[id] > 0) state.maturity[id] = Math.min(100, state.maturity[id] + 2);
      }
    } else {
      state.feed = 0;
      for (const id of LIVESTOCK_IDS) {
        if (state.livestock[id] > 0) state.maturity[id] = Math.max(0, state.maturity[id] - MATURITY_STEP);
      }
    }
    if (state.money >= state.targetMoney) {
      endLevel(state, true);
      return;
    }
    if (state.day > state.dayLimit) {
      state.day = state.dayLimit;
      endLevel(state, false);
      return;
    }
    state.salesToday = 0;
    state.soldToday = emptySold();
    state.notice = "";
  }

  checkTarget(state);
}

/* --------------------------- reference policy ---------------------------- */

export interface ReferenceStep {
  day: number;
  type: LivestockId;
  bought: number;
  sold: number;
  money: number;
}

export interface ReferenceResult {
  win: boolean;
  day: number;
  money: number;
  log: ReferenceStep[];
}

/**
 * Reference policy + economy validator (used by the bot and the campaign
 * tests). One cycle = buy as many as possible (keeping feed money), feed to
 * 100%, then sell the whole herd of that species. At most `salesPerDay`
 * sales per day.
 */
export function simulateReference(def: LivestockLevel, targetOverride?: number): ReferenceResult {
  const target = targetOverride ?? def.targetMoney;
  const incomeMul = def.modifiers.incomeMul ?? 1;
  const costMul = def.modifiers.costMul ?? 1;
  const buy = (s: LivestockId): number => Math.ceil(SPECIES[s].cost * costMul);
  const feedCost = Math.ceil(FEED_BASE_COST * costMul);
  const sell = (s: LivestockId): number => Math.max(1, Math.round(SPECIES[s].sell * incomeMul));
  const allowed = (s: LivestockId): boolean => def.species.includes(s);
  const salesPerDay = def.salesPerDay || 1;
  const st = {
    money: def.startMoney,
    feed: def.startFeed,
    livestock: emptyCounts(),
    maturity: emptyCounts(),
  };
  const log: ReferenceStep[] = [];

  for (let day = 1; day <= def.dayLimit; day += 1) {
    let salesToday = 0;
    const soldToday = emptySold();
    for (let guard = 0; guard < 8; guard += 1) {
      if (salesToday >= salesPerDay) break;
      let best: { s: LivestockId; n: number; need: number; feedShort: number; profit: number } | null = null;
      for (const s of LIVESTOCK_IDS) {
        if (!allowed(s) || soldToday[s]) continue;
        const need = Math.max(1, Math.ceil((100 - st.maturity[s]) / MATURITY_STEP));
        const feedShort = Math.max(0, need - st.feed);
        // Feed is bought in batches of ten, so the reserve rounds up.
        const feedBuyUnits = Math.ceil(feedShort / FEED_BATCH) * FEED_BATCH;
        const reserve = feedBuyUnits * feedCost;
        if (st.money < reserve) continue;
        const n = Math.floor((st.money - reserve) / buy(s));
        if (n <= 0) continue;
        const total = n + st.livestock[s];
        if (total <= 0) continue;
        const revenue = total * sell(s);
        const spend = n * buy(s) + feedBuyUnits * feedCost;
        const profit = revenue - spend;
        if (profit <= 0) continue;
        if (!best || profit > best.profit) best = { s, n, need, feedShort, profit };
      }
      if (!best) break;
      st.money -= best.n * buy(best.s);
      st.livestock[best.s] += best.n;
      if (best.feedShort > 0) {
        const units = Math.ceil(best.feedShort / FEED_BATCH) * FEED_BATCH;
        st.money -= units * feedCost;
        st.feed += units;
      }
      st.feed -= best.need;
      st.maturity[best.s] = 100;
      const total = st.livestock[best.s];
      st.money += total * sell(best.s);
      log.push({ day, type: best.s, bought: best.n, sold: total, money: st.money });
      st.livestock[best.s] = 0;
      st.maturity[best.s] = 0;
      soldToday[best.s] = true;
      salesToday += 1;
      if (st.money >= target) return { win: true, day, money: st.money, log };
    }
    // End of day: the remaining herd eats feed (or starves).
    const requiredFeed =
      st.livestock.chicken * SPECIES.chicken.upkeep +
      st.livestock.cow * SPECIES.cow.upkeep +
      st.livestock.sheep * SPECIES.sheep.upkeep;
    if (requiredFeed > 0) {
      if (st.feed >= requiredFeed) st.feed -= requiredFeed;
      else {
        st.feed = 0;
        for (const s of LIVESTOCK_IDS) {
          if (st.livestock[s] > 0) st.maturity[s] = Math.max(0, st.maturity[s] - MATURITY_STEP);
        }
      }
    }
  }
  return { win: st.money >= target, day: def.dayLimit, money: st.money, log };
}

/* ------------------------------ endless ---------------------------------- */

function pickName(items: readonly string[], rng: () => number, fallback: string): string {
  return items[Math.floor(rng() * items.length)] ?? fallback;
}

/**
 * Endless generator for 101+. Targets derive from the reference bot
 * (60% of its result) so generated levels stay winnable.
 */
export function generateEndlessLevel(n: number): LivestockLevel {
  const num = Math.max(CAMPAIGN_MAX + 1, Math.floor(Number(n) || CAMPAIGN_MAX + 1));
  const k = num - CAMPAIGN_MAX;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const namesA = [
    "Wild Plains",
    "Global Market",
    "Giant Barn",
    "Golden Season",
    "Storm Zone",
    "Cloud Ranch",
    "Steel Granary",
    "Long Day",
  ];
  const namesB = ["Chicken", "Cow", "Sheep", "Mixed", "Flash", "Hard", "Blessed", "Extreme"];
  const name = `${pickName(namesA, rng, "Endless")} ${pickName(namesB, rng, "Ranch")} #${num}`;
  const species: LivestockId[] =
    k % 5 === 0 ? ["chicken"] : k % 5 === 2 ? ["chicken", "sheep"] : [...LIVESTOCK_IDS];
  const base: LivestockLevel = {
    id: num,
    name,
    startMoney: Math.round(800 * Math.pow(1.03, k)),
    startFeed: 40,
    targetMoney: Number.POSITIVE_INFINITY,
    dayLimit: Math.min(14, 10 + Math.floor(k / 6)),
    salesPerDay: Math.min(3, 1 + Math.floor(k / 50)),
    species,
    modifiers: {
      incomeMul: Number((1 + Math.min(0.3, k * 0.002)).toFixed(2)),
      costMul: Number((1 + Math.min(0.25, k * 0.003)).toFixed(2)),
    },
    note: "Endless scenario from the seeded generator.",
  };
  const ref = simulateReference(base).money;
  const targetMoney = Math.max(1000, Math.round((ref * 0.6) / 1000) * 1000);
  return { ...base, targetMoney, endless: true };
}

/* ------------------------------ validation ------------------------------- */

/** Structural problems with a level payload; empty when it is fine. */
export function validateLivestockLevel(level: LivestockLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push("Start money must be a finite number >= 0.");
  }
  if (!Number.isFinite(level.startFeed) || level.startFeed < 0) {
    problems.push("Start feed must be a finite number >= 0.");
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney < 1) {
    problems.push("Target money must be at least 1.");
  }
  if (!Number.isInteger(level.dayLimit) || level.dayLimit < 1) {
    problems.push("Day limit must be a positive integer.");
  }
  if (!Number.isInteger(level.salesPerDay) || level.salesPerDay < 1) {
    problems.push("salesPerDay must be a positive integer.");
  }
  if (!Array.isArray(level.species) || level.species.length === 0) {
    problems.push("At least one species must be available.");
  }
  for (const id of level.species) {
    if (!LIVESTOCK_IDS.includes(id)) problems.push(`Unknown species "${String(id)}".`);
  }
  if (!Number.isFinite(level.modifiers.incomeMul) || level.modifiers.incomeMul <= 0) {
    problems.push("incomeMul must be a positive number.");
  }
  if (!Number.isFinite(level.modifiers.costMul) || level.modifiers.costMul <= 0) {
    problems.push("costMul must be a positive number.");
  }
  return problems;
}

/**
 * Conservative feasibility check for the campaign validator: the reference
 * policy must reach the money target within the day limit.
 */
export function isLevelSolvable(level: LivestockLevel): boolean {
  if (validateLivestockLevel(level).length > 0) return false;
  return simulateReference(level).win;
}
