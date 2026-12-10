/*
 * Pure Truck Empire Tycoon rules, fleet economy and campaign helpers, ported
 * from Gaming/truck-empire-tycoon.js. No Phaser, no DOM: the scene renders a
 * TruckEmpireState, the campaign validator runs the reference fleet policy
 * headlessly and the unit tests drive applyAction.
 *
 * Economy: trucks run routes between five cities. A route pays its payout
 * (scaled by the level market modifiers) once a truck has accumulated 100
 * delivery progress. Higher truck levels deliver faster. Money buys trucks and
 * truck upgrades; the level is won when money reaches the target before the
 * day limit runs out.
 */

export const MAX_PREDEFINED = 100;
export const ENDLESS_CAP = 9999;
/** Legacy reference-bot fleet cap (also the depot panel capacity). */
export const FLEET_CAP = 20;
export const MIN_DAYS_PER_LEVEL = 2;
export const MAX_DAYS_PER_LEVEL = 60;

/* -------------------------------- the map --------------------------------- */

export interface City {
  x: number;
  y: number;
  name: string;
}

/** Ported verbatim from the legacy CITIES table. */
export const CITIES = {
  jakarta: { x: 200, y: 400, name: "Jakarta" },
  bandung: { x: 350, y: 300, name: "Bandung" },
  semarang: { x: 500, y: 250, name: "Semarang" },
  surabaya: { x: 700, y: 350, name: "Surabaya" },
  malang: { x: 750, y: 450, name: "Malang" },
} as const;

export type CityId = keyof typeof CITIES;

export interface Route {
  id: string;
  name: string;
  from: CityId;
  to: CityId;
  payout: number;
  duration: number;
  requiredLevel: number;
}

/** Ported verbatim from the legacy ROUTES table. */
export const ROUTES: readonly Route[] = [
  { id: "r1", name: "Jakarta - Bandung", from: "jakarta", to: "bandung", payout: 300, duration: 2, requiredLevel: 1 },
  { id: "r2", name: "Surabaya - Malang", from: "surabaya", to: "malang", payout: 250, duration: 1, requiredLevel: 1 },
  { id: "r3", name: "Jakarta - Semarang", from: "jakarta", to: "semarang", payout: 800, duration: 4, requiredLevel: 2 },
  { id: "r4", name: "Bandung - Semarang", from: "bandung", to: "semarang", payout: 500, duration: 3, requiredLevel: 1 },
  { id: "r5", name: "Semarang - Surabaya", from: "semarang", to: "surabaya", payout: 600, duration: 3, requiredLevel: 2 },
];

/* ------------------------------- level data ------------------------------- */

export interface LevelModifiers {
  incomeMul: number;
  costMul: number;
  /** One market multiplier per route, in ROUTES order. */
  routeMul: number[];
}

/** Plain, serialisable campaign level (legacy normalized LEVELS entry). */
export interface TruckEmpireLevel {
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  /** Hard deadline in days (the game is turn/day based). */
  dayLimit: number;
  /** Starting truck levels, one entry per truck. */
  startTrucks: number[];
  modifiers: LevelModifiers;
  note: string;
  endless: boolean;
}

/** Loose shape accepted by normalizeLevel (legacy LEVELS rows). */
export interface RawTruckEmpireLevel {
  id?: number;
  name?: string;
  startMoney?: number;
  targetMoney?: number;
  dayLimit?: number;
  startTrucks?: number[];
  modifiers?: {
    incomeMul?: number;
    costMul?: number;
    routeMul?: number[];
  };
  note?: string;
  endless?: boolean;
}

export type TruckStatus = "idle" | "delivering";

export interface Truck {
  id: number;
  name: string;
  level: number;
  status: TruckStatus;
  routeId: string | null;
  progress: number;
}

export interface TruckEmpireState {
  money: number;
  day: number;
  message: string;
  messageTimer: number;
  trucks: Truck[];
}

export type TruckAction =
  | { type: "buy-truck" }
  | { type: "next-day" }
  | { type: "assign"; routeId: string }
  | { type: "upgrade"; truckId: number };

export interface ActionOutcome {
  ok: boolean;
  message: string;
}

export type LevelEnd = "win" | "lose" | null;

