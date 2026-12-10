/*
 * Pure Mini City Builder rules: the 9x9 grid, the building catalogue, the
 * economy and population simulation, the greedy planner used for map
 * selection and hints, and the deterministic endless generator.
 *
 * Ported from Gaming/mini-city-builder.js. No Phaser, no DOM: the scene,
 * the level validator and the unit tests all share this module.
 */

export const GRID = 9;
export const DEFAULT_TARGET = 150;
export const DEFAULT_ROUNDS = 48;
export const DEFAULT_STRIKES = 3;
export const START_MONEY = 140;
export const START_POP = 6;
export const MIN_FRONTAGE = 34;

export type BuildingType =
  | "road"
  | "house"
  | "apartment"
  | "shop"
  | "office"
  | "factory"
  | "park"
  | "landmark";

export type CellKind = BuildingType | "water";
export type Cell = CellKind | null;
export type Grid = Cell[][];

export type CheatId = "money" | "fill" | "happy" | "free" | "upkeep" | "win";
export type CityEventType = "grant" | "tax" | "pop_boom" | "pop_drop";

export interface CityEvent {
  atRound: number;
  type: CityEventType;
  amount: number;
  text: string;
}

/** One campaign scenario. Plain serialisable data. */
export interface CityLevel {
  name: string;
  targetPop: number;
  rounds: number;
  strikes: number;
  startMoney: number;
  startPop: number;
  mapSeed: number;
  events: CityEvent[];
}

export interface BuildingSpec {
  label: string;
  cost: number;
  upkeep: number;
  income: number;
  cap: number;
  jobs: number;
  happy: number;
}

export const BUILDINGS: Record<BuildingType, BuildingSpec> = {
  road: { label: "Road", cost: 5, upkeep: 0, income: 0, cap: 0, jobs: 0, happy: 0 },
  house: { label: "House", cost: 20, upkeep: 0, income: 0, cap: 12, jobs: 0, happy: 0 },
  apartment: { label: "Apartment", cost: 40, upkeep: 1, income: 0, cap: 32, jobs: 0, happy: 0 },
  shop: { label: "Shop", cost: 25, upkeep: 1, income: 7, cap: 0, jobs: 6, happy: 0 },
  office: { label: "Office", cost: 55, upkeep: 1, income: 10, cap: 0, jobs: 8, happy: 1 },
  factory: { label: "Factory", cost: 60, upkeep: 2, income: 14, cap: 0, jobs: 10, happy: -8 },
  park: { label: "Park", cost: 15, upkeep: 0, income: 0, cap: 0, jobs: 0, happy: 6 },
  landmark: { label: "Landmark", cost: 90, upkeep: 2, income: 2, cap: 0, jobs: 0, happy: 14 },
};

/** Legacy palette order (also the 1-8 hotkeys). */
export const BUILDING_TYPES: readonly BuildingType[] = [
  "road",
  "house",
  "apartment",
  "shop",
  "office",
  "factory",
  "park",
  "landmark",
];

export type ZoneKey = "R" | "C" | "I" | "O";

export interface ZoneSpec {
  key: ZoneKey;
  label: string;
  color: string;
}

export const ZONES: readonly ZoneSpec[] = [
  { key: "R", label: "Residential", color: "#3b82f6" },
  { key: "C", label: "Commercial", color: "#10b981" },
  { key: "I", label: "Industrial", color: "#f59e0b" },
  { key: "O", label: "Office", color: "#8b5cf6" },
];

export interface CityState {
  grid: Grid;
  money: number;
  pop: number;
  happy: number;
  strikes: number;
  cheatHappy: boolean;
  cheatFree: boolean;
  cheatUpkeep: boolean;
}

export type Counts = Record<BuildingType, number>;

export interface Demand {
  R: number;
  C: number;
  I: number;
  O: number;
  jobs: number;
}

