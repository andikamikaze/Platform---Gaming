/*
 * Pure Bunker Prepper rules, ported from Gaming/bunker-prepper.js.
 * No Phaser, no DOM: the scene, the session and the level validator all reuse
 * this module. State is plain serialisable data and the RNG lives in the state
 * so a match replays deterministically from its seed.
 */

export const W = 26;
export const H = 12;
export const SURF = 3;
export const HOUSES: ReadonlyArray<readonly [number, number]> = [
  [2, 5],
  [20, 23],
];

/** Max walk steps in one turn. */
export const STRIDE = 5;
export const ACTION_MIN = 60;
export const REST_MIN = 360;
export const DIG_TARGET = 6;
export const CAP_BASE = 24;
export const CAP_STORAGE = 16;

export type Resource = "wood" | "metal" | "stone" | "food";
export const RES: readonly Resource[] = ["wood", "metal", "stone", "food"];
export type RawResource = "wood" | "metal" | "stone";
export const RAW_RES: readonly RawResource[] = ["wood", "metal", "stone"];
export type ResourceMap = Record<Resource, number>;

export type FacilityId = "storage" | "bed" | "generator" | "farm" | "radio";
export const FIDS: readonly FacilityId[] = ["storage", "bed", "generator", "farm", "radio"];
export const COSTS: Record<FacilityId, Partial<ResourceMap>> = {
  storage: { wood: 5, stone: 5 },
  bed: { wood: 6 },
  generator: { metal: 4, stone: 4 },
  farm: { wood: 4, metal: 2 },
  radio: { metal: 3, stone: 2 },
};

export const TARGETS: ResourceMap = { food: 12, wood: 10, metal: 8, stone: 8 };
const NEED_MIN: Record<RawResource, number> = { wood: 30, metal: 22, stone: 24 };

export type NodeType = "tree" | "scrap" | "rocks" | "bush";
export const NODE_RES: Record<NodeType, Resource> = {
  tree: "wood",
  scrap: "metal",
  rocks: "stone",
  bush: "food",
};
export const NODE_LABEL: Record<NodeType, string> = {
  tree: "Tree",
  scrap: "Scrap",
  rocks: "Rocks",
  bush: "Bush",
};

export type CellKind = "sky" | "yard" | "house" | "soil" | "room" | "facility";
const WALK: Partial<Record<CellKind, number>> = { house: 1, yard: 1, room: 1 };

export type EventKind = "calm" | "windfall" | "raid" | "cavein" | "storm" | "random";
export const EVENT_KINDS: readonly EventKind[] = ["calm", "windfall", "raid", "cavein", "storm", "random"];

export type Direction = readonly [number, number];
export const DIRS: readonly Direction[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Plain, serialisable level payload (100 static levels + endless generator). */
export interface BunkerLevelData {
  name: string;
  days: number;
  dig: number;
  targets: ResourceMap;
  startInv: ResourceMap;
  start: { hunger: number; energy: number; health: number };
  nodeMul: number;
  events: EventKind[];
  seed: number;
}

export interface BunkerPlayer {
  px: number;
  py: number;
  hunger: number;
  energy: number;
  health: number;
  inv: ResourceMap;
  dug: number;
  facil: Record<FacilityId, number>;
  lastScout: number;
  alive: boolean;
}

export interface BunkerNode {
  type: NodeType;
  x: number;
  y: number;
  stock: number;
}

export interface CacheEntry {
  res: Resource;
  amt: number;
}

export interface BunkerState {
  levelNum: number;
  levelName: string;
  rng: number;
  min: number;
  deadline: number;
  targets: ResourceMap;
  digTarget: number;
  eventScript: EventKind[];
  eventIndex: number;
  over: boolean;
  winner: number | null;
  reason: string;
  log: string;
  event: string;
  cheated: boolean;
  grid: CellKind[][];
  nodes: BunkerNode[];
  caches: Record<string, CacheEntry>;
  facilMap: Record<string, FacilityId>;
  owners: Record<string, number>;
  turn: number;
  first: number;
  players: [BunkerPlayer, BunkerPlayer];
}

export type CheatId = "res" | "stats" | "dig" | "build" | "stock" | "time";

export type BunkerAction =
  | { type: "eat" }
  | { type: "rest" }
  | { type: "scout" }
  | { type: "move"; dx: number; dy: number }
  | { type: "cell"; x: number; y: number; build?: FacilityId }
  | { type: "cheat"; id: CheatId }
  | { type: "restart" }
  | { type: "next" }
  | { type: "reroll" };

export interface ActionResult {
  ok: boolean;
  msg: string;
}

/* ------------------------------ small helpers ------------------------------ */

export function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value;
}