/* --------------------------------- helpers -------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round50(value: number): number {
  return Math.max(50, Math.floor(value / 50) * 50);
}

/** Legacy normalizeLevel: clamps every level field into the playable range. */
export function normalizeLevel(def: RawTruckEmpireLevel | null | undefined, n = 1): TruckEmpireLevel {
  const d = def ?? {};
  const mods = d.modifiers ?? {};
  const rawRoutes = Array.isArray(mods.routeMul) ? mods.routeMul : [];
  const routeMul = ROUTES.map((_, index) => clamp(Number(rawRoutes[index]) || 1, 0.5, 5));
  const trucks = (Array.isArray(d.startTrucks) && d.startTrucks.length ? d.startTrucks : [1])
    .slice(0, 6)
    .map((value) => clamp(Math.floor(Number(value) || 1), 1, 20));
  return {
    id: Math.max(1, Math.floor(Number(d.id) || n || 1)),
    name: String(d.name || `Level ${n}`),
    startMoney: Math.max(0, Math.round(Number(d.startMoney) || 1000)),
    targetMoney: Math.max(0, Math.round(Number(d.targetMoney) || 2000)),
    dayLimit: clamp(
      Math.floor(Number(d.dayLimit) || 8),
      MIN_DAYS_PER_LEVEL,
      MAX_DAYS_PER_LEVEL,
    ),
    startTrucks: trucks,
    modifiers: {
      incomeMul: clamp(Number(mods.incomeMul) || 1, 0.5, 5),
      costMul: clamp(Number(mods.costMul) || 1, 0.5, 5),
      routeMul,
    },
    note: String(d.note || ""),
    endless: Boolean(d.endless),
  };
}

/* ----------------------------- fleet economy ------------------------------ */

/** Progress per day: shorter routes and higher truck levels deliver faster. */
export function deliveryStep(route: Route, truckLevel: number): number {
  return (100 / route.duration) * (1 + (Math.max(1, truckLevel) - 1) * 0.25);
}

/** Route payout after the level's market modifiers. */
export function payoutOf(route: Route, routeIndex: number, level: TruckEmpireLevel | null): number {
  const mods = level ? level.modifiers : null;
  const mul = mods ? (mods.routeMul[routeIndex] || 1) * mods.incomeMul : 1;
  return Math.max(1, Math.round(route.payout * mul));
}

/** Price of a new level-1 truck. */
export function truckPrice(level: TruckEmpireLevel | null): number {
  return Math.max(1, Math.round(500 * (level ? level.modifiers.costMul : 1)));
}

/** Price of upgrading a truck from `truckLevel` to the next level. */
export function upgradePrice(truckLevel: number, level: TruckEmpireLevel | null): number {
  return Math.max(1, Math.round(200 * truckLevel * (level ? level.modifiers.costMul : 1)));
}

export function daysToComplete(route: Route, truckLevel: number): number {
  return Math.max(1, Math.ceil(100 / deliveryStep(route, truckLevel) - 1e-9));
}

