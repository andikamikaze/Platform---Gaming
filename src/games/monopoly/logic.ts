/*
 * Pure Monopoly rules, board generation, AI and state machine, ported from
 * Gaming/monopoly.js. No Phaser, no DOM: shared by the scene, the campaign
 * validator and unit tests.
 *
 * The legacy game is a host-authoritative state machine: every mutation goes
 * through applyAction(), and timed steps are described by `state.auto` +
 * `state.wait`. The scene only schedules those auto steps and draws the result,
 * so the exact same rules run headless in tests.
 */

export const BOARD_TILES = 40;
/** Default campaign table: one human plus two bots. */
export const PLAYER_SEATS = 3;
/** Room tables can seat four humans. */
export const MAX_PLAYER_SEATS = 4;
export const GO_TILE = 0;
export const JAIL_TILE = 10;
export const FREE_PARKING_TILE = 20;
export const GO_TO_JAIL_TILE = 30;
export const GO_SALARY = 200;
export const MAX_HOUSES = 5;
export const JAIL_FINE = 50;

export type Difficulty = "easy" | "normal" | "hard";
export type TileType =
  | "go"
  | "prop"
  | "chest"
  | "tax"
  | "rail"
  | "chance"
  | "jail"
  | "util"
  | "park"
  | "gotojail";
export type Phase = "lobby" | "roll" | "rolling" | "moving" | "settle" | "buy" | "card" | "over";
export type Actor = number | "sys";
export type Deck = "C" | "K";

export interface Group {
  n: string;
  c: string;
}

export const GROUPS: readonly Group[] = [
  { n: "Brown", c: "#a1887f" },
  { n: "Sky", c: "#4dd0e1" },
  { n: "Rose", c: "#f06292" },
  { n: "Amber", c: "#ffb74d" },
  { n: "Red", c: "#e57373" },
  { n: "Gold", c: "#ffd54f" },
  { n: "Green", c: "#81c784" },
  { n: "Indigo", c: "#7986cb" },
];

/** House cost per group. */
export const HOUSE_COST: readonly number[] = [50, 50, 100, 100, 150, 150, 200, 200];

/** Rent multipliers [h1,h2,h3,h4,hotel] per group, applied to the base rent. */
export const RENT_MULTIPLIERS: readonly (readonly number[])[] = [
  [5, 15, 45, 80, 125],
  [5, 15, 45, 67, 92],
  [5, 15, 45, 62, 75],
  [5, 14, 39, 54, 68],
  [5, 14, 39, 49, 58],
  [5, 15, 36, 44, 52],
  [5, 15, 35, 42, 49],
  [5, 14, 31, 37, 43],
];

export interface DifficultyConfig {
  label: string;
  cash: number;
  reserve: number;
  buildMin: number;
  cap: number;
}

export const DIFFS: Record<Difficulty, DifficultyConfig> = {
  easy: { label: "Easy", cash: 1800, reserve: 260, buildMin: 520, cap: 1 },
  normal: { label: "Normal", cash: 1500, reserve: 160, buildMin: 360, cap: 2 },
  hard: { label: "Hard", cash: 1200, reserve: 90, buildMin: 230, cap: 3 },
};

export function isDifficulty(value: string): value is Difficulty {
  return value === "easy" || value === "normal" || value === "hard";
}

/** Seat colours, same order as the legacy renderer plus a fourth room seat. */
export const SEAT_COLORS: readonly string[] = ["#818cf8", "#f472b6", "#fbbf24", "#34d399"];

/** Monopoly bill denominations, biggest first. */
export const DENOMS: readonly number[] = [500, 100, 50, 20, 10, 5, 1];

export interface Objective {
  type: "win" | "networth" | "cash" | "properties" | "bankrupt";
  value?: number;
  text: string;
}

export interface Tile {
  t: TileType;
  g?: number;
  price?: number;
  hc?: number;
  rt?: number[];
  name?: string;
  amt?: number;
  owner: number | null;
  level: number;
}

export interface Player {
  cash: number;
  pos: number;
  jail: number;
  free: number;
  bankrupt: boolean;
  moveId: number;
  warp: number;
  lastSteps: number;
  hopMs: number;
}

export interface CardRef {
  deck: Deck;
  i: number;
}

export interface MoveMod {
  railX2?: boolean;
  utilX10?: boolean;
  utilDice?: number;
}

export interface AutoAction {
  type: "arrive" | "settle" | "diceDone" | "aiPlay" | "aiBuy" | "cardOk";
  seat?: number;
}

export interface LogEntry {
  t: string;
  k: string;
}

export interface Fx {
  id: number;
  seat: number;
  delta: number;
}

export interface Toast {
  id: number;
  text: string;
  kind: string;
}

export interface CheatState {
  free: boolean;
  rig: [number, number] | null;
}

export interface MonopolyState {
  v: number;
  phase: Phase;
  seq: number;
  rng: number;
  seed: number;
  difficulty: Difficulty;
  tiles: Tile[];
  players: Player[];
  seatActor: number[];
  names: string[];
  turn: number;
  dice: [number, number];
  rollId: number;
  dbl: number;
  curDbl: boolean;
  pot: number;
  turns: number;
  deckC: number[];
  deckK: number[];
  iC: number;
  iK: number;
  card: CardRef | null;
  pending: number | null;
  mod: MoveMod | null;
  log: LogEntry[];
  fxq: Fx[];
  toast: Toast | null;
  auto: AutoAction | null;
  wait: number;
  winner: number | null;
  reason: string;
  levelNum: number;
  levelName: string;
  levelNote: string;
  objective: Objective;
  turnLimit: number;
  campaignResult: "win" | "lose" | null;
  cheat: CheatState;
}

export type MonopolyAction =
  | { type: "reset" }
  | { type: "roll" }
  | { type: "jailPay" }
  | { type: "diceDone" }
  | { type: "arrive" }
  | { type: "settle" }
  | { type: "aiPlay" }
  | { type: "aiBuy" }
  | { type: "buy" }
  | { type: "pass" }
  | { type: "cardOk" }
  | { type: "build"; i: number }
  | { type: "sell"; i: number }
  | { type: "sellProp"; i: number }
  | { type: "cheat"; op: string; a?: number; b?: number };

export interface StartOptions {
  seed: number;
  difficulty: Difficulty;
  /** Human seat count for room tables; defaults to the 3-seat campaign table. */
  playerCount?: number;
  seatActor: number[];
  names: string[];
  levelNum: number;
  levelName: string;
  levelNote: string;
  objective: Objective;
  turnLimit: number;
  potStart: number;
  startCash: number;
  aiCash: number;
}

/* --------------------------------- RNG ----------------------------------- */

/** Mulberry32 step, stored in the state so replays stay deterministic. */
export function rand(s: MonopolyState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function ri(s: MonopolyState, n: number): number {
  return (rand(s) * n) | 0;
}

function die(s: MonopolyState): number {
  return 1 + ri(s, 6);
}

function shuffle<T>(s: MonopolyState, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = ri(s, i + 1);
    const t = a[i] as T;
    a[i] = a[j] as T;
    a[j] = t;
  }
  return a;
}