export interface Economy {
  counts: Counts;
  demand: Demand;
  happy: number;
  income: number;
  upkeep: number;
}

export type PlaceReason = "bad" | "water" | "occupied" | "money" | "road" | "";

export interface PlaceCheck {
  ok: boolean;
  reason: PlaceReason;
}

export type GreedyAction =
  | { t: "build"; b: BuildingType; x: number; y: number }
  | { t: "demolish"; x: number; y: number }
  | { t: "pass" };

export interface GeneratedBase {
  base: Grid;
  seed: number;
}

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export function inGrid(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < GRID && y < GRID;
}

export function emptyGrid(): Grid {
  return Array.from({ length: GRID }, () => Array.from({ length: GRID }, () => null as Cell));
}

function setCell(grid: Grid, x: number, y: number, value: Cell): void {
  const row = grid[y];
  if (row) row[x] = value;
}

export function cellAt(grid: Grid, x: number, y: number): Cell {
  return grid[y]?.[x] ?? null;
}

export function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => row.slice());
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- map layout ------------------------------- */

/** Legacy random map: two cross streets, a side lane and a few water blobs. */
export function makeMap(seed: number): Grid {
  const rnd = mulberry32(seed);
  const base = emptyGrid();
  const r1 = 1 + Math.floor(rnd() * 3);
  const r2 = 5 + Math.floor(rnd() * 3);
  for (let x = 0; x < GRID; x += 1) {
    setCell(base, x, r1, "road");
    setCell(base, x, r2, "road");
  }
  for (const c of [1 + Math.floor(rnd() * 3), 5 + Math.floor(rnd() * 3)]) {
    for (let y = r1 + 1; y < r2; y += 1) setCell(base, c, y, "road");
  }
  const bx = Math.floor(rnd() * GRID);
  const up = rnd() < 0.5;
  const len = 1 + Math.floor(rnd() * 2);
  const anchor = up ? r1 : r2;
  for (let k = 1; k <= len; k += 1) {
    const y = up ? anchor - k : anchor + k;
    if (inGrid(bx, y) && cellAt(base, bx, y) === null) setCell(base, bx, y, "road");
  }
  const blobs = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < blobs; i += 1) {
    let sx = -1;
    let sy = -1;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const xx = Math.floor(rnd() * GRID);
      const yy = Math.floor(rnd() * GRID);
      if (cellAt(base, xx, yy) === null) {
        sx = xx;
        sy = yy;
        break;
      }
    }
    if (sx < 0) continue;
    const size = 2 + Math.floor(rnd() * 3);
    const cells: Array<[number, number]> = [[sx, sy]];
    setCell(base, sx, sy, "water");
    while (cells.length < size) {
      const pick = cells[Math.floor(rnd() * cells.length)];
      if (!pick) break;
      const [cx, cy] = pick;
      const dir = DIRS[Math.floor(rnd() * 4)] ?? DIRS[0];
      const [dx, dy] = dir ?? [0, 1];
      const nx = cx + dx;
      const ny = cy + dy;
      if (inGrid(nx, ny) && cellAt(base, nx, ny) === null) {
        setCell(base, nx, ny, "water");
        cells.push([nx, ny]);
      } else break;
    }
  }
  return base;
}

/** Guaranteed-open fallback layout used when no seed proves winnable. */
export function fallbackMap(): Grid {
  const base = emptyGrid();
  for (let x = 0; x < GRID; x += 1) {
    setCell(base, x, 2, "road");
    setCell(base, x, 6, "road");
  }
  for (let y = 3; y < 6; y += 1) {
    setCell(base, 2, y, "road");
    setCell(base, 6, y, "road");
  }
  return base;
}

/* -------------------------------- city rules ------------------------------- */

export function roadAdj(grid: Grid, x: number, y: number): boolean {
  return DIRS.some(
    ([dx, dy]) => inGrid(x + dx, y + dy) && cellAt(grid, x + dx, y + dy) === "road",
  );
}