/* Hash deterministik dari nomor level (pengganti RNG stateful). */
export function levelHash(n: number, salt: number): number {
  let t = (Math.imul(n, 2654435761) + Math.imul(salt + 1, 0x9e3779b9)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* -------------------------- reference fleet policy ------------------------ */

interface ReferenceTruck {
  level: number;
  routeId: number | null;
  progress: number;
}

interface ReferenceRun {
  money: number;
  targetDay: number;
}

/**
 * Simulasi ekonomi referensi (legacy referenceMoney): a greedy bot that
 * invests while the projected profit is positive and assigns each idle truck
 * to its most valuable route. Used to price endless levels and to prove every
 * campaign target is reachable within the day limit.
 */
function referenceRun(level: TruckEmpireLevel): ReferenceRun {
  const memo = new Map<string, number>();
  const value = (truckLevel: number, left: number): number => {
    if (left <= 0) return 0;
    const key = `${truckLevel}:${left}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    let best = 0;
    ROUTES.forEach((route, index) => {
      if (route.requiredLevel > truckLevel) return;
      const need = daysToComplete(route, truckLevel);
      if (need > left) return;
      const payout = payoutOf(route, index, level) + value(truckLevel, left - need);
      if (payout > best) best = payout;
    });
    memo.set(key, best);
    return best;
  };

  const buyCost = truckPrice(level);
  let money = level.startMoney;
  let targetDay = 0;
  const trucks: ReferenceTruck[] = level.startTrucks.map((lvl) => ({
    level: lvl,
    routeId: null,
    progress: 0,
  }));

  for (let day = 1; day < level.dayLimit; day += 1) {
    const left = level.dayLimit - day;
    for (;;) {
      let bestProfit = 0;
      let action: { type: "buy" } | { type: "up"; idx: number } | null = null;
      if (trucks.length < FLEET_CAP && money >= buyCost) {
        const profit = value(1, left) - buyCost;
        if (profit > bestProfit) {
          bestProfit = profit;
          action = { type: "buy" };
        }
      }
      for (let idx = 0; idx < trucks.length; idx += 1) {
        const truck = trucks[idx];
        if (!truck || truck.routeId !== null) continue;
        const cost = upgradePrice(truck.level, level);
        if (money < cost) continue;
        const profit = value(truck.level + 1, left) - value(truck.level, left) - cost;
        if (profit > bestProfit) {
          bestProfit = profit;
          action = { type: "up", idx };
        }
      }
      if (!action) break;
      if (action.type === "buy") {
        money -= buyCost;
        trucks.push({ level: 1, routeId: null, progress: 0 });
      } else {
        const truck = trucks[action.idx];
        if (!truck) break;
        money -= upgradePrice(truck.level, level);
        truck.level += 1;
      }
    }

    for (const truck of trucks) {
      if (truck.routeId !== null) continue;
      let bestIdx = -1;
      let bestVal = 0;
      ROUTES.forEach((route, index) => {
        if (route.requiredLevel > truck.level) return;
        const need = daysToComplete(route, truck.level);
        if (need > left) return;
        const val = payoutOf(route, index, level) + value(truck.level, left - need);
        if (val > bestVal) {
          bestVal = val;
          bestIdx = index;
        }
      });
      if (bestIdx >= 0) {
        truck.routeId = bestIdx;
        truck.progress = 0;
      }
    }

    for (const truck of trucks) {
      if (truck.routeId === null) continue;
      const route = ROUTES[truck.routeId];
      if (!route) continue;
      truck.progress += deliveryStep(route, truck.level);
      if (truck.progress >= 100 - 1e-9) {
        money += payoutOf(route, truck.routeId, level);
        truck.routeId = null;
        truck.progress = 0;
      }
    }

    if (!targetDay && money >= level.targetMoney) targetDay = day;
  }

  return { money, targetDay };
}

/** Final money of the reference fleet policy (legacy referenceMoney). */
export function referenceMoney(level: TruckEmpireLevel): number {
  return referenceRun(level).money;
}

export interface ReferenceResult {
  levelNum: number;
  money: number;
  won: boolean;
  targetDay: number;
  daysPlayed: number;
}

/** Reference policy summary used by the level validator and tests. */
export function runReferenceBot(level: TruckEmpireLevel): ReferenceResult {
  const run = referenceRun(level);
  return {
    levelNum: level.id,
    money: run.money,
    won: run.money >= level.targetMoney,
    targetDay: run.targetDay,
    daysPlayed: level.dayLimit - 1,
  };
}

export function isLevelSolvable(level: TruckEmpireLevel): boolean {
  return referenceMoney(level) >= level.targetMoney;
}

/* ------------------------------- level state ------------------------------ */

/** Legacy makeLevelState: fresh money, day 1 and the starting fleet. */
export function createInitialState(level: TruckEmpireLevel): TruckEmpireState {
  return {
    money: level.startMoney,
    day: 1,
    message: `Level ${level.id}: ${level.name}`,
    messageTimer: 3,
    trucks: level.startTrucks.map((lvl, index) => ({
      id: index + 1,
      name: `Truk #${index + 1}`,
      level: lvl,
      status: "idle",
      routeId: null,
      progress: 0,
    })),
  };
}

function nextTruckId(state: TruckEmpireState): number {
  return state.trucks.length > 0 ? Math.max(...state.trucks.map((truck) => truck.id)) + 1 : 1;
}

/** Adds a fresh level-1 idle truck (used by the buy action and the cheat). */
export function grantTruck(state: TruckEmpireState): Truck {
  const id = nextTruckId(state);
  const truck: Truck = {
    id,
    name: `Truk #${id}`,
    level: 1,
    status: "idle",
    routeId: null,
    progress: 0,
  };
  state.trucks.push(truck);
  return truck;
}

/**
 * Legacy applyAction: buy-truck, next-day, assign and upgrade. Mutates state
 * and reports what happened; the caller decides whether the level ended.
 */