export function dayOf(min: number): number {
  return Math.floor(min / 1440) + 1;
}

export function hourOf(min: number): number {
  return Math.floor((min % 1440) / 60);
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function halfOf(x: number): number {
  return x < 13 ? 0 : 1;
}

export function formatClock(min: number): string {
  const hour = hourOf(min);
  const minute = Math.floor(min % 60);
  return `${hour < 10 ? "0" : ""}${hour}:${minute < 10 ? "0" : ""}${minute}`;
}

export function formatRemaining(min: number): string {
  const left = Math.max(0, min);
  return `${Math.floor(left / 1440)}d ${Math.floor((left % 1440) / 60)}h`;
}

export function formatSpare(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

/** Seeded mulberry32 closure for one-off level generation work. */
export function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** mulberry32 with the state stored on the game state (deterministic replays). */
export function rnd(st: { rng: number }): number {
  st.rng = (st.rng + 0x6d2b79f5) | 0;
  let t = st.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) | 0;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function playerAt(st: BunkerState, seat: number): BunkerPlayer {
  return st.players[seat === 1 ? 1 : 0];
}

export function cellAt(st: BunkerState, x: number, y: number): CellKind {
  return st.grid[y]?.[x] ?? "sky";
}

function setCell(st: BunkerState, x: number, y: number, kind: CellKind): void {
  const row = st.grid[y];
  if (row) row[x] = kind;
}

function isWalkableCell(kind: CellKind): boolean {
  return (WALK[kind] ?? 0) > 0;
}

/* -------------------------------- map basics ------------------------------- */

export function createGrid(): CellKind[][] {
  const grid: CellKind[][] = [];
  for (let y = 0; y < H; y += 1) {
    const row: CellKind[] = [];
    for (let x = 0; x < W; x += 1) {
      if (y > SURF) row.push("soil");
      else if (y >= SURF - 1 && HOUSES.some(([a, b]) => x >= a && x <= b)) row.push("house");
      else if (y === SURF) row.push("yard");
      else row.push("sky");
    }
    grid.push(row);
  }
  return grid;
}

export function walkable(grid: CellKind[][], x: number, y: number): boolean {
  if (x < 0 || x >= W || y < 0 || y >= H) return false;
  return isWalkableCell(grid[y]?.[x] ?? "sky");
}

export interface Point {
  x: number;
  y: number;
}

/** BFS shortest path (excluding the start, including the goal). Null when blocked. */
export function findPath(grid: CellKind[][], from: Point, to: Point): Point[] | null {
  if (!walkable(grid, to.x, to.y)) return null;
  if (from.x < 0 || from.x >= W || from.y < 0 || from.y >= H) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const prev = new Int32Array(W * H).fill(-1);
  const seen = new Uint8Array(W * H);
  const start = from.y * W + from.x;
  const goal = to.y * W + to.x;
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head] ?? 0;
    const cx = current % W;
    const cy = (current - cx) / W;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(grid, nx, ny)) continue;
      const next = ny * W + nx;
      if (seen[next]) continue;
      seen[next] = 1;
      prev[next] = current;
      queue.push(next);
      if (next === goal) {
        const out: Point[] = [];
        let cursor = next;
        while (cursor !== start) {
          out.push({ x: cursor % W, y: Math.floor(cursor / W) });
          cursor = prev[cursor] ?? start;
        }
        return out.reverse();
      }
    }
  }
  return null;
}

/** Distance from one cell to every reachable cell, keyed by y*W+x. */
export function distmap(grid: CellKind[][], from: Point): Map<number, number> {
  const dist = new Map<number, number>([[from.y * W + from.x, 0]]);
  const queue = [from.y * W + from.x];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head] ?? 0;
    const cx = current % W;
    const cy = (current - cx) / W;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(grid, nx, ny)) continue;
      const next = ny * W + nx;
      if (dist.has(next)) continue;
      dist.set(next, (dist.get(current) ?? 0) + 1);
      queue.push(next);
    }
  }
  return dist;
}

/* --------------------------------- economy --------------------------------- */

export function capOf(player: BunkerPlayer): number {
  return CAP_BASE + (player.facil.storage ? CAP_STORAGE : 0);
}

export function addRes(player: BunkerPlayer, resource: Resource, amount: number): number {
  const cap = capOf(player);
  const before = player.inv[resource];
  player.inv[resource] = Math.min(cap, before + amount);
  return player.inv[resource] - before;
}

