/*
 * Pure Supermarket Empire rules: the four products, pricing, restocking,
 * upgrades, the customer simulation and the reference bot used to keep
 * campaign targets fair.
 *
 * Ported from Gaming/supermarket-empire.js. No Phaser, no DOM: the scene, the
 * level validator and the unit tests all share this module.
 */

export const ITEM_IDS = ["apple", "bread", "milk", "electronics"] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export const ITEM_LABELS: Record<ItemId, string> = {
  apple: "Apel",
  bread: "Roti",
  milk: "Susu",
  electronics: "Elektronik",
};

export const BASE_COSTS: Record<ItemId, number> = { apple: 1, bread: 1.5, milk: 2, electronics: 30 };
export const BASE_PRICES: Record<ItemId, number> = { apple: 2, bread: 3, milk: 4, electronics: 50 };
export const RESTOCK: Record<ItemId, { amount: number; cost: number }> = {
  apple: { amount: 10, cost: 10 },
  bread: { amount: 10, cost: 15 },
  milk: { amount: 10, cost: 20 },
  electronics: { amount: 1, cost: 30 },
};
/** Price buttons move the price by one unit (legacy engine rule for every item). */
export const PRICE_STEP = 1;
/** Legacy shelf x positions inside the 960x580 store canvas. */
export const SHELF_X: Record<ItemId, number> = { apple: 175, bread: 375, milk: 575, electronics: 775 };

/** One day is 250 simulation ticks; each tick advances the clock by 0.4. */
export const TICKS_PER_DAY = 250;
export const TIME_PER_TICK = 0.4;
export const DAY_LENGTH = 100;
export const MAX_CUSTOMERS = 12;
export const MAX_PREDEFINED_LEVELS = 100;

export type GameResult = "won" | "lost" | null;
export type CustomerState = "walking" | "buying" | "happy" | "angry" | "leaving";

export interface LevelModifiers {
  incomeMul: number;
  costMul: number;
  spawnMul: number;
  eventBias: number;
}

export interface LevelAi {
  skill: number;
  aggression: number;
}

/**
 * One campaign level. Levels 1-100 keep the legacy table shape; 101+ is
 * produced by the deterministic endless generator in levels.ts.
 */
export interface SupermarketLevel {
  id: number;
  name: string;
  note: string;
  endless: boolean;
  startMoney: number;
  targetMoney: number;
  dayLimit: number;
  rent: number;
  shelfSpace: number;
  marketingLevel: number;
  startRep: number;
  startStock: Record<ItemId, number>;
  modifiers: LevelModifiers;
  ai: LevelAi;
}

/** Raw legacy level literal: every field is optional and normalized later. */
export interface RawLevel {
  id?: number;
  name?: string;
  note?: string;
  endless?: boolean;
  startMoney?: number;
  targetMoney?: number;
  dayLimit?: number;
  rent?: number;
  shelfSpace?: number;
  marketingLevel?: number;
  startRep?: number;
  startStock?: Partial<Record<ItemId, number>>;
  stock?: Partial<Record<ItemId, number>>;
  modifiers?: Partial<LevelModifiers>;
  ai?: Partial<LevelAi>;
}

export interface Customer {
  id: number;
  x: number;
  y: number;
  targetItem: ItemId;
  state: CustomerState;
  timer: number;
  remove?: boolean;
}

export interface SupermarketState {
  campaign: boolean;
  levelId: number;
  levelName: string;
  levelNote: string;
  levelEndless: boolean;
  targetMoney: number;
  dayLimit: number;
  money: number;
  day: number;
  time: number;
  reputation: number;
  inventory: Record<ItemId, number>;
  prices: Record<ItemId, number>;
  shelfSpace: number;
  marketingLevel: number;
  served: number;
  customersServed: number;
  gross: number;
  result: GameResult;
  customers: Customer[];
  nextCustomerId: number;
}

export type SupermarketAction =
  | { type: "restock"; item: ItemId }
  | { type: "change_price"; item: ItemId; delta: number }
  | { type: "upgrade_shelf" }
  | { type: "upgrade_marketing" };

export interface ReferenceRun {
  maxMoney: number;
  money: number;
  served: number;
  day: number;
  result: GameResult;
  state: SupermarketState;
}

