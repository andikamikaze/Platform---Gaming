/**
 * Poly Tribes - pure rules for the turn-based tribe strategy duel.
 *
 * Ported from the legacy `Gaming/poly-tribes.js` pure-rules block. No Phaser,
 * no DOM, no storage: every function only touches serialisable game state.
 * Maps are generated from a string seed with the legacy hash+mulberry32 RNG,
 * so a level always rebuilds the exact same board.
 *
 * One deliberate fix over the legacy source: `doMove` used to check
 * `!unitAt(x, y)` *after* placing the moving unit on the tile, which made
 * city capture impossible. The port captures whenever the destination city
 * belongs to another tribe, otherwise capture objectives could never be won.
 */

/* ================================ constants ================================ */

export const REVEAL = 2;
export const START_STARS = 5;
export const FRUIT_STARS = 2;
export const RUINS_STARS = 5;
export const WORKSHOP_COST = 4;
export const MAX_LEVEL = 3;
export const ATK_MULT = 4.5;

export interface SizeSpec {
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly villages: number;
}

export type SizeKey = "s" | "m" | "l";

export const SIZES: Record<SizeKey, SizeSpec> = {
  s: { w: 12, h: 9, label: "Small", villages: 4 },
  m: { w: 14, h: 11, label: "Medium", villages: 5 },
  l: { w: 16, h: 12, label: "Large", villages: 7 },
};
export const SIZE_KEYS: readonly SizeKey[] = ["s", "m", "l"];

export type TechId = "riding" | "archery" | "smithery" | "farming";

export interface TechSpec {
  readonly label: string;
  readonly cost: number;
  readonly desc: string;
}

export const TECHS: Record<TechId, TechSpec> = {
  riding: { label: "Riding", cost: 4, desc: "Unlocks the Rider - 2 tiles of movement." },
  archery: { label: "Archery", cost: 4, desc: "Unlocks the Archer - attacks from range 2." },
  smithery: { label: "Smithery", cost: 6, desc: "Unlocks the Swordsman - the strongest unit." },
  farming: { label: "Farming", cost: 5, desc: "Unlocks the Workshop - raise a city's level." },
};
export const TECH_IDS: readonly TechId[] = ["riding", "archery", "smithery", "farming"];

export type UnitKind = "warrior" | "rider" | "archer" | "swordsman";

export interface UnitSpec {
  readonly label: string;
  readonly hp: number;
  readonly atk: number;
  readonly def: number;
  readonly move: number;
  readonly range: number;
  readonly cost: number;
  readonly tech: TechId | null;
}

export const UNITS: Record<UnitKind, UnitSpec> = {
  warrior: { label: "Warrior", hp: 10, atk: 2, def: 2, move: 1, range: 1, cost: 2, tech: null },
  rider: { label: "Rider", hp: 10, atk: 2, def: 1, move: 2, range: 1, cost: 3, tech: "riding" },
  archer: { label: "Archer", hp: 8, atk: 2, def: 1, move: 1, range: 2, cost: 3, tech: "archery" },
  swordsman: { label: "Swordsman", hp: 15, atk: 3, def: 3, move: 1, range: 1, cost: 5, tech: "smithery" },
};
export const UNIT_KINDS: readonly UnitKind[] = ["warrior", "rider", "archer", "swordsman"];

export type TribeId = "imperius" | "xinxi" | "bardur";

export interface TribeSpec {
  readonly label: string;
  readonly desc: string;
  readonly start: number;
  readonly income: number;
  readonly discount: number;
}

export const TRIBES: Record<TribeId, TribeSpec> = {
  imperius: { label: "Imperius", desc: "+3 stars at the start", start: 3, income: 0, discount: 0 },
  xinxi: { label: "Xin-Xi", desc: "+1 star every turn", start: 0, income: 1, discount: 0 },
  bardur: { label: "Bardur", desc: "All units cost 1 star less", start: 0, income: 0, discount: 1 },
};
export const TRIBE_IDS: readonly TribeId[] = ["imperius", "xinxi", "bardur"];

export const CITY_NAMES: readonly string[] = [
  "Hearth",
  "Fallow",
  "Veng",
  "Brook",
  "Harrow",
  "Milfield",
  "Rukk",
  "Ost",
  "Brim",
  "Keld",
  "Wynn",
  "Tarn",
];