function round5(x: number): number {
  return Math.max(5, Math.round(x / 5) * 5);
}

/* ------------------------------ board data -------------------------------- */

interface SkeletonTile {
  t: TileType;
  g?: number;
  price?: number;
  rent?: number;
  m?: number[];
  base?: number;
  name?: string;
}

/** Classic 40-tile skeleton; names/prices/taxes/decks are randomized per seed. */
const SKELETON: readonly SkeletonTile[] = [
  { t: "go" },
  { t: "prop", g: 0, price: 60, rent: 2 },
  { t: "chest" },
  { t: "prop", g: 0, price: 60, rent: 4, m: [5, 15, 45, 80, 112] },
  { t: "tax", base: 100 },
  { t: "rail" },
  { t: "prop", g: 1, price: 100, rent: 6 },
  { t: "chance" },
  { t: "prop", g: 1, price: 100, rent: 6 },
  { t: "prop", g: 1, price: 120, rent: 8 },
  { t: "jail" },
  { t: "prop", g: 2, price: 140, rent: 10 },
  { t: "util", name: "Electric Co." },
  { t: "prop", g: 2, price: 140, rent: 10 },
  { t: "prop", g: 2, price: 160, rent: 12 },
  { t: "rail" },
  { t: "prop", g: 3, price: 180, rent: 14 },
  { t: "chest" },
  { t: "prop", g: 3, price: 180, rent: 14 },
  { t: "prop", g: 3, price: 200, rent: 16 },
  { t: "park" },
  { t: "prop", g: 4, price: 220, rent: 18 },
  { t: "chance" },
  { t: "prop", g: 4, price: 220, rent: 18 },
  { t: "prop", g: 4, price: 240, rent: 20 },
  { t: "rail" },
  { t: "prop", g: 5, price: 260, rent: 22 },
  { t: "prop", g: 5, price: 260, rent: 22 },
  { t: "util", name: "Water Works" },
  { t: "prop", g: 5, price: 280, rent: 24 },
  { t: "gotojail" },
  { t: "prop", g: 6, price: 300, rent: 26 },
  { t: "prop", g: 6, price: 300, rent: 26 },
  { t: "chest" },
  { t: "prop", g: 6, price: 320, rent: 28 },
  { t: "rail" },
  { t: "chance" },
  { t: "prop", g: 7, price: 350, rent: 35 },
  { t: "tax", base: 75 },
  { t: "prop", g: 7, price: 400, rent: 50, m: [4, 12, 28, 34, 40] },
];

const PREFIX = [
  "Oak", "Elm", "Ash", "Birch", "Cedar", "Maple", "Willow", "Aspen", "Alder", "Briar",
  "Coral", "Dune", "Echo", "Flint", "Grove", "Harbor", "Ivory", "Juniper", "Kestrel", "Lark",
  "Mesa", "North", "Onyx", "Pine", "Quartz", "River", "Sage", "Terra", "Umber", "Vale",
  "Walnut", "Zephyr", "Amber", "Basalt", "Cinder", "Dale",
];
const SUFFIX = ["St", "Ave", "Rd", "Ln", "Way", "Blvd", "Ct", "Pl"];
const RAILS = ["North Line", "East Line", "South Line", "West Line"];

interface CardDef {
  txt: string;
  go?: number;
  money?: number;
  jail?: number;
  rail?: number;
  util?: number;
  repair?: [number, number];
  back?: number;
  each?: number;
  free?: number;
}

export const CHANCE: readonly CardDef[] = [
  { txt: "Advance to GO. Collect $200.", go: 1 },
  { txt: "Bank pays you a dividend of $50.", money: 50 },
  { txt: "Speeding fine. Pay $15.", money: -15 },
  { txt: "Go directly to Jail. Do not pass GO.", jail: 1 },
  { txt: "Ride to the nearest railroad. Pay double rent.", rail: 1 },
  { txt: "Advance to the nearest utility. Pay 10x your dice.", util: 1 },
  { txt: "Your building loan matures. Collect $150.", money: 150 },
  { txt: "General repairs: pay $25 per house, $100 per hotel.", repair: [25, 100] },
  { txt: "Go back 3 spaces.", back: 3 },
  { txt: "Elected chairman. Pay each player $50.", each: -50 },
  { txt: "Crossword champion. Collect $100.", money: 100 },
  { txt: "Get out of Jail free. Keep this card.", free: 1 },
];

export const CHEST: readonly CardDef[] = [
  { txt: "Advance to GO. Collect $200.", go: 1 },
  { txt: "Bank error in your favor. Collect $200.", money: 200 },
  { txt: "Doctor's fee. Pay $50.", money: -50 },
  { txt: "From sale of stock you get $50.", money: 50 },
  { txt: "Get out of Jail free. Keep this card.", free: 1 },
  { txt: "Go directly to Jail. Do not pass GO.", jail: 1 },
  { txt: "Holiday fund matures. Collect $100.", money: 100 },
  { txt: "Income tax refund. Collect $20.", money: 20 },
  { txt: "It's your birthday. Collect $10 from each player.", each: 10 },
  { txt: "Life insurance matures. Collect $100.", money: 100 },
  { txt: "Hospital fees. Pay $100.", money: -100 },
  { txt: "Street repairs: pay $40 per house, $115 per hotel.", repair: [40, 115] },
];

/* --------------------------- tile generation ------------------------------ */

/**
 * Builds one random city board. Consumes the state RNG exactly like the legacy
 * makeTiles(), so a level seed reproduces the same city in the app and tests.
 */
export function makeTiles(s: MonopolyState, exact = false): Tile[] {
  const names = shuffle(s, PREFIX.slice());
  const rails = shuffle(s, RAILS.slice());
  let pi = 0;
  let rj = 0;
  return SKELETON.map((d) => {
    const t: Tile = { t: d.t, owner: null, level: 0 };
    if (d.g !== undefined) t.g = d.g;
    if (d.t === "prop") {
      t.name = `${names[pi] ?? "Oak"} ${SUFFIX[ri(s, SUFFIX.length)] ?? "St"}`;
      pi += 1;
      t.price = exact ? d.price : round5((d.price ?? 0) * (0.9 + rand(s) * 0.2));
      t.hc = HOUSE_COST[d.g ?? 0] ?? 50;
      const m = d.m ?? RENT_MULTIPLIERS[d.g ?? 0] ?? RENT_MULTIPLIERS[0] ?? [];
      const baseRent = d.rent ?? 0;
      t.rt = [baseRent, baseRent * 2, ...m.map((x) => round5(baseRent * x))];
    } else if (d.t === "rail") {
      t.name = rails[rj] ?? "North Line";
      rj += 1;
      t.price = exact ? 200 : round5(200 * (0.9 + rand(s) * 0.2));
    } else if (d.t === "util") {
      t.name = d.name;
      t.price = exact ? 150 : round5(150 * (0.9 + rand(s) * 0.2));
    } else if (d.t === "tax") {
      t.name = (d.base ?? 0) >= 100 ? "Income Tax" : "City Tax";
      t.amt = exact ? d.base : round5((d.base ?? 0) * (0.8 + rand(s) * 0.4));
    } else {
      const labels: Partial<Record<TileType, string>> = {
        go: "GO",
        jail: "Jail",
        park: "Free Parking",
        gotojail: "Go To Jail",
        chance: "Chance",
        chest: "Community Chest",
      };
      t.name = labels[d.t] ?? d.t;
    }
    return t;
  });
}

