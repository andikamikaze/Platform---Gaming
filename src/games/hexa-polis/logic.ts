/**
 * Hexa Polis - pure rules for a minimalist hex civilization duel.
 *
 * Ported from the legacy `Gaming/hexa-polis.js` pure-rules block. No Phaser,
 * no DOM, no storage: every function only touches the serialisable game state.
 * The map is a radius-5 pointy-top axial hex field (91 hexes) regenerated from
 * a level seed, so every level is deterministic.
 */

export const MAP_R = 5; /* 91 hexes */
export const START_GOLD = 20;
export const CITY_INCOME = 2;
export const CAP_INCOME = 3;
export const HEAL = 8; /* hp restored on a friendly city */
export const WALL_MUL = 1.5; /* defense multiplier inside walls */
export const FOG_UNIT = 2;
export const FOG_CITY = 3;
export const BOT_CAP = 8; /* max units a bot keeps */
export const NEUTRAL = "n";

export type Neutral = typeof NEUTRAL;
export type Terrain = "g" | "f" | "h" | "w" | "m" | "c";
export type FactionId = "imperia" | "crimson" | "sylvari" | "nomad";
export type UnitKind = "warrior" | "archer" | "rider";
export type BuildingKind = "farm" | "wall";
/** Hex/city/unit owner: a player slot, the neutral free cities, or unclaimed. */
export type HexOwner = number | Neutral | null;
export type UnitOwner = number | Neutral;
export type CityOwner = number | Neutral;
/** Axial hex coordinate `[q, r]`. */
export type Qr = readonly [number, number];
export type Rng = () => number;

export interface UnitSpec {
  readonly label: string;
  readonly glyph: string;
  readonly atk: number;
  readonly def: number;
  readonly hp: number;
  readonly move: number;
  readonly range: number;
  readonly cost: number;
}

export const UNITS: Record<UnitKind, UnitSpec> = {
  warrior: { label: "Warrior", glyph: "W", atk: 5, def: 3, hp: 20, move: 2, range: 1, cost: 15 },
  archer: { label: "Archer", glyph: "A", atk: 4, def: 1, hp: 12, move: 2, range: 2, cost: 25 },
  rider: { label: "Rider", glyph: "R", atk: 6, def: 2, hp: 16, move: 3, range: 1, cost: 30 },
};
export const UNIT_KINDS: readonly UnitKind[] = ["warrior", "archer", "rider"];

export interface FactionSpec {
  readonly name: string;
  readonly color: string;
  readonly bonus: string;
}

export const FACTIONS: Record<FactionId, FactionSpec> = {
  imperia: { name: "Imperia", color: "#3b82f6", bonus: "+1 gold from every city." },
  crimson: { name: "Crimson Clan", color: "#ef4444", bonus: "+1 attack for all units." },
  sylvari: { name: "Sylvari", color: "#10b981", bonus: "Forests cost only 1 move." },
  nomad: { name: "Nomad Riders", color: "#f59e0b", bonus: "+1 movement for all units." },
};
export const FACTION_IDS: readonly FactionId[] = ["imperia", "crimson", "sylvari", "nomad"];

export interface BuildingSpec {
  readonly label: string;
  readonly max: number;
  readonly base: number;
  readonly effect: string;
}

export const BUILDINGS: Record<BuildingKind, BuildingSpec> = {
  farm: { label: "Farm", max: 3, base: 20, effect: "+1 gold per turn" },
  wall: { label: "Wall", max: 1, base: 25, effect: "+50% defense here" },
};
export const BUILDING_KINDS: readonly BuildingKind[] = ["farm", "wall"];

/** Plain, serialisable level payload (shape shared by static and endless levels). */
export interface HexaLevelData {
  id: number;
  name: string;
  seed: number;
  playerFaction: FactionId;
  botFaction: FactionId;
  startGold: number;
  botStartGold: number;
  botCap: number;
  botAggro: number;
  extraEnemy: number;
  extraPlayer: number;
  targetTurns: number;
  neutralGuards: boolean;
  endless?: boolean;
}

export interface HexCell {
  q: number;
  r: number;
  t: Terrain;
  owner: HexOwner;
}

export interface City {
  q: number;
  r: number;
  key: string;
  owner: CityOwner;
  cap: number | null;
  farm: number;
  wall: number;
}

export interface Unit {
  id: number;
  kind: UnitKind;
  owner: UnitOwner;
  q: number;
  r: number;
  hp: number;
  maxHp: number;
  moved: boolean;
  acted: boolean;
  fresh: boolean;
  guard?: boolean;
}

export interface PlayerInfo {
  faction: FactionId;
  gold: number;
  bot: boolean;
}