export function afford(inv: ResourceMap, cost: Partial<ResourceMap>): boolean {
  return (Object.keys(cost) as Resource[]).every((resource) => inv[resource] >= (cost[resource] ?? 0));
}

export function pay(player: BunkerPlayer, cost: Partial<ResourceMap>): void {
  for (const resource of Object.keys(cost) as Resource[]) {
    player.inv[resource] -= cost[resource] ?? 0;
  }
}

/** Completion percentage: dig target, 5 facilities and 4 stock targets = 10 checks. */
export function ready(player: BunkerPlayer, targets: ResourceMap, digTarget: number): number {
  let count = 0;
  if (player.dug >= digTarget) count += 1;
  for (const facility of FIDS) if (player.facil[facility] >= 1) count += 1;
  for (const resource of RES) if (player.inv[resource] >= targets[resource]) count += 1;
  return Math.round((count / 10) * 100);
}

/** Raw resources a half-map must offer: targets plus every facility cost. */
export function resourceNeeds(targets: ResourceMap): Record<RawResource, number> {
  const need: Record<RawResource, number> = {
    wood: targets.wood,
    metal: targets.metal,
    stone: targets.stone,
  };
  for (const facility of FIDS) {
    for (const resource of RAW_RES) need[resource] += COSTS[facility][resource] ?? 0;
  }
  for (const resource of RAW_RES) need[resource] = Math.max(need[resource] + 2, NEED_MIN[resource]);
  return need;
}

/* ------------------------------- state setup ------------------------------- */

export function createInitialState(level: BunkerLevelData, levelNum: number, seed: number): BunkerState {
  const grid = createGrid();
  const st: BunkerState = {
    levelNum,
    levelName: level.name,
    rng: seed | 0,
    min: 360,
    deadline: level.days * 1440 + 360,
    targets: { ...level.targets },
    digTarget: level.dig,
    eventScript: level.events.slice(),
    eventIndex: 0,
    over: false,
    winner: null,
    reason: "",
    log: `Day 1. ${level.name} begins.`,
    event: "",
    cheated: false,
    grid,
    nodes: [],
    caches: {},
    facilMap: {},
    owners: {},
    turn: 0,
    first: 0,
    players: [makePlayer(3, SURF, level), makePlayer(22, SURF, level)],
  };

  // Surface nodes: random spots, stocks mirrored to the rival half.
  const cand = [0, 1, 6, 7, 8, 9, 10, 11, 12];
  for (let i = cand.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd(st) * (i + 1));
    const a = cand[i] ?? 0;
    const b = cand[j] ?? 0;
    cand[i] = b;
    cand[j] = a;
  }
  const types: NodeType[] = ["tree", "tree", "scrap", "scrap", "rocks", "rocks", "bush", "bush"];
  types.forEach((type, i) => {
    const x = cand[i] ?? 0;
    let stock: number;
    if (type === "tree") stock = 15 + Math.floor(rnd(st) * 4);
    else if (type === "scrap") stock = 12 + Math.floor(rnd(st) * 3);
    else if (type === "rocks") stock = 13 + Math.floor(rnd(st) * 3);
    else stock = 8;
    stock = Math.max(4, Math.round(stock * (level.nodeMul || 1)));
    st.nodes.push({ type, x, y: SURF, stock });
    st.nodes.push({ type, x: W - 1 - x, y: SURF, stock });
  });
  ensureSolvable(st);

  // Hidden underground caches, also mirrored.
  const used = new Set<string>();
  for (let i = 0; i < 4; i += 1) {
    let x = 0;
    let y = 0;
    do {
      x = Math.floor(rnd(st) * 13);
      y = SURF + 1 + Math.floor(rnd(st) * (H - SURF - 1));
    } while (used.has(cellKey(x, y)));
    used.add(cellKey(x, y));
    const resource = RES[Math.floor(rnd(st) * 4)] ?? "wood";
    const amount = 2 + Math.floor(rnd(st) * 3);
    st.caches[cellKey(x, y)] = { res: resource, amt: amount };
    st.caches[cellKey(W - 1 - x, y)] = { res: resource, amt: amount };
  }

  st.turn = Math.floor(rnd(st) * 2);
  st.first = st.turn;
  return st;
}