/**
 * Solvability constraints: full sets exist, prices are affordable, rents stay
 * sane and taxes stay below the GO salary. Liquidation + asset transfer + the
 * turn cap guarantee every generated game can actually be finished.
 */
export function validateTiles(tiles: readonly Tile[], cash: number): boolean {
  if (tiles.length !== BOARD_TILES) return false;
  const counts: Partial<Record<TileType, number>> = {};
  for (const tile of tiles) counts[tile.t] = (counts[tile.t] ?? 0) + 1;
  if (
    counts.prop !== 22 ||
    counts.rail !== 4 ||
    counts.util !== 2 ||
    counts.chance !== 3 ||
    counts.chest !== 3 ||
    counts.tax !== 2
  ) {
    return false;
  }
  const groups: Record<number, number> = {};
  for (const tile of tiles) {
    if (tile.t === "prop" && tile.g !== undefined) groups[tile.g] = (groups[tile.g] ?? 0) + 1;
  }
  if (Object.keys(groups).length !== 8 || Object.values(groups).some((n) => n < 2)) return false;
  for (const tile of tiles) {
    if (tile.t === "prop") {
      const price = tile.price ?? 0;
      if (price < 40 || price > cash / 2) return false;
      const rents = tile.rt ?? [];
      for (let k = 1; k < rents.length; k += 1) {
        if ((rents[k] ?? 0) <= (rents[k - 1] ?? 0)) return false;
      }
      if ((rents[6] ?? 0) > 2200) return false;
    }
    if (tile.t === "tax" && (tile.amt ?? 0) >= 200) return false;
  }
  return true;
}

/* ------------------------------- base state ------------------------------- */

export function lobbyState(): MonopolyState {
  return {
    v: 2,
    phase: "lobby",
    seq: 0,
    rng: 0,
    seed: 0,
    difficulty: "normal",
    tiles: [],
    players: [],
    seatActor: [],
    names: [],
    turn: 0,
    dice: [1, 1],
    rollId: 0,
    dbl: 0,
    curDbl: false,
    pot: 0,
    turns: 0,
    deckC: [],
    deckK: [],
    iC: 0,
    iK: 0,
    card: null,
    pending: null,
    mod: null,
    log: [],
    fxq: [],
    toast: null,
    auto: null,
    wait: 0,
    winner: null,
    reason: "",
    levelNum: 1,
    levelName: "",
    levelNote: "",
    objective: { type: "win", text: "Bankrupt all rivals" },
    turnLimit: 480,
    campaignResult: null,
    cheat: { free: false, rig: null },
  };
}

export function isStarted(s: MonopolyState): boolean {
  return s.tiles.length === BOARD_TILES && s.players.length >= 2;
}

function log(s: MonopolyState, t: string, k = ""): void {
  s.log.unshift({ t, k });
  if (s.log.length > 26) s.log.pop();
}

function toast(s: MonopolyState, text: string, kind = ""): void {
  s.seq += 1;
  s.toast = { id: s.seq, text, kind };
}

function fx(s: MonopolyState, seat: number, delta: number): void {
  s.seq += 1;
  s.fxq.push({ id: s.seq, seat, delta });
  if (s.fxq.length > 8) s.fxq.shift();
}

export function isAI(s: MonopolyState, seat: number): boolean {
  return s.seatActor[seat] === 2;
}

export function aliveSeats(s: MonopolyState): number[] {
  return s.players.map((p, i) => (p.bankrupt ? -1 : i)).filter((i) => i >= 0);
}

export function groupIdx(s: MonopolyState, g: number): number[] {
  return s.tiles
    .map((t, i) => (t.t === "prop" && t.g === g ? i : -1))
    .filter((i) => i >= 0);
}

export function ownsGroup(s: MonopolyState, seat: number, g: number): boolean {
  const idx = groupIdx(s, g);
  return idx.length > 0 && idx.every((i) => s.tiles[i]?.owner === seat);
}

export function minLevel(s: MonopolyState, g: number): number {
  return Math.min(...groupIdx(s, g).map((i) => s.tiles[i]?.level ?? 0));
}

export function maxLevel(s: MonopolyState, g: number): number {
  return Math.max(...groupIdx(s, g).map((i) => s.tiles[i]?.level ?? 0));
}

/** Liquidation value of a seat's assets, matching the legacy net worth. */
export function netWorth(s: MonopolyState, seat: number): number {
  const p = s.players[seat];
  if (!p) return 0;
  return (
    p.cash +
    s.tiles.reduce((a, t) => {
      if (t.owner !== seat) return a;
      return a + (t.price ?? 0) / 2 + (t.level * (t.hc ?? 0)) / 2;
    }, 0)
  );
}

export function denoms(cash: number): number[] {
  let r = Math.max(0, Math.floor(cash));
  return DENOMS.map((v) => {
    const n = Math.floor(r / v);
    r -= n * v;
    return n;
  });
}

export function rentOf(s: MonopolyState, i: number, sum?: number, mod?: MoveMod | null): number {
  const t = s.tiles[i];
  if (!t) return 0;
  const owner = t.owner;
  if (t.t === "rail") {
    const n = s.tiles.filter((x) => x.t === "rail" && x.owner === owner).length;
    return 25 * Math.pow(2, n - 1) * (mod?.railX2 ? 2 : 1);
  }
  if (t.t === "util") {
    const n = s.tiles.filter((x) => x.t === "util" && x.owner === owner).length;
    const d = mod?.utilDice ?? sum ?? s.dice[0] + s.dice[1];
    return d * (mod?.utilX10 ? 10 : n === 2 ? 10 : 4);
  }
  const rt = t.rt ?? [];
  if (t.g === undefined || owner === null) return rt[0] ?? 0;
  const index = t.level === 0 ? (ownsGroup(s, owner, t.g) ? 1 : 0) : t.level + 1;
  return rt[index] ?? 0;
}

export function canBuild(s: MonopolyState, seat: number, i: number): boolean {
  const t = s.tiles[i];
  const p = s.players[seat];
  if (!t || !p || t.t !== "prop" || t.owner !== seat || t.level >= MAX_HOUSES) return false;
  if (s.phase !== "roll" && s.phase !== "buy") return false;
  if (s.turn !== seat || p.bankrupt) return false;
  if (t.g === undefined || !ownsGroup(s, seat, t.g) || t.level !== minLevel(s, t.g)) return false;
  return p.cash >= (t.hc ?? 0) || (s.cheat.free && !isAI(s, seat));
}