export type Coord = readonly [number, number];
export const DIRS4: readonly Coord[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
export const DIRS8: readonly Coord[] = [...DIRS4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

/* ================================== types ================================= */

export type Rng = () => number;
export type Slot = 0 | 1;
export type TechMap = Partial<Record<TechId, boolean>>;

export interface Unit {
  id: number;
  owner: number;
  t: UnitKind;
  x: number;
  y: number;
  hp: number;
  moved: boolean;
  attacked: boolean;
}

export interface City {
  id: number;
  name: string;
  x: number;
  y: number;
  owner: number;
  cap: boolean;
  level: number;
}

export type ObjectiveType =
  | "capture_capital"
  | "capture_cities"
  | "survive_turns"
  | "eliminate_units";

export interface Objective {
  type: ObjectiveType;
  count?: number;
  turns?: number;
}

export interface AiProfile {
  aggr: number;
  train: number;
  techRush: boolean;
}

/** Plain serialisable level payload shared by static and endless levels. */
export interface PolyLevelData {
  id: number;
  name: string;
  size: SizeKey;
  seed: string;
  playerTribe: TribeId;
  aiTribe: TribeId;
  first: Slot;
  objective: Objective;
  turnLimit: number;
  bonusStars: number;
  ai: AiProfile;
  endless?: boolean;
}

export interface PolyState {
  seed: string;
  size: SizeKey;
  levelNum: number;
  levelName: string;
  objective: Objective;
  turnLimit: number;
  bonusStars: number;
  ai: AiProfile;
  endless: boolean;
  w: number;
  h: number;
  rows: string[];
  cities: City[];
  units: Unit[];
  nextId: number;
  stars: [number, number];
  techs: [TechMap, TechMap];
  explored: [string[], string[]];
  tribes: [TribeId, TribeId];
  first: Slot;
  active: Slot;
  turn: number;
  phase: "playing" | "over";
  winner: number | null;
  reason: string;
  log: string[];
}

export interface PolyMap {
  w: number;
  h: number;
  rows: string[];
  cities: City[];
}

/* ================================= helpers ================================ */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function isPassable(ch: string): boolean {
  return ch !== "m" && ch !== "w";
}

export function slotName(slot: number): string {
  return slot === 0 ? "Blue" : "Red";
}

export function zeros(w: number, h: number): string[] {
  return Array.from({ length: h }, () => "0".repeat(w));
}

export function setChar(rows: string[], x: number, y: number, ch: string): void {
  const row = rows[y];
  if (!row) return;
  rows[y] = row.slice(0, x) + ch + row.slice(x + 1);
}

function rowOf(rows: readonly string[], y: number, w: number): string {
  return rows[y] ?? ".".repeat(w);
}

export function tileAt(
  board: { rows: readonly string[]; w: number },
  x: number,
  y: number,
): string {
  if (x < 0 || y < 0 || x >= board.w || y >= board.rows.length) return "m";
  return rowOf(board.rows, y, board.w)[x] ?? "m";
}

export function unitAt(st: PolyState, x: number, y: number): Unit | null {
  return st.units.find((u) => u.x === x && u.y === y) ?? null;
}

export function unitById(st: PolyState, id: number): Unit | null {
  return st.units.find((u) => u.id === id) ?? null;
}

export function cityAt(st: PolyState, x: number, y: number): City | null {
  return st.cities.find((c) => c.x === x && c.y === y) ?? null;
}

export function exploredOf(st: PolyState, slot: number): string[] {
  const existing = st.explored[slot];
  if (existing) return existing;
  const created = zeros(st.w, st.h);
  st.explored[slot] = created;
  return created;
}

export function isExplored(st: PolyState, slot: number, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= st.w || y >= st.h) return false;
  const row = exploredOf(st, slot)[y];
  return row ? row[x] === "1" : false;
}

export function techsOf(st: PolyState, slot: number): TechMap {
  const existing = st.techs[slot];
  if (existing) return existing;
  const created: TechMap = {};
  st.techs[slot] = created;
  return created;
}

export function hasTech(st: PolyState, slot: number, tech: TechId): boolean {
  return Boolean(techsOf(st, slot)[tech]);
}

export function tribeOf(st: PolyState, slot: number): TribeId {
  return st.tribes[slot] ?? "imperius";
}

export function starsOf(st: PolyState, slot: number): number {
  return st.stars[slot] ?? 0;
}

export function addStars(st: PolyState, slot: number, delta: number): void {
  st.stars[slot] = starsOf(st, slot) + delta;
}

export function incomeOf(st: PolyState, slot: number): number {
  const cityIncome = st.cities
    .filter((c) => c.owner === slot)
    .reduce((sum, c) => sum + c.level, 0);
  return cityIncome + TRIBES[tribeOf(st, slot)].income;
}

export function unitCostOf(st: PolyState, slot: number, type: UnitKind): number {
  return Math.max(1, UNITS[type].cost - TRIBES[tribeOf(st, slot)].discount);
}

export function myCityCount(st: PolyState, slot: number): number {
  return st.cities.filter((c) => c.owner === slot).length;
}

export function pushLog(st: PolyState, message: string): void {
  st.log.unshift(message);
  st.log = st.log.slice(0, 8);
}

export function reveal(st: PolyState, slot: number, x: number, y: number, radius: number): void {
  const rows = exploredOf(st, slot).slice();
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (Math.abs(dx) + Math.abs(dy) > radius) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h) continue;
      const row = rows[ny];
      if (!row) continue;
      rows[ny] = row.slice(0, nx) + "1" + row.slice(nx + 1);
    }
  }
  st.explored[slot] = rows;
}