export function applyAction(
  state: TruckEmpireState,
  level: TruckEmpireLevel,
  action: TruckAction,
): ActionOutcome {
  switch (action.type) {
    case "buy-truck": {
      const cost = truckPrice(level);
      if (state.money >= cost) {
        state.money -= cost;
        grantTruck(state);
        state.message = "Truk baru berhasil dibeli!";
        state.messageTimer = 2;
        return { ok: true, message: state.message };
      }
      state.message = "Uang tidak cukup untuk membeli truk!";
      state.messageTimer = 2;
      return { ok: false, message: state.message };
    }

    case "next-day": {
      state.day += 1;
      state.messageTimer = Math.max(0, state.messageTimer - 1);
      if (state.messageTimer <= 0) state.message = "";

      for (const truck of state.trucks) {
        if (truck.status !== "delivering" || !truck.routeId) continue;
        const routeIndex = ROUTES.findIndex((route) => route.id === truck.routeId);
        const route = ROUTES[routeIndex];
        if (!route) continue;
        // Truk level tinggi bergerak lebih cepat.
        truck.progress += deliveryStep(route, truck.level);
        if (truck.progress >= 100 - 1e-9) {
          const pay = payoutOf(route, routeIndex, level);
          truck.status = "idle";
          state.money += pay;
          truck.routeId = null;
          truck.progress = 0;
          state.message = `Truk #${truck.id} selesai mengirim! +${formatMoney(pay)}`;
          state.messageTimer = 2;
        }
      }
      return { ok: true, message: state.message };
    }

    case "assign": {
      const route = ROUTES.find((entry) => entry.id === action.routeId);
      if (!route) return { ok: false, message: "" };
      const idleTruck = state.trucks.find(
        (truck) => truck.status === "idle" && truck.level >= route.requiredLevel,
      );
      if (idleTruck) {
        idleTruck.status = "delivering";
        idleTruck.routeId = action.routeId;
        idleTruck.progress = 0;
        state.message = `Truk #${idleTruck.id} ditugaskan ke ${route.name}`;
        state.messageTimer = 2;
        return { ok: true, message: state.message };
      }
      state.message = "Tidak ada truk idle yang memenuhi syarat level!";
      state.messageTimer = 2;
      return { ok: false, message: state.message };
    }

    case "upgrade": {
      const truck = state.trucks.find((entry) => entry.id === action.truckId);
      if (!truck || truck.status !== "idle") return { ok: false, message: "" };
      const cost = upgradePrice(truck.level, level);
      if (state.money >= cost) {
        state.money -= cost;
        truck.level += 1;
        state.message = `Truk #${truck.id} ditingkatkan ke Level ${truck.level}!`;
        state.messageTimer = 2;
        return { ok: true, message: state.message };
      }
      state.message = "Uang tidak cukup untuk upgrade!";
      state.messageTimer = 2;
      return { ok: false, message: state.message };
    }

    default:
      return { ok: false, message: "" };
  }
}

/** Legacy checkEnd: the money target wins, the day limit loses. */
export function checkEnd(state: TruckEmpireState, level: TruckEmpireLevel): LevelEnd {
  if (state.money >= level.targetMoney) return "win";
  if (state.day >= level.dayLimit) return "lose";
  return null;
}

/* ------------------------------ formatting -------------------------------- */

/** Legacy moneyText: "$1.234" (dot thousands, rounded, never negative). */
export function formatMoney(value: number): string {
  return `$${String(Math.max(0, Math.round(Number(value) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** Legacy HUD level label: "12/100" for the campaign, "112+" past 100. */
export function levelLabel(levelNum: number): string {
  const n = Math.max(1, Math.min(ENDLESS_CAP, Math.floor(Number(levelNum) || 1)));
  return n <= MAX_PREDEFINED ? `${n}/${MAX_PREDEFINED}` : `${n}+`;
}

/* ------------------------------- validation ------------------------------- */

/** Structural problems with one level definition (empty = valid). */
export function validateLevel(level: TruckEmpireLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1 || level.id > ENDLESS_CAP) {
    problems.push(`Level id is invalid: ${level.id}.`);
  }
  if (!level.name.trim()) problems.push(`Level ${level.id} has no name.`);
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push(`Level ${level.id} start money must be >= 0.`);
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= level.startMoney) {
    problems.push(`Level ${level.id} target money must be above the start money.`);
  }
  if (
    !Number.isInteger(level.dayLimit) ||
    level.dayLimit < MIN_DAYS_PER_LEVEL ||
    level.dayLimit > MAX_DAYS_PER_LEVEL
  ) {
    problems.push(`Level ${level.id} day limit is out of range: ${level.dayLimit}.`);
  }
  if (level.startTrucks.length < 1 || level.startTrucks.length > 6) {
    problems.push(`Level ${level.id} must start with 1-6 trucks.`);
  }
  for (const truckLevel of level.startTrucks) {
    if (!Number.isInteger(truckLevel) || truckLevel < 1 || truckLevel > 20) {
      problems.push(`Level ${level.id} has an invalid starting truck level: ${truckLevel}.`);
    }
  }
  const mods = level.modifiers;
  if (!(mods.incomeMul >= 0.5 && mods.incomeMul <= 5)) {
    problems.push(`Level ${level.id} income multiplier is out of range: ${mods.incomeMul}.`);
  }
  if (!(mods.costMul >= 0.5 && mods.costMul <= 5)) {
    problems.push(`Level ${level.id} cost multiplier is out of range: ${mods.costMul}.`);
  }
  if (mods.routeMul.length !== ROUTES.length) {
    problems.push(`Level ${level.id} must define ${ROUTES.length} route multipliers.`);
  }
  for (const [index, mul] of mods.routeMul.entries()) {
    if (!(mul >= 0.5 && mul <= 5)) {
      problems.push(`Level ${level.id} route ${index} multiplier is out of range: ${mul}.`);
    }
  }
  return problems;
}