export function canSellHouse(s: MonopolyState, seat: number, i: number): boolean {
  const t = s.tiles[i];
  if (!t || t.t !== "prop" || t.owner !== seat || t.level <= 0) return false;
  if (t.g === undefined || t.level !== maxLevel(s, t.g)) return false;
  return (s.phase === "roll" || s.phase === "buy") && s.turn === seat;
}

export function canSellProp(s: MonopolyState, seat: number, i: number): boolean {
  const t = s.tiles[i];
  if (!t || t.owner !== seat) return false;
  if (t.t !== "prop" && t.t !== "rail" && t.t !== "util") return false;
  if ((s.phase !== "roll" && s.phase !== "buy") || s.turn !== seat) return false;
  return t.t !== "prop" || t.g === undefined || maxLevel(s, t.g) === 0;
}

function gain(s: MonopolyState, seat: number, amt: number): void {
  const p = s.players[seat];
  if (!p) return;
  p.cash += amt;
  fx(s, seat, amt);
}

/** Sell buildings (even rule) then properties at half price before bankruptcy. */
function raiseFunds(s: MonopolyState, seat: number, need: number): void {
  const p = s.players[seat];
  if (!p) return;
  let guard = 0;
  while (p.cash < need && guard < 200) {
    guard += 1;
    const houses = s.tiles
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.owner === seat && t.level > 0 && t.g !== undefined && t.level === maxLevel(s, t.g))
      .sort((a, b) => b.t.level - a.t.level || (b.t.hc ?? 0) - (a.t.hc ?? 0));
    const house = houses[0];
    if (house) {
      const t = house.t;
      const refund = (t.hc ?? 0) / 2;
      t.level -= 1;
      p.cash += refund;
      fx(s, seat, refund);
      log(s, `${s.names[seat] ?? "Player"} sells a building on ${t.name ?? "a street"} (+$${refund})`, "ev");
      continue;
    }
    const props = s.tiles
      .map((t, i) => ({ t, i }))
      .filter(
        ({ t }) =>
          t.owner === seat &&
          (t.t === "rail" || t.t === "util" || (t.t === "prop" && t.g !== undefined && maxLevel(s, t.g) === 0)),
      )
      .sort((a, b) => {
        const aSet = a.t.t === "prop" && a.t.g !== undefined && ownsGroup(s, seat, a.t.g) ? 1 : 0;
        const bSet = b.t.t === "prop" && b.t.g !== undefined && ownsGroup(s, seat, b.t.g) ? 1 : 0;
        return aSet - bSet || (a.t.price ?? 0) - (b.t.price ?? 0);
      });
    const prop = props[0];
    if (!prop) break;
    const t = prop.t;
    const refund = Math.floor((t.price ?? 0) / 2);
    p.cash += refund;
    fx(s, seat, refund);
    log(s, `${s.names[seat] ?? "Player"} sells ${t.name ?? "a deed"} to the bank (+$${refund})`, "ev");
    t.owner = null;
    t.level = 0;
  }
}

/* ----------------------------- objectives -------------------------------- */

export interface ObjectiveProgress {
  met: boolean;
  label: string;
  current: number;
  target: number;
}

export function objectiveProgress(s: MonopolyState, seat: number): ObjectiveProgress {
  const obj = s.objective;
  const p = s.players[seat];
  if (!obj || !p) return { met: false, label: "", current: 0, target: 0 };
  if (obj.type === "networth") {
    const cur = netWorth(s, seat);
    const target = obj.value ?? 0;
    return { met: cur >= target, label: `Net worth $${Math.round(cur)} / $${target}`, current: cur, target };
  }
  if (obj.type === "cash") {
    const target = obj.value ?? 0;
    return { met: p.cash >= target, label: `Cash $${Math.round(p.cash)} / $${target}`, current: p.cash, target };
  }
  if (obj.type === "properties") {
    const own = s.tiles.filter((t) => t.owner === seat).length;
    const target = obj.value ?? 0;
    return { met: own >= target, label: `Properties ${own} / ${target}`, current: own, target };
  }
  if (obj.type === "bankrupt") {
    const dead = s.players.filter((pl, i) => i !== seat && pl.bankrupt).length;
    const target = obj.value ?? 0;
    return { met: dead >= target, label: `Bankrupt ${dead} / ${target}`, current: dead, target };
  }
  return { met: false, label: "Win the match", current: 0, target: 0 };
}

function campaignResultForWinner(s: MonopolyState, winner: number | null): "win" | "lose" {
  if (winner === null) return "lose";
  if (s.seatActor[winner] === 2) return "lose";
  return "win";
}

function checkObjective(s: MonopolyState): boolean {
  if (s.phase === "over" || s.tiles.length === 0) return false;
  if (!s.objective || s.objective.type === "win") return false;
  const seats = s.players
    .map((_, i) => i)
    .filter((i) => s.players[i]?.bankrupt !== true && s.seatActor[i] !== 2);
  for (const seat of seats) {
    const prog = objectiveProgress(s, seat);
    if (prog.met) {
      s.phase = "over";
      s.auto = null;
      s.card = null;
      s.pending = null;
      s.winner = seat;
      s.reason = `Objective complete: ${s.objective.text}`;
      s.campaignResult = "win";
      log(s, `${s.names[seat] ?? "Player"} completes objective: ${s.objective.text}`, "ev");
      toast(s, "Objective complete!", "good");
      return true;
    }
  }
  return false;
}

function checkOver(s: MonopolyState): boolean {
  if (s.phase === "over") return true;
  if (checkObjective(s)) return true;
  const alive = aliveSeats(s);
  let winner: number | null = null;
  let reason = "";
  // Campaign tables end as soon as the human seat is out; all-human room
  // tables keep playing until a single seat survives.
  const allHuman = s.seatActor.slice(0, s.players.length).every((actor) => actor !== 2);
  if (!allHuman && s.players[0]?.bankrupt) {
    winner = alive.sort((a, b) => netWorth(s, b) - netWorth(s, a))[0] ?? null;
    reason = "You went bankrupt.";
  } else if (alive.length <= 1) {
    winner = alive[0] ?? null;
    reason = alive.length === 0 ? "Everyone went bankrupt." : "Every rival is bankrupt.";
  }
  if (winner === null && reason === "") return false;
  s.phase = "over";
  s.auto = null;
  s.card = null;
  s.pending = null;
  s.winner = winner;
  s.reason = reason;
  s.campaignResult = campaignResultForWinner(s, winner);
  log(s, `${winner !== null ? `${s.names[winner] ?? "Player"} wins! ` : ""}${reason}`, "ev");
  toast(
    s,
    winner !== null ? `${s.names[winner] ?? "Player"} wins!` : "Game over",
    winner !== null && s.seatActor[winner] !== 2 ? "good" : "bad",
  );
  return true;
}