/* =============================== seeded rng =============================== */

/** Legacy string hash: FNV-ish mix followed by the murmur finaliser. */
export function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i += 1) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

export function mulberry32(seed: number): Rng {
  let a = seed;
  return (): number => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed: string): Rng {
  return mulberry32(hashSeed(String(seed)));
}

/* ============================ map generation ============================= */

/**
 * Deterministic board for a seed: terrain blobs, opposed capitals, neutral
 * villages, fruit/ruins and a greedy carve that keeps every city connected.
 * Ported call-for-call from the legacy generator.
 */
export function generateMap(seed: string, sizeKey: SizeKey): PolyMap {
  const sz = SIZES[sizeKey];
  const w = sz.w;
  const h = sz.h;
  const rnd = makeRng(`${seed}:${sizeKey}`);
  const ri = (n: number): number => Math.floor(rnd() * Math.max(1, n));
  const g: string[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => "."));
  const inB = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h;

  const blob = (ch: string, n: number, length: number, onlyField: boolean): void => {
    for (let i = 0; i < n; i += 1) {
      let x = ri(w);
      let y = ri(h);
      for (let j = 0; j < length; j += 1) {
        const row = g[y];
        if (inB(x, y) && row && (!onlyField || row[x] === ".")) row[x] = ch;
        const d = DIRS4[ri(4)] ?? [0, 0];
        x += d[0];
        y += d[1];
      }
    }
  };
  blob("w", Math.max(2, Math.round((w * h) / 60)), 7, false);
  blob("f", Math.round((w * h) / 14), 4, true);
  blob("m", Math.round((w * h) / 26), 3, true);

  const leftA = rnd() < 0.5;
  const ax = leftA ? 1 + ri(Math.floor(w / 3)) : w - 2 - ri(Math.floor(w / 3));
  const ay = 1 + ri(Math.floor(h / 3));
  const bx = leftA ? w - 2 - ri(Math.floor(w / 3)) : 1 + ri(Math.floor(w / 3));
  const by = h - 2 - ri(Math.floor(h / 3));
  const clear3 = (cx: number, cy: number): void => {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const row = g[cy + dy];
        if (row && inB(cx + dx, cy + dy)) row[cx + dx] = ".";
      }
    }
  };
  clear3(ax, ay);
  clear3(bx, by);

  const cities: City[] = [
    { id: 0, name: "", x: ax, y: ay, owner: 0, cap: true, level: 1 },
    { id: 0, name: "", x: bx, y: by, owner: 1, cap: true, level: 1 },
  ];

  let tries = 0;
  while (cities.length < 2 + sz.villages && tries < 400) {
    tries += 1;
    const x = ri(w);
    const y = ri(h);
    const row = g[y];
    if (!row || !isPassable(row[x] ?? "m")) continue;
    let ok = true;
    for (const c of cities) {
      const d = dist(x, y, c.x, c.y);
      if (d < (c.cap ? 3 : 2)) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    row[x] = ".";
    cities.push({ id: 0, name: "", x, y, owner: -1, cap: false, level: 1 });
  }

  const cityHere = (x: number, y: number): boolean => cities.some((c) => c.x === x && c.y === y);
  const scatter = (ch: string, count: number): void => {
    let n = count;
    let t = 0;
    while (n > 0 && t < 400) {
      t += 1;
      const x = ri(w);
      const y = ri(h);
      const row = g[y];
      if (row && row[x] === "." && !cityHere(x, y)) {
        row[x] = ch;
        n -= 1;
      }
    }
  };
  scatter("F", Math.round((w * h) / 26) + 2);
  scatter("R", Math.max(2, Math.round((w * h) / 50)));

  const reachableFrom = (sx: number, sy: number): boolean[][] => {
    const seen: boolean[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => false));
    const startRow = seen[sy];
    if (startRow) startRow[sx] = true;
    const queue: Coord[] = [[sx, sy]];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur) continue;
      const [x, y] = cur;
      for (const d of DIRS4) {
        const nx = x + d[0];
        const ny = y + d[1];
        if (!inB(nx, ny)) continue;
        const seenRow = seen[ny];
        const terrainRow = g[ny];
        if (!seenRow || !terrainRow || seenRow[nx] || !isPassable(terrainRow[nx] ?? "m")) continue;
        seenRow[nx] = true;
        queue.push([nx, ny]);
      }
    }
    return seen;
  };
  const carve = (cx: number, cy: number): void => {
    let x = cx;
    let y = cy;
    while (x !== ax) {
      const row = g[y];
      if (row && !isPassable(row[x] ?? "m")) row[x] = ".";
      x += Math.sign(ax - x);
    }
    while (y !== ay) {
      const row = g[y];
      if (row && !isPassable(row[x] ?? "m")) row[x] = ".";
      y += Math.sign(ay - y);
    }
  };
  for (let pass = 0; pass < 3; pass += 1) {
    const seen = reachableFrom(ax, ay);
    let fixed = true;
    for (const c of cities) {
      const row = seen[c.y];
      if (!row || !row[c.x]) {
        carve(c.x, c.y);
        fixed = false;
      }
    }
    if (fixed) break;
  }

  const pool = CITY_NAMES.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = ri(i + 1);
    const tmp = pool[i];
    const other = pool[j];
    if (tmp === undefined || other === undefined) continue;
    pool[i] = other;
    pool[j] = tmp;
  }
  cities.forEach((c, i) => {
    c.id = i + 1;
    c.name = pool[i % pool.length] ?? `City ${i + 1}`;
  });

  return { w, h, rows: g.map((r) => r.join("")), cities };
}