export function frontageCells(grid: Grid): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (cellAt(grid, x, y) === null && roadAdj(grid, x, y)) out.push([x, y]);
    }
  }
  return out;
}

export function counts(grid: Grid): Counts {
  const result = {} as Counts;
  for (const type of BUILDING_TYPES) result[type] = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell && cell !== "water") result[cell] += 1;
    }
  }
  return result;
}

export function capacityOf(c: Counts): number {
  return c.house * BUILDINGS.house.cap + c.apartment * BUILDINGS.apartment.cap;
}

export function demands(c: Counts, pop: number): Demand {
  const jobs = c.shop * BUILDINGS.shop.jobs + c.office * BUILDINGS.office.jobs + c.factory * BUILDINGS.factory.jobs;
  return {
    R: clamp(Math.round(55 + (jobs * 1.8 - pop) * 1.1), 0, 100),
    C: clamp(Math.round(30 + (pop - c.shop * 14) * 2.4), 0, 100),
    I: clamp(Math.round(45 + (pop * 0.5 - c.factory * 16) * 1.8), 0, 100),
    O: clamp(Math.round(8 + (pop - 55) * 2.0 - c.office * 12), 0, 100),
    jobs,
  };
}

export function economy(city: CityState): Economy {
  const c = counts(city.grid);
  const happy = city.cheatHappy
    ? 100
    : clamp(
        50 +
          c.park * BUILDINGS.park.happy +
          c.landmark * BUILDINGS.landmark.happy +
          c.office * 1 -
          c.factory * 8,
        0,
        100,
      );
  const d = demands(c, city.pop);
  const wf = d.jobs > 0 ? clamp((city.pop * 0.6) / d.jobs, 0.5, 1) : 1;
  let income = 0;
  income += c.shop * BUILDINGS.shop.income * (0.5 + d.C / 200) * wf;
  income += c.office * BUILDINGS.office.income * (0.5 + d.O / 200) * wf;
  income += c.factory * BUILDINGS.factory.income * (0.5 + d.I / 200) * wf;
  income += c.landmark * BUILDINGS.landmark.income;
  let upkeep = 0;
  for (const type of BUILDING_TYPES) upkeep += c[type] * BUILDINGS[type].upkeep;
  if (city.cheatUpkeep) upkeep = 0;
  return { counts: c, demand: d, happy, income: Math.round(income), upkeep };
}

/** One round of taxes and population growth; mutates the city. */
export function tickCity(city: CityState): void {
  const e = economy(city);
  city.happy = e.happy;
  city.money += e.income - e.upkeep;
  if (city.money < 0) {
    city.strikes += 1;
    city.money = 0;
  }
  const cap = capacityOf(e.counts);
  const target = cap * (0.45 + (0.55 * e.happy) / 100);
  const gap = target - city.pop;
  if (gap > 0) {
    city.pop = Math.min(cap, city.pop + Math.min(8, gap * 0.3) * (0.5 + (0.5 * e.demand.R) / 100));
  } else if (gap < 0) {
    city.pop = Math.max(0, city.pop - Math.min(5, -gap * 0.25));
  }
  if (e.happy < 20 && city.pop > 0) city.pop = Math.max(0, city.pop - 2);
}

export function canPlace(city: CityState, type: BuildingType, x: number, y: number): PlaceCheck {
  if (!inGrid(x, y) || !BUILDINGS[type]) return { ok: false, reason: "bad" };
  const cell = cellAt(city.grid, x, y);
  if (cell === "water") return { ok: false, reason: "water" };
  if (cell !== null) return { ok: false, reason: "occupied" };
  if (!city.cheatFree && city.money < BUILDINGS[type].cost) return { ok: false, reason: "money" };
  if (!roadAdj(city.grid, x, y)) return { ok: false, reason: "road" };
  return { ok: true, reason: "" };
}