function bankrupt(s: MonopolyState, seat: number, creditor: number | null): void {
  const p = s.players[seat];
  if (!p) return;
  p.cash = 0;
  p.bankrupt = true;
  p.jail = 0;
  for (const t of s.tiles) {
    if (t.owner !== seat) continue;
    if (creditor !== null && s.players[creditor]?.bankrupt !== true) t.owner = creditor;
    else {
      t.owner = null;
      t.level = 0;
    }
  }
  log(
    s,
    `${s.names[seat] ?? "Player"} is BANKRUPT${creditor !== null ? ` — assets go to ${s.names[creditor] ?? "the creditor"}` : ""}`,
    "bad",
  );
  toast(s, `${s.names[seat] ?? "Player"} is bankrupt!`, "bad");
  checkOver(s);
}

function payTo(s: MonopolyState, from: number, to: number | null, amt: number): void {
  if (amt <= 0) return;
  const p = s.players[from];
  if (!p) return;
  if (p.cash < amt) raiseFunds(s, from, amt);
  if (p.cash >= amt) {
    p.cash -= amt;
    fx(s, from, -amt);
    if (to !== null) gain(s, to, amt);
    else s.pot += amt;
  } else {
    const rest = p.cash;
    p.cash = 0;
    if (rest > 0) {
      fx(s, from, -rest);
      if (to !== null) gain(s, to, rest);
      else s.pot += rest;
    }
    bankrupt(s, from, to);
  }
}

function warpTo(s: MonopolyState, seat: number, pos: number): void {
  const p = s.players[seat];
  if (!p) return;
  p.pos = pos;
  p.warp += 1;
}

function sendJail(s: MonopolyState, seat: number): void {
  warpTo(s, seat, JAIL_TILE);
  const p = s.players[seat];
  if (p) p.jail = 3;
  s.curDbl = false;
  log(s, `${s.names[seat] ?? "Player"} is sent to Jail`, "bad");
  toast(s, `${s.names[seat] ?? "Player"} goes to Jail`, "bad");
}

function startMove(s: MonopolyState, seat: number, steps: number, mod?: MoveMod): void {
  const p = s.players[seat];
  if (!p) return;
  if (p.pos + steps >= BOARD_TILES) {
    gain(s, seat, GO_SALARY);
    log(s, `${s.names[seat] ?? "Player"} passes GO (+$${GO_SALARY})`, "ev");
  }
  p.pos = (p.pos + steps) % BOARD_TILES;
  p.moveId += 1;
  p.lastSteps = steps;
  p.hopMs = steps > 12 ? 90 : 160;
  s.mod = mod ?? null;
  s.phase = "moving";
  s.auto = { type: "arrive" };
  s.wait = steps * p.hopMs + 340;
}

function settleNow(s: MonopolyState): void {
  s.phase = "settle";
  s.auto = { type: "settle" };
  s.wait = 620;
}

function nextTurn(s: MonopolyState): void {
  s.dbl = 0;
  s.curDbl = false;
  const seats = Math.max(1, s.players.length);
  let n = s.turn;
  do {
    n = (n + 1) % seats;
  } while (s.players[n]?.bankrupt === true);
  s.turn = n;
  s.phase = "roll";
  s.auto = isAI(s, n) ? { type: "aiPlay", seat: n } : null;
  s.wait = 1000;
}

function settle(s: MonopolyState): void {
  if (s.phase === "over") return;
  s.turns += 1;
  if (checkObjective(s)) return;
  const limit = Math.max(60, Math.floor(Number(s.turnLimit) || 480));
  if (s.turns > limit) {
    const alive = aliveSeats(s).sort((a, b) => netWorth(s, b) - netWorth(s, a));
    s.winner = alive[0] ?? null;
    s.phase = "over";
    s.auto = null;
    s.reason = "Turn limit reached — highest net worth wins.";
    s.campaignResult = campaignResultForWinner(s, s.winner);
    log(s, `${s.winner !== null ? s.names[s.winner] ?? "Player" : "Nobody"} wins on net worth (turn limit)`, "ev");
    return;
  }
  const p = s.players[s.turn];
  if (p?.bankrupt) {
    nextTurn(s);
    return;
  }
  if (s.curDbl && (p?.jail ?? 0) === 0) {
    s.phase = "roll";
    s.auto = isAI(s, s.turn) ? { type: "aiPlay", seat: s.turn } : null;
    s.wait = 950;
    log(s, `${s.names[s.turn] ?? "Player"} rolled doubles — goes again`, "ev");
  } else {
    nextTurn(s);
  }
}

function doRoll(s: MonopolyState, seat: number): void {
  const rig = s.cheat.rig;
  if (rig && !isAI(s, seat)) {
    s.dice = [rig[0], rig[1]];
    s.cheat.rig = null;
    log(s, `Cheat: rigged roll ${rig[0]} + ${rig[1]}`, "ch");
  } else {
    s.dice = [die(s), die(s)];
  }
  s.rollId += 1;
  s.phase = "rolling";
  s.auto = { type: "diceDone" };
  s.wait = 820;
}

function diceDone(s: MonopolyState): void {
  const seat = s.turn;
  const p = s.players[seat];
  if (!p) return;
  const a = s.dice[0];
  const b = s.dice[1];
  const sum = a + b;
  const db = a === b;
  log(s, `${s.names[seat] ?? "Player"} rolls ${a} + ${b}${db ? " (doubles)" : ""}`);
  if (p.jail > 0) {
    if (db) {
      p.jail = 0;
      s.curDbl = false;
      log(s, `${s.names[seat] ?? "Player"} rolls doubles and walks free`, "ev");
      startMove(s, seat, sum);
    } else if (p.jail === 1) {
      p.jail = 0;
      s.curDbl = false;
      log(s, `${s.names[seat] ?? "Player"} pays the $50 jail fine`, "ev");
      payTo(s, seat, null, JAIL_FINE);
      if (s.phase === "over") return;
      if (p.bankrupt) settleNow(s);
      else startMove(s, seat, sum);
    } else {
      p.jail -= 1;
      s.curDbl = false;
      log(s, `${s.names[seat] ?? "Player"} stays in Jail (${p.jail} tries left)`);
      settleNow(s);
    }
    return;
  }
  s.curDbl = db;
  if (db) {
    s.dbl += 1;
    if (s.dbl >= 3) {
      log(s, `${s.names[seat] ?? "Player"} rolled three doubles in a row`, "bad");
      sendJail(s, seat);
      settleNow(s);
      return;
    }
  } else {
    s.dbl = 0;
  }
  startMove(s, seat, sum);
}