export interface HexaState {
  phase: "play" | "over";
  seed: number;
  turn: number;
  current: number;
  firstSlot: number;
  connToSlot: readonly [number, number];
  players: PlayerInfo[];
  hexes: Record<string, HexCell>;
  cities: City[];
  units: Unit[];
  nextId: number;
  explored: Record<number, Record<string, boolean>>;
  reveal: Record<number, boolean>;
  god: Record<number, boolean>;
  winner: number | null;
  reason: string;
  msg: string;
  levelNum: number;
  levelName: string;
  targetTurns: number;
  botCap: number;
  botAggro: number;
  endless: boolean;
  cheated: boolean;
}

export interface HexMap {
  hexes: Record<string, HexCell>;
  caps: [Qr, Qr];
  neutrals: Qr[];
}

/* -------------------------------- hex math -------------------------------- */

export function key(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseKey(k: string): Qr {
  const comma = k.indexOf(",");
  return [Number(k.slice(0, comma)), Number(k.slice(comma + 1))];
}

export function hexNeighbors(q: number, r: number): Qr[] {
  return [
    [q + 1, r],
    [q + 1, r - 1],
    [q, r - 1],
    [q - 1, r],
    [q - 1, r + 1],
    [q, r + 1],
  ];
}

export function hexDist(a: Qr, b: Qr): number {
  const dq = a[0] - b[0];
  const dr = a[1] - b[1];
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function terrainMul(t: Terrain): number {
  return t === "f" ? 1.25 : t === "h" ? 1.4 : 1;
}

export function baseMoveCost(t: Terrain): number {
  return t === "f" ? 2 : t === "w" || t === "m" ? Infinity : 1;
}

export function moveCostFor(state: HexaState, owner: UnitOwner, t: Terrain): number {
  if (t === "f" && typeof owner === "number" && playerAt(state, owner).faction === "sylvari") {
    return 1;
  }
  return baseMoveCost(t);
}

/** Polytopia-style punchy combat: fights end in 2-3 hits. */
export function dmg(atk: number, defEff: number): number {
  return Math.max(1, Math.round((4.5 * atk * atk) / (atk + defEff)));
}

export function counterDmg(dealt: number): number {
  return Math.max(1, Math.round(dealt / 2));
}

export function atkOf(state: HexaState, u: Unit): number {
  const bonus =
    typeof u.owner === "number" && playerAt(state, u.owner).faction === "crimson" ? 1 : 0;
  return UNITS[u.kind].atk + bonus;
}

export function moveOf(state: HexaState, u: Unit): number {
  const bonus =
    typeof u.owner === "number" && playerAt(state, u.owner).faction === "nomad" ? 1 : 0;
  return UNITS[u.kind].move + bonus;
}

export function compass(q: number, r: number): string {
  const x = Math.sqrt(3) * (q + r / 2);
  const y = 1.5 * r;
  const angle = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const names = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
  return names[Math.round(angle / 45) % 8] ?? "east";
}

/* ------------------------------- seeded rng -------------------------------- */

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function eachHex(radius: number, fn: (q: number, r: number) => void): void {
  for (let q = -radius; q <= radius; q += 1) {
    for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r += 1) {
      fn(q, r);
    }
  }
}

/* --------------------------- random map generator --------------------------- */

function tryMap(rng: Rng, safe: boolean): HexMap | null {
  const hexes: Record<string, HexCell> = {};
  const all: Qr[] = [];
  eachHex(MAP_R, (q, r) => {
    const x = rng();
    let t: Terrain;
    if (safe) t = x < 0.2 ? "f" : x < 0.35 ? "h" : "g";
    else t = x < 0.42 ? "g" : x < 0.62 ? "f" : x < 0.78 ? "h" : x < 0.89 ? "w" : "m";
    hexes[key(q, r)] = { q, r, t, owner: null };
    all.push([q, r]);
  });
  const pass = (t: Terrain): boolean => t !== "w" && t !== "m";
  const ring = all.filter((cell) => hexDist(cell, [0, 0]) === MAP_R - 1);
  const a = ring[Math.floor(rng() * ring.length)];
  if (!a) return null;
  const far = ring.filter((cell) => hexDist(cell, a) >= 2 * (MAP_R - 1) - 2);
  if (!far.length) return null;
  const b = far[Math.floor(rng() * far.length)];
  if (!b) return null;
  const inner = all.filter((cell) => {
    const d = hexDist(cell, [0, 0]);
    return d >= 2 && d <= 3;
  });
  for (let i = inner.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = inner[i];
    const other = inner[j];
    if (tmp === undefined || other === undefined) continue;
    inner[i] = other;
    inner[j] = tmp;
  }
  const neutrals: Qr[] = [];
  for (const cell of inner) {
    if (neutrals.length >= 3) break;
    if (
      hexDist(cell, a) >= 2 &&
      hexDist(cell, b) >= 2 &&
      neutrals.every((n) => hexDist(cell, n) >= 2)
    ) {
      neutrals.push(cell);
    }
  }
  if (neutrals.length < 3) return null;
  const cities: Qr[] = [a, b, ...neutrals];
  for (const c of cities) {
    const cell = hexes[key(c[0], c[1])];
    if (cell) cell.t = "c";
    for (const n of hexNeighbors(c[0], c[1])) {
      const neighbor = hexes[key(n[0], n[1])];
      if (neighbor && !pass(neighbor.t)) neighbor.t = "g";
    }
  }
  /* BFS: every city must be reachable from capital a */
  const seen: Record<string, boolean> = { [key(a[0], a[1])]: true };
  const stack: Qr[] = [a];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur) continue;
    for (const n of hexNeighbors(cur[0], cur[1])) {
      const k = key(n[0], n[1]);
      const cell = hexes[k];
      if (cell && !seen[k] && pass(cell.t)) {
        seen[k] = true;
        stack.push(n);
      }
    }
  }
  if (!cities.every((c) => seen[key(c[0], c[1])])) return null;
  if (Object.values(hexes).filter((cell) => pass(cell.t)).length < 50) return null;
  for (const cap of [a, b]) {
    const room = all.filter((cell) => {
      const h = hexes[key(cell[0], cell[1])];
      return hexDist(cell, cap) <= 2 && h !== undefined && pass(h.t);
    }).length;
    if (room < 10) return null;
  }
  return { hexes, caps: [a, b], neutrals };
}