export function place(city: CityState, type: BuildingType, x: number, y: number): boolean {
  const check = canPlace(city, type, x, y);
  if (!check.ok) return false;
  setCell(city.grid, x, y, type);
  if (!city.cheatFree) city.money -= BUILDINGS[type].cost;
  return true;
}

export function demolish(city: CityState, x: number, y: number): boolean {
  if (!inGrid(x, y)) return false;
  const cell = cellAt(city.grid, x, y);
  if (!cell || cell === "water") return false;
  setCell(city.grid, x, y, null);
  city.money += Math.floor(BUILDINGS[cell].cost / 2);
  return true;
}

/** Starter city: a free house and shop on the first two road-side plots. */
export function makeCity(base: Grid, startMoney?: number, startPop?: number): CityState | null {
  const grid = cloneGrid(base);
  const frontage = frontageCells(grid);
  if (frontage.length < MIN_FRONTAGE) return null;
  const first = frontage[0];
  const second = frontage[1];
  if (first) setCell(grid, first[0], first[1], "house");
  if (second) setCell(grid, second[0], second[1], "shop");
  return {
    grid,
    money: typeof startMoney === "number" ? startMoney : START_MONEY,
    pop: typeof startPop === "number" ? startPop : START_POP,
    happy: 50,
    strikes: 0,
    cheatHappy: false,
    cheatFree: false,
    cheatUpkeep: false,
  };
}

export function applyEvent(city: CityState, event: CityEvent): void {
  const amount = Math.max(0, event.amount | 0);
  if (event.type === "grant") {
    city.money += amount;
  } else if (event.type === "tax") {
    city.money = Math.max(0, city.money - amount);
  } else if (event.type === "pop_boom") {
    const cap = capacityOf(counts(city.grid));
    city.pop = Math.min(cap > 0 ? cap : city.pop + amount, Math.max(0, city.pop + amount));
  } else if (event.type === "pop_drop") {
    city.pop = Math.max(0, city.pop - amount);
  }
}

export function scoreOf(city: CityState, round: number): number {
  return Math.round(city.pop * 10 + city.money - round * 2);
}

/* --------------------------- legacy greedy planner -------------------------- */

export function bestRoad(city: CityState): [number, number] | null {
  const grid = city.grid;
  const frontage = frontageCells(grid);
  const set = new Set(frontage.map(([x, y]) => `${x},${y}`));
  const sorted = frontage.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let best: [number, number] | null = null;
  let bestScore = -Infinity;
  for (const [x, y] of sorted) {
    let score = 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (inGrid(nx, ny) && cellAt(grid, nx, ny) === null && !set.has(`${nx},${ny}`)) score += 1;
    }
    score -= Math.abs(x - 4) * 0.01 + Math.abs(y - 4) * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = [x, y];
    }
  }
  return best;
}