function makePlayer(px: number, py: number, level: BunkerLevelData): BunkerPlayer {
  return {
    px,
    py,
    hunger: level.start.hunger,
    energy: level.start.energy,
    health: level.start.health,
    inv: { ...level.startInv },
    dug: 0,
    facil: { storage: 0, bed: 0, generator: 0, farm: 0, radio: 0 },
    lastScout: 0,
    alive: true,
  };
}

/** Guarantees each half-map can satisfy the targets plus all building costs. */
export function ensureSolvable(st: BunkerState): void {
  const need = resourceNeeds(st.targets);
  for (const half of [0, 1]) {
    for (const resource of RAW_RES) {
      const nodes = st.nodes.filter((node) => halfOf(node.x) === half && NODE_RES[node.type] === resource);
      const total = nodes.reduce((sum, node) => sum + node.stock, 0);
      const first = nodes[0];
      if (total < need[resource] && first) first.stock += need[resource] - total;
    }
  }
}

/* --------------------------------- events ---------------------------------- */

function end(st: BunkerState, winner: number, reason: string): void {
  st.over = true;
  st.winner = winner;
  st.reason = reason;
}

export function applyEvent(st: BunkerState, kind: EventKind): void {
  if (kind === "raid") {
    const lost: string[] = [];
    st.players.forEach((player, index) => {
      if (!player.alive) return;
      const options = RES.filter((resource) => player.inv[resource] > 0);
      if (!options.length) return;
      const resource = options[Math.floor(rnd(st) * options.length)] ?? options[0] ?? "wood";
      const amount = Math.min(player.inv[resource], player.facil.storage ? 1 : 3);
      player.inv[resource] -= amount;
      lost.push(`P${index + 1} -${amount} ${resource}`);
    });
    st.event = `Raiders hit the yard! ${lost.length ? `${lost.join(", ")}.` : "Nothing taken."}`;
  } else if (kind === "cavein") {
    const hit: string[] = [];
    st.players.forEach((player, index) => {
      const rooms = Object.keys(st.owners).filter((key) => {
        if (st.owners[key] !== index || st.facilMap[key]) return false;
        const [x, y] = key.split(",").map(Number);
        return st.grid[y ?? 0]?.[x ?? 0] === "room";
      });
      if (!rooms.length) return;
      const key = rooms[Math.floor(rnd(st) * rooms.length)] ?? rooms[0] ?? "";
      if (!key) return;
      const [x, y] = key.split(",").map(Number);
      if (x === undefined || y === undefined) return;
      setCell(st, x, y, "soil");
      delete st.owners[key];
      player.dug = Math.max(0, player.dug - 1);
      hit.push(`P${index + 1}`);
    });
    st.event = `Cave-in! ${hit.length ? `${hit.join(", ")} lost a tunnel.` : "No tunnels lost."}`;
  } else if (kind === "storm") {
    const hurt: string[] = [];
    st.players.forEach((player, index) => {
      if (player.alive && player.py <= SURF) {
        player.health = clamp(player.health - 6, 0, 100);
        hurt.push(`P${index + 1}`);
      }
    });
    st.event = `Storm rolls in. ${hurt.length ? `${hurt.join(", ")} caught outside (-6 health).` : "Everyone sheltered."}`;
  } else if (kind === "windfall") {
    for (const player of st.players) if (player.alive) addRes(player, "food", 2);
    st.event = "Windfall: +2 food for everyone.";
  } else {
    st.event = "A quiet dawn.";
  }
}

export function randomEventKind(st: BunkerState): EventKind {
  const roll = rnd(st);
  if (roll < 0.22) return "raid";
  if (roll < 0.42) return "cavein";
  if (roll < 0.58) return "storm";
  if (roll < 0.72) return "windfall";
  return "calm";
}

export function dayTick(st: BunkerState): void {
  for (const node of st.nodes) {
    if (node.type === "bush") node.stock = Math.min(8, node.stock + 2);
  }
  for (const player of st.players) {
    if (player.alive && player.facil.farm) addRes(player, "food", 3);
  }
  let kind: EventKind;
  if (st.eventScript && st.eventIndex < st.eventScript.length) {
    kind = st.eventScript[st.eventIndex] ?? "calm";
    st.eventIndex += 1;
  } else {
    st.eventIndex = (st.eventIndex || 0) + 1;
    kind = randomEventKind(st);
  }
  if (kind === "random") kind = randomEventKind(st);
  applyEvent(st, kind);
}

export function advance(st: BunkerState, mins: number): void {
  const target = st.min + mins;
  while (st.min < target) {
    const dayStart = Math.floor(st.min / 1440) * 1440;
    let six = dayStart + 360;
    if (six <= st.min) six += 1440;
    const stop = Math.min(six, target);
    st.min = stop;
    if (st.min === six) dayTick(st);
  }
}