/* ============================== core rules =============================== */

export function mkUnit(
  st: PolyState,
  owner: number,
  type: UnitKind,
  x: number,
  y: number,
): Unit {
  const unit: Unit = {
    id: st.nextId,
    owner,
    t: type,
    x,
    y,
    hp: UNITS[type].hp,
    moved: false,
    attacked: false,
  };
  st.nextId += 1;
  st.units.push(unit);
  return unit;
}

export function spawnSpot(st: PolyState, c: City): { x: number; y: number } | null {
  if (!unitAt(st, c.x, c.y)) return { x: c.x, y: c.y };
  for (const d of DIRS8) {
    const nx = c.x + d[0];
    const ny = c.y + d[1];
    if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h) continue;
    if (isPassable(tileAt(st, nx, ny)) && !unitAt(st, nx, ny)) return { x: nx, y: ny };
  }
  return null;
}

export function reachableTiles(st: PolyState, u: Unit): { x: number; y: number }[] {
  const movement = UNITS[u.t].move;
  const seen: boolean[][] = Array.from({ length: st.h }, () => Array.from({ length: st.w }, () => false));
  const startRow = seen[u.y];
  if (startRow) startRow[u.x] = true;
  const queue: [number, number, number][] = [[u.x, u.y, 0]];
  const out: { x: number; y: number }[] = [];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) continue;
    const [x, y, d] = cur;
    if (d >= movement) continue;
    for (const dir of DIRS4) {
      const nx = x + dir[0];
      const ny = y + dir[1];
      if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h) continue;
      const seenRow = seen[ny];
      if (!seenRow || seenRow[nx]) continue;
      if (!isPassable(tileAt(st, nx, ny))) continue;
      const occ = unitAt(st, nx, ny);
      if (occ && occ.owner !== u.owner) continue;
      seenRow[nx] = true;
      if (!occ) out.push({ x: nx, y: ny });
      queue.push([nx, ny, d + 1]);
    }
  }
  return out;
}

export function previewDamage(
  st: PolyState,
  attacker: Unit,
  defender: Unit,
): { hit: number; back: number } {
  const A = UNITS[attacker.t];
  const D = UNITS[defender.t];
  const af = A.atk * (attacker.hp / A.hp);
  const df =
    D.def * (defender.hp / D.hp) * (tileAt(st, defender.x, defender.y) === "f" ? 1.5 : 1);
  const total = af + df || 1;
  return {
    hit: Math.max(1, Math.round((af / total) * A.atk * ATK_MULT)),
    back: Math.round((df / total) * D.def * ATK_MULT),
  };
}

export function removeUnit(st: PolyState, unit: Unit): void {
  st.units = st.units.filter((u) => u.id !== unit.id);
}

export function capture(st: PolyState, city: City, slot: number): void {
  city.owner = slot;
  pushLog(st, `${slotName(slot)} captured ${city.name}!`);
  if (city.cap) {
    st.phase = "over";
    st.winner = slot;
    st.reason = `The ${slotName(1 - slot)} capital fell on turn ${st.turn}.`;
  }
}