/** The legacy autopilot: also powers the hint button. */
export function greedyAction(city: CityState, level: CityLevel): GreedyAction {
  const targetPopGoal = level.targetPop || DEFAULT_TARGET;
  const grid = city.grid;
  const c = counts(grid);
  const money = city.money;
  const pop = city.pop;
  const d = demands(c, pop);
  const happy = city.happy;
  const frontage = frontageCells(grid);
  const e = economy(city);
  const net = e.income - e.upkeep;
  const cap = capacityOf(c);
  const projected = cap * (0.45 + (0.55 * happy) / 100);
  const afford = (type: BuildingType): boolean =>
    money >= BUILDINGS[type].cost + (net < 0 ? 8 : 0) && frontage.length > 0;

  if (frontage.length < 4 && money >= BUILDINGS.road.cost) {
    const spot = bestRoad(city);
    if (spot) return { t: "build", b: "road", x: spot[0], y: spot[1] };
  }
  if (frontage.length === 0) {
    const options: Array<[number, number, number]> = [];
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const cell = cellAt(grid, x, y);
        if (cell && cell !== "water" && cell !== "road" && roadAdj(grid, x, y)) {
          options.push([BUILDINGS[cell].cost, x, y]);
        }
      }
    }
    options.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    const first = options[0];
    if (first) return { t: "demolish", x: first[1], y: first[2] };
    return { t: "pass" };
  }

  const need = Math.max(0, targetPopGoal + 18 - projected);
  const utilities: Array<[number, BuildingType]> = [];
  const housing = money >= BUILDINGS.apartment.cost + 30 ? "apartment" : "house";
  utilities.push([d.R * 1.2 + Math.min(need, 50) * 0.5, housing]);
  if (happy < 70 && cap >= Math.min(140, targetPopGoal)) {
    utilities.push([(70 - happy) * 2, money >= 130 ? "landmark" : "park"]);
  }
  if (d.C >= 20) utilities.push([d.C, "shop"]);
  if (d.O >= 20) utilities.push([d.O, "office"]);
  if (d.I >= 20 && happy >= 58) utilities.push([d.I, "factory"]);
  utilities.sort((a, b) => b[0] - a[0]);
  const top = utilities[0]?.[0] ?? 0;
  const spot = frontage[0];
  if (spot) {
    for (const [utility, type] of utilities) {
      if (afford(type) && utility >= Math.max(20, top * 0.45)) {
        return { t: "build", b: type, x: spot[0], y: spot[1] };
      }
    }
  }
  return { t: "pass" };
}

/** Deterministic greedy rollout: true when the planner reaches the target. */
export function simulateWin(base: Grid, level: CityLevel): boolean {
  const target = level.targetPop || DEFAULT_TARGET;
  const roundsLimit = level.rounds || DEFAULT_ROUNDS;
  const strikesLimit = level.strikes || DEFAULT_STRIKES;
  const city = makeCity(base, level.startMoney, level.startPop);
  if (!city) return false;
  for (let round = 0; round < roundsLimit; round += 1) {
    const action = greedyAction(city, level);
    if (action.t === "build") place(city, action.b, action.x, action.y);
    else if (action.t === "demolish") demolish(city, action.x, action.y);
    tickCity(city);
    if (city.pop >= target) return true;
    if (city.strikes >= strikesLimit) return false;
  }
  return false;
}

const baseCache = new Map<string, GeneratedBase>();

/**
 * Legacy map selection: try seed..seed+59 until the greedy planner wins the
 * scenario, then fall back to a fixed open layout. Results are memoised so the
 * validator can ask for a level's map more than once cheaply.
 */
export function generateBase(seed: number, level: CityLevel): GeneratedBase {
  const start = seed >>> 0;
  const key = `${start}:${level.targetPop}:${level.rounds}:${level.strikes}:${level.startMoney}:${level.startPop}`;
  const cached = baseCache.get(key);
  if (cached) return { base: cloneGrid(cached.base), seed: cached.seed };

  let result: GeneratedBase | null = null;
  for (let k = 0; k < 60; k += 1) {
    const attempt = (start + k) >>> 0;
    const base = makeMap(attempt);
    if (makeCity(base, level.startMoney, level.startPop) && simulateWin(base, level)) {
      result = { base, seed: attempt };
      break;
    }
  }
  if (!result) result = { base: fallbackMap(), seed: start };
  baseCache.set(key, result);
  return { base: cloneGrid(result.base), seed: result.seed };
}

/* ------------------------------ level helpers ------------------------------ */