export function checkEnd(st: BunkerState, actor: number): void {
  const [a, b] = st.players;
  for (const player of st.players) if (player.health <= 0) player.alive = false;
  const scores: [number, number] = [
    ready(a, TARGETS, DIG_TARGET),
    ready(b, TARGETS, DIG_TARGET),
  ];
  const me = actor === 1 ? 1 : 0;
  const rival = 1 - me;
  if (!a.alive && !b.alive) {
    end(st, -1, "Both preppers collapsed.");
    return;
  }
  if (!playerAt(st, me).alive) {
    end(st, rival, "Health gave out.");
    return;
  }
  if (!playerAt(st, rival).alive) {
    end(st, me, "The rival collapsed.");
    return;
  }
  if ((scores[me] ?? 0) >= 100) {
    end(st, me, "Bunker complete.");
    return;
  }
  if ((scores[rival] ?? 0) >= 100) {
    end(st, rival, "The rival finished first.");
    return;
  }
  if (st.min >= st.deadline) {
    const winner = scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 0 : 1;
    end(st, winner, "The inspectors arrived.");
  }
}

/* --------------------------------- one turn -------------------------------- */

export interface TurnOptions {
  rest?: boolean;
  free?: boolean;
}

export function runTurn(
  st: BunkerState,
  actor: number,
  mins: number,
  work: () => string,
  options: TurnOptions = {},
): ActionResult {
  const player = playerAt(st, actor);
  if (!options.free && player.energy < 8) return { ok: false, msg: "Too exhausted - rest." };
  const night = hourOf(st.min) < 6;
  const msg = work() || "";
  if (options.rest) {
    player.energy = player.facil.bed ? 100 : 70;
    player.hunger = clamp(player.hunger + 6, 0, 100);
  } else {
    player.energy = clamp(player.energy - 5, 0, 100);
    player.hunger = clamp(player.hunger + 4, 0, 100);
    if (night && !player.facil.generator) {
      player.energy = clamp(player.energy - 3, 0, 100);
      player.health = clamp(player.health - 2, 0, 100);
    }
  }
  if (player.hunger >= 90) player.health = clamp(player.health - 4, 0, 100);
  else if (player.energy <= 10) player.health = clamp(player.health - 2, 0, 100);
  else if (player.hunger < 50 && player.energy > 50) player.health = clamp(player.health + 1, 0, 100);
  advance(st, mins);
  st.log = msg;
  checkEnd(st, actor);
  if (!st.over) st.turn = 1 - actor;
  return { ok: true, msg };
}

export interface Spot {
  x: number;
  y: number;
  path: Point[];
}

export function bestSpot(st: BunkerState, player: BunkerPlayer, x: number, y: number, allowOn: boolean): Spot | null {
  let best: Spot | null = null;
  let bestLength = Number.POSITIVE_INFINITY;
  const candidates: Array<[number, number]> = [];
  if (allowOn && walkable(st.grid, x, y)) candidates.push([x, y]);
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (walkable(st.grid, nx, ny)) candidates.push([nx, ny]);
  }
  for (const [cx, cy] of candidates) {
    const path = findPath(st.grid, { x: player.px, y: player.py }, { x: cx, y: cy });
    if (path && path.length < bestLength) {
      bestLength = path.length;
      best = { x: cx, y: cy, path };
    }
  }
  return best;
}