export const LEVEL_DEFAULTS = {
  startMoney: 400,
  targetMoney: 470,
  dayLimit: 8,
  rent: 15,
  shelfSpace: 50,
  marketingLevel: 1,
  startRep: 50,
  startStock: { apple: 10, bread: 10, milk: 10, electronics: 4 } as Record<ItemId, number>,
  modifiers: { incomeMul: 1, costMul: 1, spawnMul: 1, eventBias: 0 } as LevelModifiers,
  ai: { skill: 0.6, aggression: 0.4 } as LevelAi,
};

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function num(value: unknown, fallback: number): number {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

/** Deterministic PRNG shared by the endless generator and the campaign tests. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fills legacy defaults and clamps modifiers/AI to the documented ranges. */
export function normalizeLevel(def: RawLevel): SupermarketLevel {
  const modifiers = def.modifiers ?? {};
  const ai = def.ai ?? {};
  const stock = def.startStock ?? def.stock ?? {};
  return {
    id: Math.max(1, Math.floor(num(def.id, 1))),
    name: def.name ?? "Supermarket",
    note: def.note ?? "",
    endless: Boolean(def.endless),
    startMoney: Math.max(0, num(def.startMoney, LEVEL_DEFAULTS.startMoney)),
    targetMoney: Math.max(1, num(def.targetMoney, LEVEL_DEFAULTS.targetMoney)),
    dayLimit: Math.max(1, Math.floor(num(def.dayLimit, LEVEL_DEFAULTS.dayLimit))),
    rent: Math.max(0, num(def.rent, LEVEL_DEFAULTS.rent)),
    shelfSpace: Math.max(10, Math.floor(num(def.shelfSpace, LEVEL_DEFAULTS.shelfSpace))),
    marketingLevel: Math.max(1, Math.floor(num(def.marketingLevel, LEVEL_DEFAULTS.marketingLevel))),
    startRep: clamp(num(def.startRep, LEVEL_DEFAULTS.startRep), 0, 100),
    startStock: {
      apple: Math.max(0, Math.floor(num(stock.apple, LEVEL_DEFAULTS.startStock.apple))),
      bread: Math.max(0, Math.floor(num(stock.bread, LEVEL_DEFAULTS.startStock.bread))),
      milk: Math.max(0, Math.floor(num(stock.milk, LEVEL_DEFAULTS.startStock.milk))),
      electronics: Math.max(0, Math.floor(num(stock.electronics, LEVEL_DEFAULTS.startStock.electronics))),
    },
    modifiers: {
      incomeMul: Math.max(0.1, num(modifiers.incomeMul, 1)),
      costMul: Math.max(0.1, num(modifiers.costMul, 1)),
      spawnMul: Math.max(0.05, num(modifiers.spawnMul, 1)),
      eventBias: clamp(num(modifiers.eventBias, 0), -1, 1),
    },
    ai: {
      skill: clamp(num(ai.skill, LEVEL_DEFAULTS.ai.skill), 0, 1),
      aggression: clamp(num(ai.aggression, LEVEL_DEFAULTS.ai.aggression), 0, 1),
    },
  };
}

export function totalStock(inventory: Record<ItemId, number>): number {
  return ITEM_IDS.reduce((sum, item) => sum + (inventory[item] || 0), 0);
}

export function restockCostFor(level: SupermarketLevel, item: ItemId): number {
  return Math.max(1, Math.round(RESTOCK[item].cost * level.modifiers.costMul));
}

export function shelfUpgradeCost(level: SupermarketLevel): number {
  return Math.round(100 * level.modifiers.costMul);
}

export function marketingUpgradeCost(level: SupermarketLevel): number {
  return Math.round(200 * level.modifiers.costMul);
}

/** Highest price the level's customers still accept. */
export function maxPriceFor(level: SupermarketLevel, item: ItemId): number {
  const tolerance = 2.1 + 0.4 * level.ai.skill;
  return Math.max(Math.ceil(BASE_COSTS[item]), Math.floor(BASE_COSTS[item] * tolerance + 1e-9));
}

export function saleValueFor(level: SupermarketLevel, state: SupermarketState, item: ItemId): number {
  return Math.max(0, Math.round(state.prices[item] * level.modifiers.incomeMul));
}

/** Positive eventBias shifts demand toward milk/electronics, negative to staples. */
export function demandWeights(level: SupermarketLevel): Record<ItemId, number> {
  const bias = clamp(level.modifiers.eventBias, -1, 1);
  return {
    apple: Math.max(0.15, 1 - 0.45 * bias),
    bread: Math.max(0.15, 1 - 0.25 * bias),
    milk: Math.max(0.15, 1 + 0.35 * bias),
    electronics: Math.max(0.15, 1 + 0.65 * bias),
  };
}

export function pickDemandItem(level: SupermarketLevel, rng: () => number): ItemId {
  const weights = demandWeights(level);
  const total = ITEM_IDS.reduce((sum, id) => sum + weights[id], 0);
  let roll = rng() * total;
  for (const id of ITEM_IDS) {
    roll -= weights[id];
    if (roll <= 0) return id;
  }
  return ITEM_IDS[ITEM_IDS.length - 1] ?? "apple";
}

export function createCampaignState(level: SupermarketLevel): SupermarketState {
  return {
    campaign: true,
    levelId: level.id,
    levelName: level.name,
    levelNote: level.note,
    levelEndless: level.endless,
    targetMoney: level.targetMoney,
    dayLimit: level.dayLimit,
    money: level.startMoney,
    day: 1,
    time: 0,
    reputation: level.startRep,
    inventory: { ...level.startStock },
    prices: { ...BASE_PRICES },
    shelfSpace: level.shelfSpace,
    marketingLevel: level.marketingLevel,
    served: 0,
    customersServed: 0,
    gross: 0,
    result: null,
    customers: [],
    nextCustomerId: 1,
  };
}

/** Applies one shop action. Returns true when the shop state changed. */
export function applyActionToState(
  state: SupermarketState,
  level: SupermarketLevel,
  action: SupermarketAction,
): boolean {
  if (state.result) return false;

  if (action.type === "restock") {
    const { amount } = RESTOCK[action.item];
    const price = restockCostFor(level, action.item);
    if (state.money >= price && totalStock(state.inventory) + amount <= state.shelfSpace) {
      state.money -= price;
      state.inventory[action.item] += amount;
      return true;
    }
    return false;
  }

  if (action.type === "change_price") {
    // The legacy engine only used the sign of delta: every item moves by $1.
    const next = state.prices[action.item] + (action.delta < 0 ? -PRICE_STEP : PRICE_STEP);
    if (next >= BASE_COSTS[action.item] && next <= 999) {
      state.prices[action.item] = next;
      return true;
    }
    return false;
  }

  if (action.type === "upgrade_shelf") {
    const cost = shelfUpgradeCost(level);
    if (state.money >= cost) {
      state.money -= cost;
      state.shelfSpace += 50;
      return true;
    }
    return false;
  }

  if (action.type === "upgrade_marketing") {
    const cost = marketingUpgradeCost(level);
    if (state.money >= cost) {
      state.money -= cost;
      state.marketingLevel += 1;
      return true;
    }
    return false;
  }

  return false;
}

/**
 * Advances the shop by one tick (mutating `state`): clock/day rollover with
 * rent, customer spawning, shopping and the win/lose checks.
 */
export function stepSimulation(
  state: SupermarketState,
  level: SupermarketLevel,
  rng: () => number,
): GameResult {
  if (state.result) return state.result;

  state.time += TIME_PER_TICK;
  if (state.time >= DAY_LENGTH) {
    state.time = 0;
    state.day += 1;
    state.money -= level.rent;
    if (state.day > level.dayLimit) {
      state.result = "lost";
      return state.result;
    }
  }

  const marketing = state.marketingLevel || 1;
  const spawnChance = (Math.max(0, state.reputation) / 100) * marketing * 0.25 * level.modifiers.spawnMul;
  if (rng() < spawnChance && state.customers.length < MAX_CUSTOMERS) {
    state.customers.push({
      id: state.nextCustomerId,
      x: 100 + rng() * 760,
      y: 500,
      targetItem: pickDemandItem(level, rng),
      state: "walking",
      timer: 0,
    });
    state.nextCustomerId += 1;
  }

  const repLossBase = 0.6 + level.ai.aggression * 0.8;
  for (const customer of state.customers) {
    if (customer.state === "walking") {
      const targetX = SHELF_X[customer.targetItem];
      const dx = targetX - customer.x;
      const dy = 150 - customer.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      if (dist < 5) {
        customer.state = "buying";
        customer.timer = 15;
      } else {
        customer.x += (dx / dist) * 4;
        customer.y += (dy / dist) * 4;
      }
    } else if (customer.state === "buying") {
      customer.timer -= 1;
      if (customer.timer <= 0) {
        if (state.inventory[customer.targetItem] > 0) {
          if (state.prices[customer.targetItem] <= maxPriceFor(level, customer.targetItem)) {
            const income = saleValueFor(level, state, customer.targetItem);
            state.money += income;
            state.gross += income;
            state.inventory[customer.targetItem] -= 1;
            state.reputation = Math.min(100, state.reputation + 1);
            state.served += 1;
            state.customersServed += 1;
            customer.state = "happy";
          } else {
            state.reputation = Math.max(0, state.reputation - Math.round(3 * repLossBase));
            customer.state = "angry";
          }
        } else {
          state.reputation = Math.max(0, state.reputation - Math.round(2 * repLossBase));
          customer.state = "angry";
        }
        customer.timer = 40;
      }
    } else if (customer.state === "happy" || customer.state === "angry") {
      customer.timer -= 1;
      if (customer.timer <= 0) customer.state = "leaving";
    } else if (customer.state === "leaving") {
      customer.y += 3;
      if (customer.y > 580) customer.remove = true;
    }
  }
  state.customers = state.customers.filter((customer) => !customer.remove);

  if (state.money >= level.targetMoney) state.result = "won";
  return state.result;
}

/* --------------------- reference bot (fairness of targets) --------------------- */

function botRestock(state: SupermarketState, level: SupermarketLevel): void {
  const weights = demandWeights(level);
  const totalWeight = ITEM_IDS.reduce((sum, id) => sum + weights[id], 0);
  let best: { item: ItemId; score: number } | null = null;
  for (const item of ITEM_IDS) {
    const share = weights[item] / totalWeight;
    const desired = item === "electronics" ? 3 : 9;
    const shortage = desired - state.inventory[item];
    if (shortage <= 0) continue;
    const unitMargin = Math.max(
      0.5,
      saleValueFor(level, state, item) - restockCostFor(level, item) / RESTOCK[item].amount,
    );
    const score = shortage * (0.5 + share) * unitMargin;
    if (!best || score > best.score) best = { item, score };
  }
  if (!best) return;
  let total = totalStock(state.inventory);
  if (total + RESTOCK[best.item].amount > state.shelfSpace) {
    if (state.money >= shelfUpgradeCost(level) + 40) {
      applyActionToState(state, level, { type: "upgrade_shelf" });
      total = totalStock(state.inventory);
    } else {
      return;
    }
  }
  if (
    state.money >= restockCostFor(level, best.item) &&
    total + RESTOCK[best.item].amount <= state.shelfSpace
  ) {
    applyActionToState(state, level, { type: "restock", item: best.item });
  }
}

function botAct(state: SupermarketState, level: SupermarketLevel, tick: number): void {
  if (tick < ITEM_IDS.length) {
    const item = ITEM_IDS[tick];
    if (item) state.prices[item] = maxPriceFor(level, item);
    return;
  }
  botRestock(state, level);
  if (state.money > 150) {
    for (const item of ITEM_IDS) {
      const total = totalStock(state.inventory);
      const low = item === "electronics" ? 1 : 4;
      if (
        state.inventory[item] <= low &&
        total + RESTOCK[item].amount <= state.shelfSpace &&
        state.money >= restockCostFor(level, item) + 60
      ) {
        applyActionToState(state, level, { type: "restock", item });
        break;
      }
    }
  }
}

export interface ReferenceOptions {
  /** Ignore the money target so the run reports the peak instead of stopping. */
  ignoreTarget?: boolean;
}

/** Legacy balance probe: plays the level with a simple bot for `dayLimit` days. */
export function simulateReferenceBot(
  level: SupermarketLevel,
  seed = 1,
  options: ReferenceOptions = {},
): ReferenceRun {
  const def = options.ignoreTarget ? { ...level, targetMoney: Number.POSITIVE_INFINITY } : level;
  const state = createCampaignState(def);
  const rng = mulberry32((seed * 2654435761) >>> 0);
  let maxMoney = state.money;
  const ticks = level.dayLimit * TICKS_PER_DAY;
  for (let tick = 0; tick < ticks && !state.result; tick += 1) {
    botAct(state, def, tick);
    stepSimulation(state, def, rng);
    maxMoney = Math.max(maxMoney, state.money);
  }
  return { maxMoney, money: state.money, served: state.served, day: state.day, result: state.result, state };
}

/** Rough profit estimate used to cap endless targets (legacy estimateMoney). */
export function estimateMoney(level: SupermarketLevel): number {
  const weights = demandWeights(level);
  const totalWeight = ITEM_IDS.reduce((sum, id) => sum + weights[id], 0);
  let avgSale = 0;
  let avgCost = 0;
  for (const item of ITEM_IDS) {
    const share = weights[item] / totalWeight;
    avgSale += share * Math.max(BASE_COSTS[item], maxPriceFor(level, item)) * level.modifiers.incomeMul;
    avgCost += share * (restockCostFor(level, item) / RESTOCK[item].amount);
  }
  const net = Math.max(0.5, avgSale - avgCost);
  const spawn = 0.7 * level.marketingLevel * 0.25 * level.modifiers.spawnMul;
  const cycleTicks = 288;
  const customers = Math.min(MAX_CUSTOMERS, spawn * cycleTicks);
  const ticks = level.dayLimit * TICKS_PER_DAY;
  const profit = (customers / cycleTicks) * ticks * net - level.dayLimit * level.rent;
  return level.startMoney + Math.max(0, profit);
}

/* ------------------------------ level validation ------------------------------ */

/** Structural problems with one level; empty when the level is coherent. */
export function validateSupermarketLevel(level: SupermarketLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push(`Level id ${level.id} must be a positive integer.`);
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= 0) {
    problems.push(`Target money ${level.targetMoney} must be positive.`);
  }
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push(`Start money ${level.startMoney} must be >= 0.`);
  }
  if (!Number.isInteger(level.dayLimit) || level.dayLimit < 1 || level.dayLimit > 60) {
    problems.push(`Day limit ${level.dayLimit} must be an integer between 1 and 60.`);
  }
  if (!Number.isFinite(level.rent) || level.rent < 0) problems.push(`Rent ${level.rent} must be >= 0.`);
  if (!Number.isInteger(level.shelfSpace) || level.shelfSpace < 10) {
    problems.push(`Shelf space ${level.shelfSpace} must be an integer >= 10.`);
  }
  if (!Number.isInteger(level.marketingLevel) || level.marketingLevel < 1) {
    problems.push(`Marketing level ${level.marketingLevel} must be a positive integer.`);
  }
  if (!Number.isFinite(level.startRep) || level.startRep < 0 || level.startRep > 100) {
    problems.push(`Start reputation ${level.startRep} must be 0-100.`);
  }
  for (const item of ITEM_IDS) {
    const stock = level.startStock[item];
    if (!Number.isInteger(stock) || stock < 0) problems.push(`Start stock for ${item} must be a non-negative integer.`);
  }
  if (totalStock(level.startStock) > level.shelfSpace) {
    problems.push(`Start stock ${totalStock(level.startStock)} exceeds shelf space ${level.shelfSpace}.`);
  }
  const { incomeMul, costMul, spawnMul, eventBias } = level.modifiers;
  if (!(incomeMul > 0 && incomeMul <= 3)) problems.push(`incomeMul ${incomeMul} must be (0, 3].`);
  if (!(costMul > 0 && costMul <= 3)) problems.push(`costMul ${costMul} must be (0, 3].`);
  if (!(spawnMul > 0 && spawnMul <= 3)) problems.push(`spawnMul ${spawnMul} must be (0, 3].`);
  if (!Number.isFinite(eventBias) || eventBias < -1 || eventBias > 1) problems.push(`eventBias ${eventBias} must be -1..1.`);
  if (!(level.ai.skill >= 0 && level.ai.skill <= 1)) problems.push(`AI skill ${level.ai.skill} must be 0..1.`);
  if (!(level.ai.aggression >= 0 && level.ai.aggression <= 1)) {
    problems.push(`AI aggression ${level.ai.aggression} must be 0..1.`);
  }
  return problems;
}

/**
 * A level counts as solvable when the reference bot reaches its money target
 * on every probe seed. The legacy table was authored against the same bot
 * (targets sit well below its p10), so this catches impossible targets without
 * pretending a human cannot do better.
 */
export function isLevelSolvable(level: SupermarketLevel, seeds: readonly number[] = [1, 2, 3]): boolean {
  if (validateSupermarketLevel(level).length > 0) return false;
  return seeds.every((seed) => simulateReferenceBot(level, seed).maxMoney >= level.targetMoney);
}

export function formatMoney(value: number): string {
  return `$${Math.round(Number(value) || 0).toLocaleString("en-US")}`;
}