/** Deterministic map for a seed; retries then falls back to a blocker-free map. */
export function generateMap(seed: number): HexMap {
  for (let att = 0; att < 80; att += 1) {
    const map = tryMap(mulberry32(seed + att * 7919), false);
    if (map) return map;
  }
  const fallback = tryMap(mulberry32(seed), true);
  if (!fallback) throw new Error(`Could not generate a hex map for seed ${seed}`);
  return fallback;
}

/* ------------------------------ state helpers ------------------------------- */

export function playerAt(state: HexaState, slot: number): PlayerInfo {
  const player = state.players[slot];
  if (!player) throw new Error(`No player at slot ${slot}`);
  return player;
}

export function unitAt(state: HexaState, k: string): Unit | null {
  return state.units.find((u) => u.hp > 0 && key(u.q, u.r) === k) ?? null;
}

export function cityAt(state: HexaState, k: string): City | null {
  return state.cities.find((c) => c.key === k) ?? null;
}

export function byId(state: HexaState, id: number): Unit | null {
  return state.units.find((u) => u.id === id) ?? null;
}

export function unitsOf(state: HexaState, owner: UnitOwner): Unit[] {
  return state.units.filter((u) => u.hp > 0 && u.owner === owner);
}

export function citiesOf(state: HexaState, owner: CityOwner): City[] {
  return state.cities.filter((c) => c.owner === owner);
}

export function spawnUnit(
  state: HexaState,
  owner: UnitOwner,
  kind: UnitKind,
  q: number,
  r: number,
  acted: boolean,
): Unit {
  const spec = UNITS[kind];
  const unit: Unit = {
    id: state.nextId++,
    kind,
    owner,
    q,
    r,
    hp: spec.hp,
    maxHp: spec.hp,
    moved: acted,
    acted,
    fresh: acted,
  };
  state.units.push(unit);
  return unit;
}

/* Dijkstra over move costs; enemy bodies block, friendly bodies pass through. */
export function unitReach(state: HexaState, from: Qr, movePts: number, owner: UnitOwner): Qr[] {
  const start = key(from[0], from[1]);
  const body: Record<string, Unit> = {};
  for (const u of state.units) {
    if (u.hp > 0) body[key(u.q, u.r)] = u;
  }
  const startUnit = body[start];
  const own: UnitOwner = startUnit ? startUnit.owner : owner;
  const dist: Record<string, number> = { [start]: 0 };
  const frontier: string[] = [start];
  while (frontier.length > 0) {
    let bestIndex = 0;
    for (let i = 1; i < frontier.length; i += 1) {
      const a = frontier[i];
      const b = frontier[bestIndex];
      if (a !== undefined && b !== undefined && (dist[a] ?? Infinity) < (dist[b] ?? Infinity)) {
        bestIndex = i;
      }
    }
    const cur = frontier.splice(bestIndex, 1)[0];
    if (cur === undefined) continue;
    const curDist = dist[cur];
    if (curDist === undefined) continue;
    const [cq, cr] = parseKey(cur);
    for (const n of hexNeighbors(cq, cr)) {
      const k = key(n[0], n[1]);
      const cell = state.hexes[k];
      if (!cell) continue;
      const nextDist = curDist + moveCostFor(state, own, cell.t);
      if (nextDist > movePts) continue;
      const occ = body[k];
      if (occ && occ.owner !== own) continue;
      if (dist[k] === undefined || nextDist < (dist[k] ?? Infinity)) {
        dist[k] = nextDist;
        frontier.push(k);
      }
    }
  }
  return Object.keys(dist)
    .filter((k) => k !== start && !body[k])
    .map((k) => parseKey(k));
}