/** Click/tap a cell: walk up to STRIDE steps, then gather, dig, build or visit. */
export function smartCell(st: BunkerState, actor: number, x: number, y: number, build?: FacilityId): ActionResult {
  if (!(x >= 0 && x < W && y >= 0 && y < H)) return { ok: false, msg: "Out of bounds." };
  const player = playerAt(st, actor);
  const cell = cellAt(st, x, y);
  const node = st.nodes.find((entry) => entry.x === x && entry.y === y && entry.stock > 0) ?? null;
  const key = cellKey(x, y);
  let kind: "gather" | "build" | "dig" | "restAt" | "visit" | "walk";
  let allowOn = false;
  if (node) {
    kind = "gather";
    allowOn = true;
  } else if (build) {
    if (cell !== "room" || st.facilMap[key]) return { ok: false, msg: "Need an empty dug room." };
    if (player.facil[build] >= 1) return { ok: false, msg: "Already built." };
    if (!afford(player.inv, COSTS[build])) return { ok: false, msg: "Not enough materials." };
    kind = "build";
  } else if (cell === "soil") {
    kind = "dig";
  } else if (cell === "facility") {
    kind = st.facilMap[key] === "bed" ? "restAt" : "visit";
  } else if (isWalkableCell(cell)) {
    kind = "walk";
  } else {
    return { ok: false, msg: "Nothing there." };
  }

  let spot: Spot;
  if (kind === "walk") {
    const path = findPath(st.grid, { x: player.px, y: player.py }, { x, y });
    if (!path) return { ok: false, msg: "No open route - dig a tunnel." };
    if (!path.length) return { ok: false, msg: "Already here." };
    spot = { x, y, path };
  } else {
    const found = bestSpot(st, player, x, y, allowOn);
    if (!found) return { ok: false, msg: "No open route - dig a tunnel." };
    spot = found;
  }

  const path = spot.path;
  const arrived = path.length <= STRIDE;
  const work = (): string => {
    const steps = path.slice(0, STRIDE);
    const last = steps[steps.length - 1];
    if (last) {
      player.px = last.x;
      player.py = last.y;
    }
    if (!arrived) return "Moving closer...";
    if (kind === "gather") {
      if (!node) return "";
      const amount = Math.min(node.stock, 2 + (rnd(st) < 0.35 ? 1 : 0));
      node.stock -= amount;
      const got = addRes(player, NODE_RES[node.type], amount);
      return `Gathered ${got} ${NODE_RES[node.type]}.${got < amount ? " Storage full!" : ""}`;
    }
    if (kind === "dig") {
      setCell(st, x, y, "room");
      st.owners[key] = actor;
      player.dug += 1;
      let message = "Dug a bunker cell.";
      const cache = st.caches[key];
      if (cache) {
        delete st.caches[key];
        const got = addRes(player, cache.res, cache.amt);
        message += ` Found a cache: +${got} ${cache.res}!`;
      }
      return message;
    }
    if (kind === "build" && build) {
      pay(player, COSTS[build]);
      setCell(st, x, y, "facility");
      st.facilMap[key] = build;
      player.facil[build] += 1;
      return `${build.charAt(0).toUpperCase()}${build.slice(1)} built.`;
    }
    if (kind === "restAt") return "Rested in bed.";
    if (kind === "visit") return `At the ${st.facilMap[key] ?? "facility"}.`;
    return "Moved.";
  };

  const rest = kind === "restAt" && arrived;
  return runTurn(st, actor, rest ? REST_MIN : ACTION_MIN, work, { rest });
}

/* ---------------------------------- cheats --------------------------------- */

export function applyCheat(st: BunkerState, actor: number, id: CheatId): ActionResult {
  const player = playerAt(st, actor);
  st.cheated = true;
  if (id === "res") {
    for (const resource of RES) player.inv[resource] = Math.min(99, player.inv[resource] + 12);
  } else if (id === "stats") {
    player.hunger = 0;
    player.energy = 100;
    player.health = 100;
  } else if (id === "time") {
    st.deadline += 2880;
  } else if (id === "stock") {
    for (const resource of RES) {
      player.inv[resource] = Math.max(player.inv[resource], st.targets[resource], TARGETS[resource]);
    }
  } else if (id === "dig" || id === "build") {
    const house = HOUSES[actor === 1 ? 1 : 0] ?? HOUSES[0];
    const [hx1, hx2] = house ?? [2, 5];
    const rooms: Array<[number, number]> = [];
    for (let y = SURF + 1; y < H; y += 1) {
      for (let x = hx1; x <= hx2; x += 1) {
        if (cellAt(st, x, y) === "room" && !st.facilMap[cellKey(x, y)]) rooms.push([x, y]);
      }
    }
    const digMore = (count: number): void => {
      let left = count;
      for (let y = SURF + 1; y < H && left > 0; y += 1) {
        for (let x = hx1; x <= hx2 && left > 0; x += 1) {
          if (cellAt(st, x, y) === "soil") {
            setCell(st, x, y, "room");
            st.owners[cellKey(x, y)] = actor;
            player.dug += 1;
            rooms.push([x, y]);
            left -= 1;
          }
        }
      }
    };
    if (id === "dig") {
      if (player.dug < DIG_TARGET) digMore(DIG_TARGET - player.dug);
    } else {
      const missing = FIDS.filter((facility) => !player.facil[facility]);
      if (rooms.length < missing.length) digMore(missing.length - rooms.length);
      for (const facility of missing) {
        const room = rooms.shift();
        if (!room) break;
        const [x, y] = room;
        setCell(st, x, y, "facility");
        st.facilMap[cellKey(x, y)] = facility;
        player.facil[facility] += 1;
      }
      player.dug = Math.max(player.dug, DIG_TARGET);
    }
  }
  checkEnd(st, actor);
  return { ok: true, msg: "Cheat applied." };
}