function drawCard(s: MonopolyState, seat: number, deck: Deck): void {
  const arr = deck === "C" ? s.deckC : s.deckK;
  if (arr.length === 0) {
    settleNow(s);
    return;
  }
  const idx = deck === "C" ? s.iC : s.iK;
  if (deck === "C") s.iC += 1;
  else s.iK += 1;
  const di = arr[idx % arr.length];
  if (di === undefined) {
    settleNow(s);
    return;
  }
  const def = (deck === "C" ? CHANCE : CHEST)[di];
  s.card = { deck, i: di };
  log(
    s,
    `${s.names[seat] ?? "Player"} draws ${deck === "C" ? "Chance" : "Community Chest"}: ${def?.txt ?? ""}`,
    deck === "C" ? "ch" : "cc",
  );
  s.phase = "card";
  s.auto = { type: "cardOk", seat };
  s.wait = isAI(s, seat) ? 1600 : 3400;
}

export function applyCard(s: MonopolyState, seat: number): void {
  const c = s.card;
  if (!c) return;
  s.card = null;
  const def = (c.deck === "C" ? CHANCE : CHEST)[c.i];
  if (!def) {
    settleNow(s);
    return;
  }
  const p = s.players[seat];
  if (!p) return;
  if (def.money !== undefined && def.money > 0) gain(s, seat, def.money);
  else if (def.money !== undefined && def.money < 0) payTo(s, seat, null, -def.money);
  else if (def.each !== undefined && def.each > 0) {
    for (const o of aliveSeats(s)) {
      if (o !== seat) {
        payTo(s, o, seat, def.each);
        if (s.phase === "over") return;
      }
    }
  } else if (def.each !== undefined && def.each < 0) {
    for (const o of aliveSeats(s)) {
      if (o !== seat) {
        payTo(s, seat, o, -def.each);
        if (s.phase === "over" || p.bankrupt) return;
      }
    }
  } else if (def.repair) {
    let houses = 0;
    let hotels = 0;
    for (const t of s.tiles) {
      if (t.owner !== seat) continue;
      if (t.level === MAX_HOUSES) hotels += 1;
      else houses += t.level;
    }
    const [houseCost, hotelCost] = def.repair;
    const amt = houses * houseCost + hotels * hotelCost;
    if (amt > 0) {
      log(s, `${s.names[seat] ?? "Player"} pays repairs: ${houses} houses, ${hotels} hotels ($${amt})`, "bad");
      payTo(s, seat, null, amt);
    } else {
      log(s, `${s.names[seat] ?? "Player"} owns no buildings — repairs cost $0`);
    }
  } else if (def.free) {
    p.free += 1;
    log(s, `${s.names[seat] ?? "Player"} keeps a Get-out-of-Jail card`, "ev");
  } else if (def.jail) sendJail(s, seat);
  else if (def.go) {
    startMove(s, seat, (BOARD_TILES - p.pos) % BOARD_TILES || BOARD_TILES);
    return;
  } else if (def.back) {
    warpTo(s, seat, (p.pos + BOARD_TILES - def.back) % BOARD_TILES);
    arrive(s);
    return;
  } else if (def.rail) {
    let k = 1;
    while (s.tiles[(p.pos + k) % BOARD_TILES]?.t !== "rail") k += 1;
    startMove(s, seat, k, { railX2: true });
    return;
  } else if (def.util) {
    let k = 1;
    while (s.tiles[(p.pos + k) % BOARD_TILES]?.t !== "util") k += 1;
    const d1 = die(s);
    const d2 = die(s);
    log(s, `${s.names[seat] ?? "Player"} rolls ${d1} + ${d2} for the utility`);
    startMove(s, seat, k, { utilX10: true, utilDice: d1 + d2 });
    return;
  }
  if (s.phase === "over") return;
  settleNow(s);
}

export function arrive(s: MonopolyState): void {
  const seat = s.turn;
  const p = s.players[seat];
  if (!p) return;
  const t = s.tiles[p.pos];
  const mod = s.mod;
  s.mod = null;
  if (!t) {
    settleNow(s);
    return;
  }
  if (t.t === "prop" || t.t === "rail" || t.t === "util") {
    if (t.owner === null) {
      s.pending = p.pos;
      s.phase = "buy";
      s.auto = isAI(s, seat) ? { type: "aiBuy", seat } : null;
      s.wait = 950;
    } else if (t.owner === seat) settleNow(s);
    else {
      const r = rentOf(s, p.pos, s.dice[0] + s.dice[1], mod);
      log(
        s,
        `${s.names[seat] ?? "Player"} pays $${r} rent to ${s.names[t.owner] ?? "the owner"} for ${t.name ?? "a deed"}`,
        "bad",
      );
      toast(s, `${s.names[seat] ?? "Player"} pays ${s.names[t.owner] ?? "the owner"} $${r}`, seat === 0 ? "bad" : "");
      payTo(s, seat, t.owner, r);
      if (s.phase === "over") return;
      settleNow(s);
    }
  } else if (t.t === "tax") {
    log(s, `${s.names[seat] ?? "Player"} pays ${t.name ?? "tax"} ($${t.amt ?? 0})`, "bad");
    payTo(s, seat, null, t.amt ?? 0);
    if (s.phase === "over") return;
    settleNow(s);
  } else if (t.t === "chance") drawCard(s, seat, "C");
  else if (t.t === "chest") drawCard(s, seat, "K");
  else if (t.t === "park") {
    if (s.pot > 0) {
      log(s, `${s.names[seat] ?? "Player"} scoops the $${s.pot} Free Parking pot`, "ev");
      toast(s, `${s.names[seat] ?? "Player"} wins the $${s.pot} pot!`, "good");
      gain(s, seat, s.pot);
      s.pot = 0;
    }
    settleNow(s);
  } else if (t.t === "gotojail") {
    sendJail(s, seat);
    settleNow(s);
  } else settleNow(s);
}

export function decideBuy(s: MonopolyState, seat: number, buy: boolean): void {
  const i = s.pending;
  if (i === null) return;
  const t = s.tiles[i];
  const p = s.players[seat];
  if (!t || !p) return;
  if (buy) {
    if (p.cash < (t.price ?? 0)) return;
    p.cash -= t.price ?? 0;
    fx(s, seat, -(t.price ?? 0));
    t.owner = seat;
    log(s, `${s.names[seat] ?? "Player"} buys ${t.name ?? "a deed"} for $${t.price ?? 0}`);
    toast(s, `${s.names[seat] ?? "Player"} buys ${t.name ?? "a deed"}`, seat === 0 ? "good" : "");
  } else {
    log(s, `${s.names[seat] ?? "Player"} passes on ${t.name ?? "a deed"}`);
  }
  s.pending = null;
  settleNow(s);
}

/* --------------------------------- AI ------------------------------------ */