export function doMove(st: PolyState, u: Unit, x: number, y: number): void {
  u.x = x;
  u.y = y;
  u.moved = true;
  const ch = tileAt(st, x, y);
  if (ch === "F" || ch === "R") {
    setChar(st.rows, x, y, ".");
    const gain = ch === "F" ? FRUIT_STARS : RUINS_STARS;
    addStars(st, u.owner, gain);
    pushLog(st, `${slotName(u.owner)} picked up ${ch === "F" ? "fruit" : "ruins"} +${gain} stars.`);
  }
  const city = cityAt(st, x, y);
  if (city && city.owner !== u.owner) capture(st, city, u.owner);
  reveal(st, u.owner, x, y, REVEAL);
  checkObjective(st);
}

export function doAttack(st: PolyState, attacker: Unit, defender: Unit): void {
  const A = UNITS[attacker.t];
  const D = UNITS[defender.t];
  const { hit, back } = previewDamage(st, attacker, defender);
  attacker.attacked = true;
  attacker.moved = true;
  defender.hp -= hit;
  pushLog(st, `${A.label} ${slotName(attacker.owner)} attacked ${D.label} (-${hit}).`);
  if (defender.hp <= 0) {
    removeUnit(st, defender);
    pushLog(st, `${D.label} ${slotName(defender.owner)} fell.`);
  } else if (dist(attacker.x, attacker.y, defender.x, defender.y) <= D.range && back > 0) {
    attacker.hp -= back;
    pushLog(st, `Counter! ${A.label} ${slotName(attacker.owner)} -${back}.`);
    if (attacker.hp <= 0) {
      removeUnit(st, attacker);
      pushLog(st, `${A.label} ${slotName(attacker.owner)} fell.`);
    }
  }
  checkObjective(st);
}

export function beginTurn(st: PolyState, slot: number): void {
  const inc = incomeOf(st, slot);
  addStars(st, slot, inc);
  for (const u of st.units) {
    if (u.owner === slot) {
      u.moved = false;
      u.attacked = false;
    }
  }
  pushLog(st, `${slotName(slot)} turn: +${inc} stars from cities.`);
}

export function endTurnFor(st: PolyState): void {
  st.active = (1 - st.active) as Slot;
  if (st.active === st.first) st.turn += 1;
  beginTurn(st, st.active);
  checkObjective(st);
}

/** Win/loss checks for the campaign objectives (player is slot 0). */
export function checkObjective(st: PolyState): void {
  if (st.phase !== "playing") return;
  const me = 0;
  const foe = 1;
  const obj = st.objective;
  const myCities = myCityCount(st, me);
  const foeUnits = st.units.filter((u) => u.owner === foe).length;
  const foeCities = myCityCount(st, foe);
  const myUnits = st.units.filter((u) => u.owner === me).length;

  /* Capital capture wins/losses regardless of objective type. A capital is
   * "captured" when one side holds a capital and the other holds none. */
  const myCapHeld = st.cities.some((c) => c.cap && c.owner === me);
  const foeCapHeld = st.cities.some((c) => c.cap && c.owner === foe);
  if (myCapHeld && !foeCapHeld) {
    st.phase = "over";
    st.winner = me;
    st.reason = `Enemy capital captured on turn ${st.turn}.`;
    return;
  }
  if (foeCapHeld && !myCapHeld) {
    st.phase = "over";
    st.winner = foe;
    st.reason = `Your capital fell on turn ${st.turn}.`;
    return;
  }

  if (obj.type === "capture_cities") {
    if (myCities >= (obj.count ?? 2)) {
      st.phase = "over";
      st.winner = me;
      st.reason = `You control ${myCities} cities (target ${obj.count ?? 2}).`;
      return;
    }
  } else if (obj.type === "survive_turns") {
    if (st.turn > (obj.turns ?? 20)) {
      st.phase = "over";
      st.winner = me;
      st.reason = `Survived to turn ${obj.turns ?? 20}. Target reached!`;
      return;
    }
  } else if (obj.type === "eliminate_units") {
    if (foeUnits === 0) {
      st.phase = "over";
      st.winner = me;
      st.reason = foeCities === 0 ? "Every enemy unit and city is gone." : "All enemy units eliminated.";
      return;
    }
  }

  if (st.turnLimit > 0 && st.turn > st.turnLimit) {
    if (obj.type === "survive_turns") {
      st.phase = "over";
      st.winner = me;
      st.reason = `Survived to turn ${obj.turns ?? st.turnLimit}.`;
      return;
    }
    st.phase = "over";
    st.winner = foe;
    st.reason = `The ${st.turnLimit}-turn limit was exceeded.`;
    return;
  }

  if (myUnits === 0 && myCities === 0) {
    st.phase = "over";
    st.winner = foe;
    st.reason = "All your units and cities are gone.";
  }
}