/* ------------------------------- dispatcher -------------------------------- */

export function stepGame(st: BunkerState, action: BunkerAction, actor: number): ActionResult {
  if (st.over) return { ok: false, msg: "Game over." };
  const player = playerAt(st, actor);
  if (!player.alive) return { ok: false, msg: "Eliminated." };
  if (action.type === "cheat") return applyCheat(st, actor, action.id);
  if (action.type === "restart" || action.type === "next" || action.type === "reroll") {
    return { ok: false, msg: "Handled by the session." };
  }
  if (actor !== st.turn) return { ok: false, msg: "Not your turn." };

  if (action.type === "eat") {
    if (player.inv.food < 1) return { ok: false, msg: "No food." };
    return runTurn(
      st,
      actor,
      ACTION_MIN,
      () => {
        player.inv.food -= 1;
        player.hunger = clamp(player.hunger - 40, 0, 100);
        return "Ate a meal.";
      },
      { free: true },
    );
  }
  if (action.type === "rest") {
    return runTurn(st, actor, REST_MIN, () => "Rested.", { rest: true, free: true });
  }
  if (action.type === "scout") {
    const day = dayOf(st.min);
    if (player.lastScout === day) return { ok: false, msg: "Already scouted today." };
    return runTurn(st, actor, ACTION_MIN, () => {
      player.lastScout = day;
      const roll = rnd(st);
      const resource: Resource = roll < 0.35 ? "food" : roll < 0.6 ? "metal" : roll < 0.8 ? "wood" : "stone";
      const amount = 2 + (rnd(st) < 0.5 ? 1 : 0);
      const got = addRes(player, resource, amount);
      return `Scouted town: +${got} ${resource}.`;
    });
  }
  if (action.type === "move") {
    const dx = clamp(action.dx | 0, -1, 1);
    const dy = clamp(action.dy | 0, -1, 1);
    if (!dx && !dy) return { ok: false, msg: "Blocked." };
    const steps: Array<[number, number]> = [];
    let cx = player.px;
    let cy = player.py;
    for (let i = 0; i < STRIDE; i += 1) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(st.grid, nx, ny)) break;
      steps.push([nx, ny]);
      cx = nx;
      cy = ny;
    }
    const last = steps[steps.length - 1];
    if (!last) return { ok: false, msg: "Blocked." };
    return runTurn(st, actor, ACTION_MIN, () => {
      player.px = last[0];
      player.py = last[1];
      return "Moved.";
    });
  }
  if (action.type === "cell") {
    return smartCell(st, actor, action.x | 0, action.y | 0, action.build);
  }
  return { ok: false, msg: "Unknown action." };
}

/* ----------------------------------- bot ----------------------------------- */

function nearestSoil(st: BunkerState, seat: number): [number, number] | null {
  const player = playerAt(st, seat);
  const dist = distmap(st.grid, { x: player.px, y: player.py });
  let best: [number, number] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const [code, distance] of dist) {
    const cx = code % W;
    const cy = (code - cx) / W;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H || cellAt(st, nx, ny) !== "soil") continue;
      const score = distance + (halfOf(nx) !== seat ? 8 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = [nx, ny];
      }
    }
  }
  return best;
}

function nearestRoom(st: BunkerState, seat: number): [number, number] | null {
  const player = playerAt(st, seat);
  const dist = distmap(st.grid, { x: player.px, y: player.py });
  let best: [number, number] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const [code, distance] of dist) {
    const cx = code % W;
    const cy = (code - cx) / W;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const key = cellKey(nx, ny);
      if (cellAt(st, nx, ny) !== "room" || st.facilMap[key]) continue;
      const score = distance + (st.owners[key] !== seat ? 4 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = [nx, ny];
      }
    }
  }
  return best;
}

function nearestNode(st: BunkerState, seat: number, resource: Resource): [number, number] | null {
  const player = playerAt(st, seat);
  let best: [number, number] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const node of st.nodes) {
    if (node.stock <= 0 || NODE_RES[node.type] !== resource) continue;
    const spot = bestSpot(st, player, node.x, node.y, true);
    if (!spot) continue;
    const score = spot.path.length + (halfOf(node.x) !== seat ? 6 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = [node.x, node.y];
    }
  }
  return best;
}