function aiDevelop(s: MonopolyState, seat: number): void {
  const d = DIFFS[s.difficulty];
  const p = s.players[seat];
  if (!p) return;
  let built = 0;
  while (built < d.cap) {
    const opts = s.tiles
      .map((t, i) => ({ t, i }))
      .filter(
        ({ t }) =>
          t.t === "prop" &&
          t.owner === seat &&
          t.level < MAX_HOUSES &&
          t.g !== undefined &&
          ownsGroup(s, seat, t.g) &&
          t.level === minLevel(s, t.g) &&
          p.cash - (t.hc ?? 0) >= d.buildMin,
      )
      .sort((a, b) => {
        const aRt = a.t.rt ?? [];
        const bRt = b.t.rt ?? [];
        const aGain = (aRt[a.t.level + 2] ?? 0) - (aRt[a.t.level + 1] ?? 0);
        const bGain = (bRt[b.t.level + 2] ?? 0) - (bRt[b.t.level + 1] ?? 0);
        return bGain / (b.t.hc ?? 1) - aGain / (a.t.hc ?? 1);
      });
    const opt = opts[0];
    if (!opt) break;
    const t = opt.t;
    t.level += 1;
    p.cash -= t.hc ?? 0;
    fx(s, seat, -(t.hc ?? 0));
    built += 1;
    log(
      s,
      `${s.names[seat] ?? "Player"}${t.level === MAX_HOUSES ? " builds a HOTEL on " : " builds a house on "}${t.name ?? "a street"} (lv ${t.level})`,
      "ev",
    );
  }
}

function aiPlay(s: MonopolyState, seat: number): void {
  const d = DIFFS[s.difficulty];
  const p = s.players[seat];
  if (!p) return;
  aiDevelop(s, seat);
  if (p.jail > 0) {
    if (p.free > 0) {
      p.free -= 1;
      p.jail = 0;
      log(s, `${s.names[seat] ?? "Player"} uses a Jail-free card`, "ev");
    } else if (p.cash >= d.reserve + 150) {
      payTo(s, seat, null, JAIL_FINE);
      if (s.phase === "over") return;
      if (p.bankrupt) {
        settleNow(s);
        return;
      }
      p.jail = 0;
      log(s, `${s.names[seat] ?? "Player"} pays $50 to leave Jail`, "ev");
    }
  }
  doRoll(s, seat);
}

function aiBuyDecision(s: MonopolyState, seat: number): void {
  const d = DIFFS[s.difficulty];
  const p = s.players[seat];
  if (!p || s.pending === null) return;
  const t = s.tiles[s.pending];
  if (!t) return;
  let buy = p.cash - (t.price ?? 0) >= d.reserve;
  if (!buy && t.t === "prop" && t.g !== undefined) {
    const gi = groupIdx(s, t.g);
    const mine = gi.filter((i) => s.tiles[i]?.owner === seat).length;
    if (mine === gi.length - 1 && p.cash - (t.price ?? 0) >= 40) buy = true;
  }
  decideBuy(s, seat, buy);
}

/* ------------------------------- game setup ------------------------------- */

export function createGame(o: StartOptions): MonopolyState {
  const s = lobbyState();
  s.seed = o.seed >>> 0 || 1;
  s.rng = s.seed;
  s.difficulty = o.difficulty;
  s.seatActor = o.seatActor.slice();
  s.names = o.names.slice();
  s.levelNum = Math.max(1, Math.floor(o.levelNum || 1));
  s.levelName = o.levelName || `Level ${s.levelNum}`;
  s.levelNote = o.levelNote || "";
  s.objective = { ...o.objective };
  s.turnLimit = Math.max(60, Math.floor(Number(o.turnLimit) || 480));
  s.pot = Math.max(0, Math.floor(Number(o.potStart) || 0));
  const d = DIFFS[o.difficulty];
  const playerCash = Math.max(400, Math.floor(Number(o.startCash) || d.cash));
  const aiCash = Math.max(400, Math.floor(Number(o.aiCash) || d.cash));
  let tiles: Tile[] | null = null;
  for (let k = 0; k < 60; k += 1) {
    const cand = makeTiles(s);
    if (validateTiles(cand, Math.max(playerCash, aiCash))) {
      tiles = cand;
      break;
    }
  }
  s.tiles = tiles ?? makeTiles(s, true);
  const seatCount = Math.max(
    2,
    Math.min(MAX_PLAYER_SEATS, Math.floor(Number(o.playerCount) || PLAYER_SEATS)),
  );
  s.players = Array.from({ length: seatCount }, (_, seat) => ({
    cash: s.seatActor[seat] === 2 ? aiCash : playerCash,
    pos: 0,
    jail: 0,
    free: 0,
    bankrupt: false,
    moveId: 0,
    warp: 0,
    lastSteps: 0,
    hopMs: 160,
  }));
  s.deckC = shuffle(
    s,
    CHANCE.map((_, i) => i),
  );
  s.deckK = shuffle(
    s,
    CHEST.map((_, i) => i),
  );
  /* Random opening roll: highest sum goes first. */
  const rolled = s.players.map(() => die(s) + die(s));
  let best = Math.max(...rolled);
  let tied = s.players.map((_, i) => i).filter((i) => rolled[i] === best);
  let guard = 0;
  while (tied.length > 1 && guard < 30) {
    guard += 1;
    for (const i of tied) rolled[i] = die(s) + die(s);
    best = Math.max(...tied.map((i) => rolled[i] ?? 0));
    tied = tied.filter((i) => rolled[i] === best);
  }
  s.turn = tied[0] ?? 0;
  log(s, `Level ${s.levelNum} — ${s.levelName} (${DIFFS[s.difficulty].label})`, "ev");
  log(s, `Objective: ${s.objective.text}`, "ev");
  log(s, `Opening rolls — ${s.names.map((n, i) => `${n} ${rolled[i] ?? 0}`).join(" · ")}`, "ev");
  log(s, `${s.names[s.turn] ?? "Player"} goes first`, "ev");
  toast(s, `Level ${s.levelNum}: ${s.levelName}`);
  s.phase = "roll";
  if (isAI(s, s.turn)) {
    s.auto = { type: "aiPlay", seat: s.turn };
    s.wait = 1200;
  }
  return s;
}

/** Deterministic board for a seed, used by the level validator. */
export function boardForSeed(seed: number, cash: number): Tile[] {
  const s = lobbyState();
  s.seed = seed >>> 0 || 1;
  s.rng = s.seed;
  for (let k = 0; k < 60; k += 1) {
    const cand = makeTiles(s);
    if (validateTiles(cand, cash)) return cand;
  }
  return makeTiles(s, true);
}

/* -------------------------------- cheats --------------------------------- */