export function incomeOf(state: HexaState, slot: number): number {
  let gold = 0;
  const faction = playerAt(state, slot).faction;
  for (const c of state.cities) {
    if (c.owner !== slot) continue;
    gold += (c.cap === slot ? CAP_INCOME : CITY_INCOME) + c.farm + (faction === "imperia" ? 1 : 0);
  }
  return gold;
}

/* Unclaimed land beside your cities joins your realm (contested stays free). */
export function territoryUpdate(state: HexaState, slot: number): void {
  const mine = citiesOf(state, slot);
  const others = state.cities.filter((c) => c.owner !== slot);
  for (const c of mine) {
    const ownHex = state.hexes[c.key];
    if (ownHex) ownHex.owner = slot;
    for (const n of hexNeighbors(c.q, c.r)) {
      const cell = state.hexes[key(n[0], n[1])];
      if (!cell || cell.owner !== null) continue;
      if (others.some((o) => hexDist([o.q, o.r], n) <= 1)) continue;
      cell.owner = slot;
    }
  }
}

function exploredOf(state: HexaState, slot: number): Record<string, boolean> {
  const existing = state.explored[slot];
  if (existing) return existing;
  const created: Record<string, boolean> = {};
  state.explored[slot] = created;
  return created;
}

function revealOf(state: HexaState, slot: number): boolean {
  return state.reveal[slot] ?? false;
}

function godOf(state: HexaState, slot: number): boolean {
  return state.god[slot] ?? false;
}

export function visibleNow(state: HexaState, slot: number): Record<string, boolean> {
  const vis: Record<string, boolean> = {};
  if (revealOf(state, slot)) {
    for (const k of Object.keys(state.hexes)) vis[k] = true;
    return vis;
  }
  const keys = Object.keys(state.hexes);
  for (const u of unitsOf(state, slot)) {
    for (const k of keys) {
      const cell = state.hexes[k];
      if (cell && hexDist([cell.q, cell.r], [u.q, u.r]) <= FOG_UNIT) vis[k] = true;
    }
  }
  for (const c of citiesOf(state, slot)) {
    for (const k of keys) {
      const cell = state.hexes[k];
      if (cell && hexDist([cell.q, cell.r], [c.q, c.r]) <= FOG_CITY) vis[k] = true;
    }
  }
  return vis;
}

export function updateExplored(state: HexaState): void {
  if (!state.hexes) return;
  for (const s of [0, 1]) {
    const player = state.players[s];
    if (!player || player.bot) continue;
    const vis = visibleNow(state, s);
    const explored = exploredOf(state, s);
    for (const k of Object.keys(vis)) explored[k] = true;
  }
}

export function captureCity(state: HexaState, city: City, slot: number): void {
  city.owner = slot;
  const cell = state.hexes[city.key];
  if (cell) cell.owner = slot;
  territoryUpdate(state, slot);
}

export interface StrikeResult {
  dealt: number;
  counter: number;
  slain: boolean;
  attackerSlain: boolean;
}

/* One strike, unit vs unit, with counterattack; god-mode cheats honored. */
export function resolveStrike(state: HexaState, attacker: Unit, target: Unit): StrikeResult {
  const tKey = key(target.q, target.r);
  const targetHex = state.hexes[tKey];
  const targetCity = cityAt(state, tKey);
  const defEff =
    UNITS[target.kind].def *
    terrainMul(targetHex ? targetHex.t : "g") *
    (targetCity && targetCity.owner === target.owner && targetCity.wall > 0 ? WALL_MUL : 1);
  let dealt = dmg(atkOf(state, attacker), defEff);
  if (typeof target.owner === "number" && godOf(state, target.owner)) dealt = 0;
  target.hp -= dealt;
  attacker.acted = true;
  attacker.moved = true;
  let counter = 0;
  if (
    target.hp > 0 &&
    hexDist([target.q, target.r], [attacker.q, attacker.r]) <= UNITS[target.kind].range
  ) {
    const aKey = key(attacker.q, attacker.r);
    const attackerHex = state.hexes[aKey];
    const attackerCity = cityAt(state, aKey);
    const aDef =
      UNITS[attacker.kind].def *
      terrainMul(attackerHex ? attackerHex.t : "g") *
      (attackerCity && attackerCity.owner === attacker.owner && attackerCity.wall > 0 ? WALL_MUL : 1);
    counter = counterDmg(dmg(atkOf(state, target), aDef));
    if (typeof attacker.owner === "number" && godOf(state, attacker.owner)) counter = 0;
    attacker.hp -= counter;
  }
  const slain = target.hp <= 0;
  const attackerSlain = attacker.hp <= 0;
  state.units = state.units.filter((u) => u.hp > 0);
  return { dealt, counter, slain, attackerSlain };
}