export function validateCityLevel(level: CityLevel): string[] {
  const problems: string[] = [];
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.targetPop) || level.targetPop < 1 || level.targetPop > 5000) {
    problems.push(`Target population ${level.targetPop} must be an integer 1-5000.`);
  }
  if (!Number.isInteger(level.rounds) || level.rounds < 1 || level.rounds > 500) {
    problems.push(`Rounds ${level.rounds} must be an integer 1-500.`);
  }
  if (!Number.isInteger(level.strikes) || level.strikes < 1 || level.strikes > 9) {
    problems.push(`Strike limit ${level.strikes} must be an integer 1-9.`);
  }
  if (!Number.isFinite(level.startMoney) || level.startMoney < 0) {
    problems.push(`Starting cash ${level.startMoney} must be a non-negative number.`);
  }
  if (!Number.isFinite(level.startPop) || level.startPop < 0) {
    problems.push(`Starting population ${level.startPop} must be a non-negative number.`);
  }
  if (!Number.isInteger(level.mapSeed) || level.mapSeed < 0 || level.mapSeed > 0xffffffff) {
    problems.push(`Map seed ${level.mapSeed} must be a uint32 integer.`);
  }
  if (!Array.isArray(level.events)) {
    problems.push("Events must be an array.");
  } else {
    for (const event of level.events) {
      if (!Number.isInteger(event.atRound) || event.atRound < 0) {
        problems.push(`Event round ${event.atRound} must be a non-negative integer.`);
      }
      if (!["grant", "tax", "pop_boom", "pop_drop"].includes(event.type)) {
        problems.push(`Unknown event type "${String(event.type)}".`);
      }
      if (!Number.isInteger(event.amount) || event.amount < 0) {
        problems.push(`Event amount ${event.amount} must be a non-negative integer.`);
      }
      if (typeof event.text !== "string") problems.push("Event text must be a string.");
    }
  }
  if (Number.isInteger(level.mapSeed)) {
    const base = makeMap(level.mapSeed >>> 0);
    if (!makeCity(base, level.startMoney, level.startPop) && frontageCells(fallbackMap()).length < MIN_FRONTAGE) {
      problems.push("Map has too little road frontage to start a city.");
    }
  }
  return problems;
}

/** A short human hint for the planner's suggested action. */
export function describeAction(action: GreedyAction): string {
  if (action.t === "build") {
    const spec = BUILDINGS[action.b];
    return `Hint: build a ${spec.label} at (${action.x + 1}, ${action.y + 1}).`;
  }
  if (action.t === "demolish") return `Hint: demolish the plot at (${action.x + 1}, ${action.y + 1}).`;
  return "Hint: pass this round to collect taxes and let the city grow.";
}

/* --------------------------- endless level generator ----------------------- */

/** Deterministic endless scenario for 101+, ported from the legacy generator. */
export function endlessLevel(index: number): CityLevel {
  const n = Math.max(101, Math.floor(index));
  const tier = n - 100;
  const targetPop = 170 + tier * 3;
  const rounds = Math.max(24, 34 - Math.floor(tier / 5));
  const strikes = tier >= 20 ? 1 : 2;
  const startMoney = Math.max(70, 130 - tier * 2);
  const startPop = 6;
  const mapSeed = (Math.imul(n, 1103515245) + 12345) >>> 0;
  const events: CityEvent[] = [];
  if (tier % 3 === 0) {
    const amount = 20 + (tier % 5) * 5;
    events.push({ atRound: 8, type: "tax", amount, text: `Emergency tax: -${amount} cash.` });
  }
  if (tier % 2 === 0) {
    const amount = 25 + (tier % 4) * 5;
    events.push({ atRound: 15, type: "grant", amount, text: `Relief grant: +${amount} cash.` });
  }
  if (tier % 4 === 1) {
    const amount = 3 + (tier % 3);
    events.push({ atRound: 6, type: "pop_boom", amount, text: `Migrant wave: +${amount} citizens.` });
  }
  if (tier % 5 === 2) {
    events.push({ atRound: 20, type: "tax", amount: 30, text: "Infrastructure bill: -30 cash." });
  }
  events.sort((a, b) => a.atRound - b.atRound || a.type.localeCompare(b.type));
  return { name: `Endless ${tier}`, targetPop, rounds, strikes, startMoney, startPop, mapSeed, events };
}