function doCheat(s: MonopolyState, seat: number, a: { op: string; a?: number; b?: number }): void {
  if (s.phase === "over" || s.phase === "lobby") return;
  const p = s.players[seat];
  if (!p) return;
  const op = a.op;
  const clamp = (x: number | undefined): number => Math.min(6, Math.max(1, Math.trunc(x ?? 1)));
  if (op === "cash500") {
    gain(s, seat, 500);
    log(s, "CHEAT: +$500", "ch");
  } else if (op === "cash2000") {
    gain(s, seat, 2000);
    log(s, "CHEAT: +$2000", "ch");
  } else if (op === "ownall") {
    for (const t of s.tiles) {
      if (t.t === "prop" || t.t === "rail" || t.t === "util") t.owner = seat;
    }
    log(s, "CHEAT: you now own every property", "ch");
  } else if (op === "free") {
    s.cheat.free = !s.cheat.free;
    log(s, `CHEAT: free building ${s.cheat.free ? "ON" : "OFF"}`, "ch");
  } else if (op === "jail") {
    p.jail = 0;
    log(s, "CHEAT: out of Jail", "ch");
  } else if (op === "pot") {
    s.pot += 500;
    log(s, "CHEAT: pot +$500", "ch");
  } else if (op === "rig") {
    s.cheat.rig = [clamp(a.a), clamp(a.b)];
    log(s, `CHEAT: next roll rigged to ${s.cheat.rig.join(" + ")}`, "ch");
  } else if (op === "win") {
    for (const o of aliveSeats(s)) {
      if (o !== seat && phaseOf(s) !== "over") bankrupt(s, o, seat);
    }
  } else if (op === "clear") {
    s.cheat = { free: false, rig: null };
    log(s, "CHEAT: toggles cleared", "ch");
  }
  toast(s, `Cheat applied: ${op}`, "ch");
}

/* ------------------------------ state machine ----------------------------- */

/** Phase read through a call so TypeScript does not keep a stale narrowing. */
function phaseOf(s: MonopolyState): Phase {
  return s.phase;
}

function seatFor(s: MonopolyState, actor: Actor): number {
  if (actor === "sys") return s.turn;
  return s.seatActor.indexOf(actor);
}

/**
 * Single entry point for every mutation. Returns true when the action changed
 * the state. The state object is mutated in place (host-authoritative model).
 */
export function applyAction(s: MonopolyState, a: MonopolyAction, actor: Actor): boolean {
  const t = a.type;
  if (t === "reset") {
    if (actor === "sys") return false;
    Object.assign(s, lobbyState());
    return true;
  }
  if (!isStarted(s) || s.phase === "lobby") return false;
  const seat = seatFor(s, actor);
  if (actor !== "sys" && seat < 0) return false;
  if (t === "cheat") {
    if (actor === "sys") return false;
    doCheat(s, seat, a);
    checkObjective(s);
    return true;
  }
  const p = s.players[seat];
  if (!p) return false;
  let applied = false;
  switch (t) {
    case "roll":
      if (s.phase === "roll" && seat === s.turn && p && !p.bankrupt) {
        doRoll(s, seat);
        applied = true;
      }
      break;
    case "jailPay":
      if (s.phase === "roll" && seat === s.turn && p && p.jail > 0) {
        if (p.free > 0) {
          p.free -= 1;
          p.jail = 0;
          log(s, `${s.names[seat] ?? "Player"} uses a Jail-free card`, "ev");
        } else {
          payTo(s, seat, null, JAIL_FINE);
          if (phaseOf(s) !== "over") {
            if (p.bankrupt) settleNow(s);
            else {
              p.jail = 0;
              log(s, `${s.names[seat] ?? "Player"} pays $50 to leave Jail`, "ev");
            }
          }
        }
        applied = true;
      }
      break;
    case "diceDone":
      if (actor === "sys" && s.phase === "rolling") {
        diceDone(s);
        applied = true;
      }
      break;
    case "arrive":
      if (actor === "sys" && s.phase === "moving") {
        arrive(s);
        applied = true;
      }
      break;
    case "settle":
      if (actor === "sys" && s.phase === "settle") {
        settle(s);
        applied = true;
      }
      break;
    case "aiPlay":
      if (actor === "sys" && s.phase === "roll" && seat === s.turn && isAI(s, seat)) {
        aiPlay(s, seat);
        applied = true;
      }
      break;
    case "aiBuy":
      if (actor === "sys" && s.phase === "buy" && seat === s.turn && isAI(s, seat)) {
        aiBuyDecision(s, seat);
        applied = true;
      }
      break;
    case "buy":
    case "pass":
      if (s.phase === "buy" && seat === s.turn && s.pending !== null) {
        decideBuy(s, seat, t === "buy");
        applied = true;
      }
      break;
    case "cardOk":
      if (s.phase === "card" && seat === s.turn) {
        applyCard(s, seat);
        applied = true;
      }
      break;
    case "build": {
      const i = Math.trunc(a.i);
      if (canBuild(s, seat, i)) {
        const tl = s.tiles[i];
        if (tl) {
          const cost = s.cheat.free && !isAI(s, seat) ? 0 : (tl.hc ?? 0);
          if (cost > 0) {
            p.cash -= cost;
            fx(s, seat, -cost);
          }
          tl.level += 1;
          log(
            s,
            `${s.names[seat] ?? "Player"}${tl.level === MAX_HOUSES ? " builds a HOTEL on " : " builds a house on "}${tl.name ?? "a street"} (lv ${tl.level})`,
            "ev",
          );
          toast(s, `${tl.level === MAX_HOUSES ? "Hotel" : "House"} built on ${tl.name ?? "a street"}`, "good");
          applied = true;
        }
      }
      break;
    }
    case "sell": {
      const i = Math.trunc(a.i);
      if (canSellHouse(s, seat, i)) {
        const tl = s.tiles[i];
        if (tl) {
          const refund = (tl.hc ?? 0) / 2;
          tl.level -= 1;
          p.cash += refund;
          fx(s, seat, refund);
          log(s, `${s.names[seat] ?? "Player"} sells a building on ${tl.name ?? "a street"} (+$${refund})`, "ev");
          applied = true;
        }
      }
      break;
    }
    case "sellProp": {
      const i = Math.trunc(a.i);
      if (canSellProp(s, seat, i)) {
        const tl = s.tiles[i];
        if (tl) {
          const v = Math.floor((tl.price ?? 0) / 2);
          tl.owner = null;
          tl.level = 0;
          p.cash += v;
          fx(s, seat, v);
          log(s, `${s.names[seat] ?? "Player"} sells ${tl.name ?? "a deed"} to the bank (+$${v})`, "ev");
          applied = true;
        }
      }
      break;
    }
  }
  if (phaseOf(s) !== "over" && phaseOf(s) !== "lobby") checkObjective(s);
  return applied;
}

/** Runs whatever timed step the state machine queued. */
export function autoStep(s: MonopolyState): boolean {
  const auto = s.auto;
  if (!auto) return false;
  switch (auto.type) {
    case "arrive":
      return applyAction(s, { type: "arrive" }, "sys");
    case "settle":
      return applyAction(s, { type: "settle" }, "sys");
    case "diceDone":
      return applyAction(s, { type: "diceDone" }, "sys");
    case "aiPlay":
      return applyAction(s, { type: "aiPlay" }, "sys");
    case "aiBuy":
      return applyAction(s, { type: "aiBuy" }, "sys");
    case "cardOk":
      return applyAction(s, { type: "cardOk" }, "sys");
  }
}

/** Board tile helper used by the validator and the scene. */
export function tileGroupColor(tile: Tile): string {
  if (tile.t === "prop" && tile.g !== undefined) return GROUPS[tile.g]?.c ?? "#8b93a7";
  return "#8b93a7";
}