export function beginTurn(state: HexaState, slot: number): void {
  playerAt(state, slot).gold += incomeOf(state, slot);
  for (const u of unitsOf(state, slot)) {
    u.moved = false;
    u.acted = false;
    u.fresh = false;
    const c = cityAt(state, key(u.q, u.r));
    if (c && c.owner === slot && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + HEAL);
  }
  territoryUpdate(state, slot);
}

export function passTurn(state: HexaState): void {
  state.current = 1 - state.current;
  if (state.current === state.firstSlot) state.turn += 1;
  beginTurn(state, state.current);
}

export function freeSpotNear(state: HexaState, city: City): Qr | null {
  if (!unitAt(state, city.key)) return [city.q, city.r];
  const options = unitReach(state, [city.q, city.r], 2, city.owner).sort(
    (a, b) => hexDist(a, [city.q, city.r]) - hexDist(b, [city.q, city.r]),
  );
  return options[0] ?? null;
}

export function checkEnd(state: HexaState): void {
  if (state.phase !== "play") return;
  for (const s of [0, 1]) {
    const cap = state.cities.find((c) => c.cap === s);
    if (cap && cap.owner !== s) {
      state.phase = "over";
      state.winner = 1 - s;
      const name = FACTIONS[playerAt(state, s).faction].name;
      state.reason = `The ${name} capital has fallen.`;
      state.msg = state.reason;
      return;
    }
  }
}

export function myTurn(state: HexaState, slot: number): boolean {
  return state.phase === "play" && state.current === slot && !playerAt(state, slot).bot;
}

/* ---------------------------------- bot ------------------------------------ */