/** Builds a match for one campaign level. Deterministic for a given level. */
export function newState(level: PolyLevelData): PolyState {
  const map = generateMap(level.seed, level.size);
  const st: PolyState = {
    seed: level.seed,
    size: level.size,
    levelNum: level.id,
    levelName: level.name,
    objective: level.objective,
    turnLimit: level.turnLimit,
    bonusStars: level.bonusStars,
    ai: level.ai,
    endless: Boolean(level.endless),
    w: map.w,
    h: map.h,
    rows: map.rows,
    cities: map.cities,
    units: [],
    nextId: 1,
    stars: [
      START_STARS + TRIBES[level.playerTribe].start + level.bonusStars,
      START_STARS + TRIBES[level.aiTribe].start,
    ],
    techs: [{}, {}],
    explored: [zeros(map.w, map.h), zeros(map.w, map.h)],
    tribes: [level.playerTribe, level.aiTribe],
    first: level.first,
    active: level.first,
    turn: 1,
    phase: "playing",
    winner: null,
    reason: "",
    log: [],
  };
  for (const c of st.cities) {
    if (!c.cap) continue;
    mkUnit(st, c.owner, "warrior", c.x, c.y);
    reveal(st, c.owner, c.x, c.y, REVEAL);
  }
  pushLog(st, `Level ${level.id}: ${level.name}.`);
  pushLog(st, `Target: ${objectiveShort(level.objective)}.`);
  pushLog(st, `Coin toss: ${slotName(level.first)} moves first.`);
  beginTurn(st, st.first);
  return st;
}

/* ================================ actions ================================ */

export type CheatKind = "stars" | "reveal" | "refresh" | "level" | "smite";

export type PolyAction =
  | { type: "move"; unitId: number; x: number; y: number }
  | { type: "attack"; unitId: number; targetId: number }
  | { type: "train"; x: number; y: number; unit: UnitKind }
  | { type: "tech"; tech: TechId }
  | { type: "workshop"; x: number; y: number }
  | { type: "end" }
  | { type: "cheat"; kind: CheatKind };

export function doCheat(st: PolyState, kind: CheatKind): void {
  const me = 0;
  if (kind === "stars") {
    addStars(st, me, 25);
    pushLog(st, "Cheat: +25 stars.");
  } else if (kind === "reveal") {
    st.explored[me] = Array.from({ length: st.h }, () => "1".repeat(st.w));
    pushLog(st, "Cheat: the whole map is revealed.");
  } else if (kind === "refresh") {
    for (const u of st.units) {
      if (u.owner === me) {
        u.moved = false;
        u.attacked = false;
      }
    }
    pushLog(st, "Cheat: all your units are ready again.");
  } else if (kind === "level") {
    for (const c of st.cities) {
      if (c.owner === me) c.level = Math.min(MAX_LEVEL, c.level + 1);
    }
    pushLog(st, "Cheat: all your cities gained a level.");
  } else if (kind === "smite") {
    for (const u of st.units) {
      if (u.owner === 1) u.hp -= 10;
    }
    st.units = st.units.filter((u) => u.hp > 0);
    pushLog(st, "Cheat: lightning hits every enemy unit (-10 HP).");
  }
}

/** Applies one action for `slot`. Returns true when the state changed. */
export function applyAction(st: PolyState, slot: number, action: PolyAction): boolean {
  if (!st || st.phase !== "playing") return false;
  if (action.type === "cheat") {
    doCheat(st, action.kind);
    return true;
  }
  if (st.active !== slot) return false;

  switch (action.type) {
    case "move": {
      const u = unitById(st, action.unitId);
      if (!u || u.owner !== slot || u.moved || u.attacked) return false;
      if (!reachableTiles(st, u).some((p) => p.x === action.x && p.y === action.y)) return false;
      doMove(st, u, action.x, action.y);
      return true;
    }
    case "attack": {
      const a = unitById(st, action.unitId);
      const d = unitById(st, action.targetId);
      if (!a || !d || a.owner !== slot || d.owner === slot || a.attacked) return false;
      if (dist(a.x, a.y, d.x, d.y) > UNITS[a.t].range) return false;
      if (!isExplored(st, slot, d.x, d.y)) return false;
      doAttack(st, a, d);
      return true;
    }
    case "train": {
      const c = cityAt(st, action.x, action.y);
      const type = action.unit;
      if (!c || c.owner !== slot || !UNITS[type]) return false;
      const gate = UNITS[type].tech;
      if (gate && !hasTech(st, slot, gate)) return false;
      const cost = unitCostOf(st, slot, type);
      if (starsOf(st, slot) < cost) return false;
      const spot = spawnSpot(st, c);
      if (!spot) return false;
      addStars(st, slot, -cost);
      const u = mkUnit(st, slot, type, spot.x, spot.y);
      u.moved = true;
      u.attacked = true;
      pushLog(st, `${slotName(slot)} trained ${UNITS[type].label} in ${c.name} (ready next turn).`);
      reveal(st, slot, spot.x, spot.y, REVEAL);
      return true;
    }
    case "tech": {
      const tech = TECHS[action.tech];
      if (!tech || hasTech(st, slot, action.tech) || starsOf(st, slot) < tech.cost) return false;
      addStars(st, slot, -tech.cost);
      techsOf(st, slot)[action.tech] = true;
      pushLog(st, `${slotName(slot)} researched ${tech.label}.`);
      return true;
    }
    case "workshop": {
      const c = cityAt(st, action.x, action.y);
      if (!c || c.owner !== slot || !hasTech(st, slot, "farming")) return false;
      if (c.level >= MAX_LEVEL || starsOf(st, slot) < WORKSHOP_COST) return false;
      addStars(st, slot, -WORKSHOP_COST);
      c.level += 1;
      pushLog(st, `${c.name} grew to level ${c.level}.`);
      return true;
    }
    case "end":
      endTurnFor(st);
      return true;
    default:
      return false;
  }
}