/**
 * Greedy planner shared by the bot and the hint button. The legacy bot keeps
 * its original global targets; hints use the current level's targets.
 */
export function planAction(
  st: BunkerState,
  seat: number,
  targets: ResourceMap,
  digTarget: number,
): BunkerAction {
  const player = playerAt(st, seat);
  if (player.hunger >= 70 && player.inv.food > 0) return { type: "eat" };
  if (player.energy <= 15) return { type: "rest" };
  if (hourOf(st.min) < 6 && !player.facil.generator && player.energy < 50) return { type: "rest" };
  for (const facility of FIDS) {
    if (!player.facil[facility] && afford(player.inv, COSTS[facility])) {
      const room = nearestRoom(st, seat);
      if (room) return { type: "cell", x: room[0], y: room[1], build: facility };
      const soil = nearestSoil(st, seat);
      return soil ? { type: "cell", x: soil[0], y: soil[1] } : { type: "rest" };
    }
  }
  if (player.dug < digTarget) {
    const soil = nearestSoil(st, seat);
    if (soil) return { type: "cell", x: soil[0], y: soil[1] };
  }
  const need: ResourceMap = { wood: 0, metal: 0, stone: 0, food: 0 };
  for (const resource of RES) {
    let missing = targets[resource] - player.inv[resource];
    for (const facility of FIDS) {
      if (!player.facil[facility]) missing += COSTS[facility][resource] ?? 0;
    }
    need[resource] = missing;
  }
  let pick: Resource = "wood";
  for (const resource of RES) if (need[resource] > need[pick]) pick = resource;
  if (need[pick] > 0) {
    const node = nearestNode(st, seat, pick);
    if (node) return { type: "cell", x: node[0], y: node[1] };
    if (player.lastScout !== dayOf(st.min)) return { type: "scout" };
    return { type: "rest" };
  }
  return { type: "rest" };
}

/**
 * Legacy bot: races the global baseline targets the win check uses, exactly
 * like Gaming/bunker-prepper.js.
 */
export function botChoose(st: BunkerState, seat: number): BunkerAction {
  return planAction(st, seat, TARGETS, DIG_TARGET);
}

/** Hint follows the same baseline the bot and the win check use. */
export function hintAction(st: BunkerState, seat: number): BunkerAction {
  return planAction(st, seat, TARGETS, DIG_TARGET);
}

export function describeAction(action: BunkerAction): string {
  switch (action.type) {
    case "eat":
      return "Eat a meal to lower hunger.";
    case "rest":
      return "Rest to recover energy.";
    case "scout":
      return "Scout town for spare supplies.";
    case "move":
      return "Move across the yard.";
    case "cell":
      return action.build
        ? `Build the ${action.build} in a dug room.`
        : `Head for the highlighted cell (${action.x}, ${action.y}).`;
    case "cheat":
      return "Cheat.";
    default:
      return "Adjust the plan.";
  }
}

/* ----------------------------- level soundness ----------------------------- */

/**
 * Game-specific solvability check used by the campaign validator. It rebuilds
 * the deterministic map and confirms both halves can supply the target
 * stockpile plus every facility cost, that food can reach its target, and that
 * the deadline leaves room for the mandatory actions.
 */
export function isLevelSolvable(level: BunkerLevelData, levelNum: number, seed: number): boolean {
  const st = createInitialState(level, levelNum, seed);
  const need = resourceNeeds(level.targets);
  for (const half of [0, 1]) {
    for (const resource of RAW_RES) {
      const supply =
        st.nodes
          .filter((node) => halfOf(node.x) === half && NODE_RES[node.type] === resource)
          .reduce((sum, node) => sum + node.stock, 0) + level.startInv[resource];
      if (supply < need[resource]) return false;
    }
  }
  const bushes = st.nodes.filter((node) => node.type === "bush" && halfOf(node.x) === 0);
  const bushStock = bushes.reduce((sum, node) => sum + node.stock, 0);
  const windfalls = level.events.filter((kind) => kind === "windfall").length;
  const foodSupply =
    bushStock +
    bushes.length * 2 * Math.max(0, level.days - 1) +
    level.startInv.food +
    windfalls * 2 +
    level.days * 3;
  if (foodSupply < level.targets.food) return false;
  const mandatoryTurns = level.dig + FIDS.length + 6;
  const availableTurns = Math.floor((level.days * 1440) / ACTION_MIN);
  return mandatoryTurns <= availableTurns;
}