function aiPick(targets: readonly Unit[]): Unit | null {
  let best: Unit | null = null;
  let bestScore = Infinity;
  for (const t of targets) {
    if (!t || t.hp <= 0) continue;
    const score = t.hp + 2 * UNITS[t.kind].def;
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

function botUnitAct(state: HexaState, u: Unit): void {
  const range = UNITS[u.kind].range;
  const foes = state.units.filter((t) => t.hp > 0 && t.owner !== u.owner);
  const reach = unitReach(state, [u.q, u.r], moveOf(state, u), u.owner);
  const spots: Qr[] = [[u.q, u.r], ...reach];
  const openCities = state.cities.filter((c) => c.owner !== u.owner && !unitAt(state, c.key));
  const stepTo = (c: City): void => {
    u.q = c.q;
    u.r = c.r;
    u.moved = true;
    u.acted = true;
    captureCity(state, c, typeof u.owner === "number" ? u.owner : 0);
  };
  /* 1. instant win: reachable enemy capital */
  const capWin = openCities.find(
    (c) => c.cap !== null && c.cap !== u.owner && spots.some((s) => s[0] === c.q && s[1] === c.r),
  );
  if (capWin) {
    stepTo(capWin);
    return;
  }
  /* 2. attack the weakest reachable foe from the best defensive spot */
  const attackable = foes.filter((f) => spots.some((s) => hexDist(s, [f.q, f.r]) <= range));
  const target = aiPick(attackable);
  if (target) {
    let pos: Qr = [u.q, u.r];
    let mul = -1;
    for (const s of spots) {
      if (hexDist(s, [target.q, target.r]) > range) continue;
      const cell = state.hexes[key(s[0], s[1])];
      const c = cityAt(state, key(s[0], s[1]));
      const m =
        terrainMul(cell ? cell.t : "g") *
        (c && c.owner === u.owner && c.wall > 0 ? WALL_MUL : 1);
      if (m > mul) {
        mul = m;
        pos = s;
      }
    }
    if (pos[0] !== u.q || pos[1] !== u.r) {
      u.q = pos[0];
      u.r = pos[1];
      u.moved = true;
    }
    resolveStrike(state, u, target);
    return;
  }
  /* 3. grab any reachable open city */
  const grab = openCities.find((c) => spots.some((s) => s[0] === c.q && s[1] === c.r));
  if (grab) {
    stepTo(grab);
    return;
  }
  /* 4. advance toward the nearest enemy city (capital weighted) or unit */
  let goal: Qr | null = null;
  let goalDist = Infinity;
  for (const c of state.cities) {
    if (c.owner === u.owner) continue;
    const d = hexDist([u.q, u.r], [c.q, c.r]) - (c.cap !== null ? 1 : 0);
    if (d < goalDist) {
      goalDist = d;
      goal = [c.q, c.r];
    }
  }
  for (const f of foes) {
    const d = hexDist([u.q, u.r], [f.q, f.r]);
    if (d < goalDist) {
      goalDist = d;
      goal = [f.q, f.r];
    }
  }
  if (!goal) return;
  let best: Qr = [u.q, u.r];
  let bestDist = hexDist([u.q, u.r], goal);
  const startCell = state.hexes[key(u.q, u.r)];
  let bestMul = terrainMul(startCell ? startCell.t : "g");
  for (const s of spots) {
    const cell = state.hexes[key(s[0], s[1])];
    const d = hexDist(s, goal);
    const m = terrainMul(cell ? cell.t : "g");
    if (d < bestDist || (d === bestDist && m > bestMul)) {
      bestDist = d;
      best = s;
      bestMul = m;
    }
  }
  if (best[0] !== u.q || best[1] !== u.r) {
    u.q = best[0];
    u.r = best[1];
    u.moved = true;
    const c = cityAt(state, key(u.q, u.r));
    if (c && c.owner !== u.owner) {
      captureCity(state, c, typeof u.owner === "number" ? u.owner : 0);
      u.acted = true;
    }
  }
}

/** Runs one full bot turn (training + every ready unit acts). Deterministic with `rng`. */
export function botTurn(state: HexaState, slot: number, rng: Rng): string {
  let trained = 0;
  const capLimit = state.botCap || BOT_CAP;
  const aggro = typeof state.botAggro === "number" ? state.botAggro : 0.55;
  for (const city of citiesOf(state, slot)) {
    if (unitsOf(state, slot).length >= capLimit) continue;
    const gold = playerAt(state, slot).gold;
    const roll = rng();
    let kind: UnitKind | null = null;
    const riderCut = Math.max(0.15, Math.min(0.6, aggro - 0.2));
    const archerCut = Math.max(riderCut + 0.1, Math.min(0.85, aggro + 0.1));
    if (gold >= UNITS.rider.cost && roll < riderCut) kind = "rider";
    else if (gold >= UNITS.archer.cost && roll < archerCut) kind = "archer";
    else if (gold >= UNITS.warrior.cost && roll < Math.max(0.45, aggro)) kind = "warrior";
    if (!kind && gold >= UNITS.warrior.cost && aggro > 0.7) kind = "warrior";
    if (!kind) continue;
    const spot = freeSpotNear(state, city);
    if (!spot) continue;
    playerAt(state, slot).gold -= UNITS[kind].cost;
    spawnUnit(state, slot, kind, spot[0], spot[1], true);
    trained += 1;
  }
  for (const unit of unitsOf(state, slot).slice()) {
    if (unit.acted || unit.hp <= 0) continue;
    botUnitAct(state, unit);
  }
  state.units = state.units.filter((u) => u.hp > 0);
  const name = FACTIONS[playerAt(state, slot).faction].name;
  return name + (trained ? ` trained ${trained} unit${trained > 1 ? "s" : ""}.` : " advances.");
}

/* --------------------------------- cheats ---------------------------------- */

export type CheatKind = "gold" | "heal" | "reveal" | "weaken" | "god";

export function applyCheat(state: HexaState, slot: number, kind: string): void {
  state.cheated = true;
  if (kind === "gold") {
    playerAt(state, slot).gold += 250;
    state.msg = "Cheat: +250 gold.";
  } else if (kind === "heal") {
    for (const u of unitsOf(state, slot)) u.hp = u.maxHp;
    state.msg = "Cheat: all units healed.";
  } else if (kind === "reveal") {
    state.reveal[slot] = true;
    const explored = exploredOf(state, slot);
    for (const k of Object.keys(state.hexes)) explored[k] = true;
    state.msg = "Cheat: map revealed.";
  } else if (kind === "weaken") {
    for (const u of state.units) {
      if (u.owner !== slot && u.hp > 0) u.hp = Math.max(1, Math.ceil(u.hp / 2));
    }
    state.msg = "Cheat: enemy HP halved.";
  } else if (kind === "god") {
    state.god[slot] = !godOf(state, slot);
    state.msg = `Cheat: god mode ${state.god[slot] ? "ON" : "OFF"}.`;
  }
}

/* --------------------------------- actions --------------------------------- */

export type HexaAction =
  | { type: "move"; id: number; q: number; r: number }
  | { type: "attack"; id: number; targetId: number }
  | { type: "train"; key: string; kind: UnitKind }
  | { type: "build"; key: string; b: BuildingKind }
  | { type: "end" }
  | { type: "cheat"; kind: CheatKind };

/** Applies one player action. Returns true when the state changed. */
export function applyAction(state: HexaState, slot: number, action: HexaAction): boolean {
  if (state.phase !== "play") return false;
  if (action.type === "cheat") {
    applyCheat(state, slot, action.kind);
    return true;
  }
  if (state.current !== slot || playerAt(state, slot).bot) return false;

  if (action.type === "move") {
    const unit = byId(state, action.id);
    if (!unit || unit.owner !== slot || unit.moved || unit.acted) return false;
    const reach = unitReach(state, [unit.q, unit.r], moveOf(state, unit), slot);
    if (!reach.some((p) => p[0] === action.q && p[1] === action.r)) return false;
    unit.q = action.q;
    unit.r = action.r;
    unit.moved = true;
    const city = cityAt(state, key(unit.q, unit.r));
    if (city && city.owner !== slot) {
      captureCity(state, city, slot);
      unit.acted = true;
      state.msg = city.cap !== null ? "Enemy capital captured!" : "City captured! Its buildings are yours.";
    } else {
      state.msg = "Moved.";
    }
  } else if (action.type === "attack") {
    const unit = byId(state, action.id);
    const target = byId(state, action.targetId);
    if (!unit || !target || unit.owner !== slot || unit.acted || target.owner === slot || target.hp <= 0) {
      return false;
    }
    if (hexDist([unit.q, unit.r], [target.q, target.r]) > UNITS[unit.kind].range) return false;
    const visible = visibleNow(state, slot)[key(target.q, target.r)];
    if (!visible) return false;
    const res = resolveStrike(state, unit, target);
    state.msg = res.slain
      ? `Enemy destroyed for ${res.dealt} damage.`
      : `Hit ${res.dealt}${res.counter ? `, took ${res.counter} back` : ""}.`;
    if (res.attackerSlain) state.msg += " Your unit fell.";
  } else if (action.type === "train") {
    const city = cityAt(state, action.key);
    const spec = UNITS[action.kind];
    if (!city || !spec || city.owner !== slot) return false;
    if (playerAt(state, slot).gold < spec.cost) {
      state.msg = "Not enough gold.";
      return false;
    }
    const spot = freeSpotNear(state, city);
    if (!spot) {
      state.msg = "No free tile near this city.";
      return false;
    }
    playerAt(state, slot).gold -= spec.cost;
    spawnUnit(state, slot, action.kind, spot[0], spot[1], true);
    state.msg = `${spec.label} ready next turn.`;
  } else if (action.type === "build") {
    const city = cityAt(state, action.key);
    const building = BUILDINGS[action.b];
    if (!city || !building || city.owner !== slot || city[action.b] >= building.max) return false;
    const cost = building.base * (city[action.b] + 1);
    if (playerAt(state, slot).gold < cost) {
      state.msg = "Not enough gold.";
      return false;
    }
    playerAt(state, slot).gold -= cost;
    city[action.b] += 1;
    state.msg = `${building.label} built (Lv ${city[action.b]}).`;
  } else if (action.type === "end") {
    passTurn(state);
    state.msg = `${FACTIONS[playerAt(state, state.current).faction].name} to move.`;
  } else {
    return false;
  }

  checkEnd(state);
  return true;
}

/* ------------------------------ extra helpers ------------------------------- */

/** Live realm score; recorded as "best" on a clean victory. */
export function scoreOf(state: HexaState, slot: number): number {
  const cities = citiesOf(state, slot);
  const units = unitsOf(state, slot);
  const buildings = cities.reduce((sum, c) => sum + c.farm * 25 + c.wall * 40, 0);
  const parBonus = Math.max(0, (state.targetTurns || 0) - state.turn) * 5;
  return cities.length * 100 + units.length * 25 + Math.max(0, playerAt(state, slot).gold) + buildings + parBonus;
}

export interface HintMove {
  unitId: number;
  q: number;
  r: number;
  attackId?: number;
}

/** Suggests a ready unit and the hex (or enemy) it should act on. */
export function hintMove(state: HexaState, slot: number): HintMove | null {
  if (state.phase !== "play") return null;
  const ready = unitsOf(state, slot).filter((u) => !u.acted);
  if (ready.length === 0) return null;
  const enemyCap = state.cities.find((c) => c.cap !== null && c.cap !== slot) ?? null;
  const capital: Qr | null = enemyCap ? [enemyCap.q, enemyCap.r] : null;
  let fallback: HintMove | null = null;

  for (const unit of ready) {
    const reach = unit.moved ? [] : unitReach(state, [unit.q, unit.r], moveOf(state, unit), slot);
    const spots: Qr[] = [[unit.q, unit.r], ...reach];
    const range = UNITS[unit.kind].range;
    const foes = state.units.filter((t) => t.hp > 0 && t.owner !== slot);
    const weakest = foes
      .filter((t) => spots.some((s) => hexDist(s, [t.q, t.r]) <= range))
      .sort((a, b) => a.hp - b.hp)[0];
    if (weakest) return { unitId: unit.id, q: weakest.q, r: weakest.r, attackId: weakest.id };
    if (capital && enemyCap && !unitAt(state, enemyCap.key)) {
      const step = reach.find((s) => s[0] === capital[0] && s[1] === capital[1]);
      if (step) return { unitId: unit.id, q: step[0], r: step[1] };
    }
    if (capital) {
      let best: Qr | null = null;
      let bestDist = hexDist([unit.q, unit.r], capital);
      for (const s of reach) {
        const d = hexDist(s, capital);
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
      if (best && !fallback) fallback = { unitId: unit.id, q: best[0], r: best[1] };
    }
  }
  if (fallback) return fallback;
  const first = ready[0];
  return first ? { unitId: first.id, q: first.q, r: first.r } : null;
}

export interface NewGameOptions {
  /** Faction chosen by the player; overrides the level default. */
  playerFaction?: FactionId | null;
  /** Deterministic RNG override (defaults to a seeded RNG from the level seed). */
  rng?: Rng;
}

function firstOtherFaction(faction: FactionId): FactionId {
  return FACTION_IDS.find((id) => id !== faction) ?? "imperia";
}

function placeExtraUnits(state: HexaState, owner: number, count: number): void {
  const cap = state.cities.find((c) => c.cap === owner);
  if (!cap || count <= 0) return;
  const kinds: UnitKind[] = ["warrior", "archer", "rider", "warrior", "archer", "rider"];
  let placed = 0;
  const candidates: [number, number, number][] = [];
  const seen: Record<string, boolean> = {};
  const push = (q: number, r: number): void => {
    const k = key(q, r);
    if (seen[k]) return;
    seen[k] = true;
    const cell = state.hexes[k];
    if (!cell) return;
    if (baseMoveCost(cell.t) === Infinity) return;
    if (unitAt(state, k)) return;
    if (cityAt(state, k)) return;
    candidates.push([q, r, hexDist([q, r], [cap.q, cap.r])]);
  };
  for (const n of hexNeighbors(cap.q, cap.r)) push(n[0], n[1]);
  for (const k of Object.keys(state.hexes)) {
    const cell = state.hexes[k];
    if (cell) push(cell.q, cell.r);
  }
  candidates.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
  for (let i = 0; i < candidates.length && placed < count; i += 1) {
    const spot = candidates[i];
    if (!spot) continue;
    const kind = kinds[placed % kinds.length] ?? "warrior";
    spawnUnit(state, owner, kind, spot[0], spot[1], false);
    placed += 1;
  }
}

/** Builds a match for one level. Deterministic for a given level (and faction). */
export function newGame(level: HexaLevelData, options: NewGameOptions = {}): HexaState {
  const seed = level.seed >>> 0;
  const gen = generateMap(seed);
  const rng = options.rng ?? mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const connToSlot: [number, number] = rng() < 0.5 ? [0, 1] : [1, 0];
  const hostSlot = connToSlot[0];
  const guestSlot = connToSlot[1];
  const humanFaction = options.playerFaction ?? level.playerFaction;
  const hostInfo: PlayerInfo = { faction: humanFaction, gold: level.startGold, bot: false };
  const guestInfo: PlayerInfo = {
    faction: level.botFaction === humanFaction ? firstOtherFaction(humanFaction) : level.botFaction,
    gold: level.botStartGold,
    bot: true,
  };
  const players: PlayerInfo[] = [];
  players[hostSlot] = hostInfo;
  players[guestSlot] = guestInfo;

  const hexes = gen.hexes;
  const cities: City[] = [];
  gen.caps.forEach((p, i) => {
    const k = key(p[0], p[1]);
    const cell = hexes[k];
    if (!cell) throw new Error(`Capital hex missing at ${k}`);
    cities.push({ q: p[0], r: p[1], key: k, owner: i, cap: i, farm: 0, wall: 0 });
    cell.owner = i;
  });
  for (const p of gen.neutrals) {
    const k = key(p[0], p[1]);
    const cell = hexes[k];
    if (!cell) throw new Error(`Neutral city hex missing at ${k}`);
    cities.push({ q: p[0], r: p[1], key: k, owner: NEUTRAL, cap: null, farm: 0, wall: 0 });
    cell.owner = NEUTRAL;
  }

  const firstSlot = rng() < 0.5 ? 0 : 1;
  const state: HexaState = {
    phase: "play",
    seed,
    turn: 1,
    current: firstSlot,
    firstSlot,
    connToSlot,
    players,
    hexes,
    cities,
    units: [],
    nextId: 1,
    explored: {},
    reveal: {},
    god: {},
    winner: null,
    reason: "",
    msg: "",
    levelNum: level.id,
    levelName: level.name,
    targetTurns: level.targetTurns || 0,
    botCap: level.botCap || BOT_CAP,
    botAggro: typeof level.botAggro === "number" ? level.botAggro : 0.55,
    endless: Boolean(level.endless),
    cheated: false,
  };
  for (const s of [0, 1]) {
    const cap = cities.find((c) => c.cap === s);
    if (!cap) throw new Error(`No capital for slot ${s}`);
    spawnUnit(state, s, "warrior", cap.q, cap.r, false);
  }
  if (level.neutralGuards !== false) {
    for (const c of cities.filter((c) => c.owner === NEUTRAL)) {
      const guard = spawnUnit(state, NEUTRAL, "warrior", c.q, c.r, true);
      guard.guard = true;
    }
  }
  if (level.extraEnemy > 0) placeExtraUnits(state, guestSlot, level.extraEnemy);
  if (level.extraPlayer > 0) placeExtraUnits(state, hostSlot, level.extraPlayer);
  territoryUpdate(state, 0);
  territoryUpdate(state, 1);
  beginTurn(state, firstSlot);
  updateExplored(state);
  return state;
}