/* ================================ bot ==================================== */

/** One full bot turn for slot 1: research, train, then act with every unit. */
export function runBot(st: PolyState): void {
  const me = 1;
  const foe = 0;
  const ai = st.ai;
  const aggr = clamp(ai.aggr ?? 1, 0, 2);
  const trainPace = clamp(ai.train ?? 1, 0, 2);
  const techRush = ai.techRush;
  const reserve = techRush ? 0 : aggr === 0 ? 3 : 2;
  const trainReserve = trainPace === 0 ? 3 : trainPace === 1 ? 1 : 0;

  const techOrder: readonly TechId[] = techRush
    ? ["riding", "smithery", "archery", "farming"]
    : ["riding", "archery", "smithery", "farming"];
  for (const tech of techOrder) {
    if (!hasTech(st, me, tech) && starsOf(st, me) >= TECHS[tech].cost + reserve) {
      techsOf(st, me)[tech] = true;
      addStars(st, me, -TECHS[tech].cost);
      pushLog(st, `${slotName(me)} researched ${TECHS[tech].label}.`);
      break;
    }
  }

  const myCities = st.cities.filter((c) => c.owner === me);
  const limit = myCities.length * (trainPace === 0 ? 2 : trainPace === 1 ? 3 : 4) + (aggr >= 1 ? 1 : 0);
  const trainOrder: readonly UnitKind[] =
    aggr === 0 ? ["warrior", "archer", "rider", "swordsman"] : ["swordsman", "rider", "archer", "warrior"];
  for (const c of myCities) {
    if (st.units.filter((u) => u.owner === me).length >= limit) break;
    const type = trainOrder.find((t) => {
      const spec = UNITS[t];
      return (!spec.tech || hasTech(st, me, spec.tech)) && starsOf(st, me) >= unitCostOf(st, me, t) + trainReserve;
    });
    if (!type) continue;
    const spot = spawnSpot(st, c);
    if (!spot) continue;
    addStars(st, me, -unitCostOf(st, me, type));
    const u = mkUnit(st, me, type, spot.x, spot.y);
    u.moved = true;
    u.attacked = true;
    pushLog(st, `${slotName(me)} trained ${UNITS[type].label} in ${c.name}.`);
  }

  if (hasTech(st, me, "farming")) {
    const cap = myCities.find((c) => c.cap);
    const wsReserve = aggr >= 2 ? 1 : 3;
    if (cap && cap.level < MAX_LEVEL && starsOf(st, me) >= WORKSHOP_COST + wsReserve) {
      addStars(st, me, -WORKSHOP_COST);
      cap.level += 1;
      pushLog(st, `${cap.name} grew to level ${cap.level}.`);
    }
  }

  const pickTarget = (u: Unit): Unit | null => {
    const targets = st.units.filter(
      (f) => f.owner === foe && dist(u.x, u.y, f.x, f.y) <= UNITS[u.t].range,
    );
    targets.sort((a, b) => {
      const ka = previewDamage(st, u, a).hit >= a.hp ? 0 : 1;
      const kb = previewDamage(st, u, b).hit >= b.hp ? 0 : 1;
      return ka - kb || a.hp - b.hp;
    });
    return targets[0] ?? null;
  };

  for (const u of st.units.filter((x) => x.owner === me)) {
    if (st.phase !== "playing") return;
    if (u.hp <= 0 || u.attacked) continue;
    const t0 = pickTarget(u);
    if (t0) {
      doAttack(st, u, t0);
      continue;
    }
    const foes = st.units.filter((f) => f.owner === foe);
    const myCap = st.cities.find((c) => c.cap && c.owner === me);
    const goals: { x: number; y: number; w: number }[] = st.cities
      .filter((c) => c.owner !== me)
      .map((c) => ({ x: c.x, y: c.y, w: c.cap ? 3 : 2 }))
      .concat(foes.map((f) => ({ x: f.x, y: f.y, w: 1 })));
    if (aggr === 0 && myCap) goals.push({ x: myCap.x, y: myCap.y, w: 1.5 });
    if (!goals.length) continue;
    const gd = (x: number, y: number): number => {
      let best = Infinity;
      for (const g of goals) {
        const d = dist(x, y, g.x, g.y) - (g.w || 0) * 0.2;
        if (d < best) best = d;
      }
      return best;
    };
    let best: { x: number; y: number } | null = null;
    let bestScore = -gd(u.x, u.y) * 2;
    for (const p of reachableTiles(st, u)) {
      let sc = -gd(p.x, p.y) * 2;
      const c = cityAt(st, p.x, p.y);
      if (c && c.owner !== me && !unitAt(st, p.x, p.y)) sc += 100 + (c.cap ? 60 : 0);
      for (const f of foes) {
        if (dist(p.x, p.y, f.x, f.y) <= UNITS[u.t].range) {
          sc += aggr >= 2 ? 45 : 30;
          if (previewDamage(st, u, f).hit >= f.hp) sc += 50;
        }
      }
      if (aggr === 0 && myCap && dist(p.x, p.y, myCap.x, myCap.y) > 6) sc -= 8;
      if (sc > bestScore + 0.01) {
        bestScore = sc;
        best = p;
      }
    }
    if (aggr === 0 && best && bestScore < -gd(u.x, u.y) * 2 + 2) {
      /* Passive bot holds position. */
    } else if (best) {
      doMove(st, u, best.x, best.y);
      if (st.phase !== "playing") return;
      if (!u.attacked) {
        const t2 = pickTarget(u);
        if (t2) doAttack(st, u, t2);
      }
    }
  }
}

/* ================================= hint ================================== */

export interface HintMove {
  unitId: number;
  x: number;
  y: number;
  attackId: number | null;
}

/** Suggests a ready unit and the tile (or enemy) it should act on. */
export function hintMove(st: PolyState, slot: number): HintMove | null {
  if (st.phase !== "playing" || st.active !== slot) return null;
  const ready = st.units.filter((u) => u.owner === slot && !u.attacked);
  if (ready.length === 0) return null;
  const enemyCap = st.cities.find((c) => c.cap && c.owner !== slot) ?? null;

  for (const u of ready) {
    const range = UNITS[u.t].range;
    const target = st.units
      .filter((f) => f.owner !== slot && dist(u.x, u.y, f.x, f.y) <= range)
      .sort((a, b) => a.hp - b.hp)[0];
    if (target) return { unitId: u.id, x: target.x, y: target.y, attackId: target.id };
    if (u.moved) continue;
    const reach = reachableTiles(st, u);
    if (enemyCap) {
      const step = reach.find((p) => p.x === enemyCap.x && p.y === enemyCap.y);
      if (step) return { unitId: u.id, x: step.x, y: step.y, attackId: null };
      let best: { x: number; y: number } | null = null;
      let bestDist = dist(u.x, u.y, enemyCap.x, enemyCap.y);
      for (const p of reach) {
        const d = dist(p.x, p.y, enemyCap.x, enemyCap.y);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }
      if (best) return { unitId: u.id, x: best.x, y: best.y, attackId: null };
    }
  }
  const first = ready[0];
  return first ? { unitId: first.id, x: first.x, y: first.y, attackId: null } : null;
}

/* ============================== scoring ================================== */

/** Campaign score: territory, army, treasury and a par-time bonus. */
export function scoreOf(st: PolyState, slot: number): number {
  const cities = myCityCount(st, slot);
  const units = st.units.filter((u) => u.owner === slot).length;
  const par = st.turnLimit > 0 ? Math.max(0, st.turnLimit - st.turn) * 5 : 0;
  return cities * 100 + units * 25 + Math.max(0, starsOf(st, slot)) + par;
}

/* ============================== labels =================================== */

export function objectiveShort(obj: Objective | undefined): string {
  if (!obj) return "Capture the capital";
  if (obj.type === "capture_cities") return `Control ${obj.count ?? 2} cities`;
  if (obj.type === "survive_turns") return `Survive ${obj.turns ?? 20} turns`;
  if (obj.type === "eliminate_units") return "Destroy every enemy unit";
  return "Capture the capital";
}

export function objectiveText(obj: Objective | undefined): string {
  if (!obj) return "Capture the enemy capital.";
  if (obj.type === "capture_cities") return `Control ${obj.count ?? 2} cities (including the ones you own).`;
  if (obj.type === "survive_turns") return `Survive until turn ${obj.turns ?? 20} without losing your capital.`;
  if (obj.type === "eliminate_units") return "Destroy every enemy unit.";
  return "Capture the enemy capital.";
}
