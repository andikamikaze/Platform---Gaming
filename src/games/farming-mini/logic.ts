/*
 * Farming Mini - pure rules, simulation and level logic.
 *
 * Ported from Gaming/farming-mini.js (the legacy DOM/canvas version):
 * the 40x30 tile world generator, crop lifecycle, tool actions, season
 * events, campaign table and endless generator all live here. No Phaser,
 * no DOM: the Phaser scene renders a FarmState and the campaign validator
 * regenerates each level's world headlessly.
 */

/* ------------------------------- constants ------------------------------- */

export const WORLD_W = 40;
export const WORLD_H = 30;
export const SEASON_MS = 240000;
export const TARGET = 250;
export const START_MONEY = 20;
export const CAN_MAX = 6;
export const WITHER_MS = 4000;
export const SIM_MS = 100;
export const USE_REACH = 1.85;
export const SELL_REACH = 1.9;
export const SPEED_PLAYER = 4.3;
export const MAX_PREDEFINED = 100;

export type CropId = "carrot" | "tomato" | "pumpkin";
export type ToolId = "hoe" | "seed" | "can" | "hand";
export type CheatId = "coins" | "grow" | "time" | "win" | "water" | "speed" | "freeze";
export type FarmEventType = "rain" | "gift" | "market" | "drought";

export interface CropDef {
  name: string;
  cost: number;
  growMs: number;
  sell: number;
  waterMs: number;
  color: string;
}

export const CROPS: Record<CropId, CropDef> = {
  carrot: { name: "Carrot", cost: 5, growMs: 10000, sell: 12, waterMs: 12000, color: "#f97316" },
  tomato: { name: "Tomato", cost: 10, growMs: 20000, sell: 28, waterMs: 8000, color: "#ef4444" },
  pumpkin: { name: "Pumpkin", cost: 18, growMs: 32000, sell: 55, waterMs: 7000, color: "#f59e0b" },
};

export const CROP_IDS: readonly CropId[] = ["carrot", "tomato", "pumpkin"];
export const TOOL_IDS: readonly ToolId[] = ["hoe", "seed", "can", "hand"];
export const CHEAT_IDS: readonly CheatId[] = ["coins", "grow", "time", "win", "water", "speed", "freeze"];

/** Tile legend: G grass, F flowers, D dirt path, W water, T tree, R rock, H house, B bin, S tilled soil. */
export type TileChar = "G" | "F" | "D" | "W" | "T" | "R" | "H" | "B" | "S";
export const SOLID_TILES = "TRWHB";

export type TilePos = [number, number];

/* --------------------------------- utils --------------------------------- */

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
}

/** Seeded mulberry32 (the legacy generator RNG). Never Math.random. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- level data ------------------------------- */

export interface FarmEvent {
  at: number;
  type: FarmEventType;
  amount?: number;
  duration?: number;
}

/** Plain, serialisable level payload (legacy LEVELS entry). */
export interface FarmLevel {
  id: number;
  name: string;
  seed: number;
  target: number;
  seasonMs: number;
  startMoney: number;
  canMax: number;
  events: FarmEvent[];
  note: string;
  endless?: boolean;
}

/* ------------------------------ world builder ----------------------------- */

export interface FarmWorld {
  tiles: string;
  sa: TilePos;
  sb: TilePos;
  bin: TilePos;
  house: TilePos;
  ok: boolean;
  attempts: number;
  used: number;
}

interface RawWorld {
  g: string[];
  sa: TilePos;
  sb: TilePos;
  bin: TilePos;
  house: TilePos;
}

function buildWorld(seed: number): RawWorld {
  const rnd = mulberry32(seed);
  const ir = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const g: string[] = new Array(WORLD_W * WORLD_H).fill("G");
  const at = (x: number, y: number): string => g[y * WORLD_W + x] ?? "G";
  const set = (x: number, y: number, c: string): void => {
    g[y * WORLD_W + x] = c;
  };
  for (let x = 0; x < WORLD_W; x += 1) {
    set(x, 0, "T");
    set(x, WORLD_H - 1, "T");
  }
  for (let y = 0; y < WORLD_H; y += 1) {
    set(0, y, "T");
    set(WORLD_W - 1, y, "T");
  }
  for (let i = 0; i < 26; i += 1) {
    const x = ir(2, WORLD_W - 3);
    const y = ir(2, WORLD_H - 3);
    set(x, y, rnd() < 0.6 ? "T" : "R");
  }
  for (let i = 0; i < 30; i += 1) {
    const x = ir(2, WORLD_W - 3);
    const y = ir(2, WORLD_H - 3);
    if (at(x, y) === "G") set(x, y, "F");
  }
  const left = rnd() < 0.5;
  const cx = left ? 7 + ir(-2, 2) : WORLD_W - 8 + ir(-2, 2);
  const cy = WORLD_H - 9 + ir(-3, 3);
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 2 && x < WORLD_W - 2 && y >= 2 && y < WORLD_H - 2 && dx * dx + dy * dy <= 6.76 * (0.75 + rnd() * 0.5)) {
        set(x, y, "W");
      }
    }
  }
  const hx = 17 + ir(-2, 2);
  const hy = 4 + ir(0, 2);
  const fx0 = Math.max(2, hx - 8);
  const fx1 = Math.min(WORLD_W - 3, hx + 9);
  const fy0 = Math.max(2, hy + 3);
  const fy1 = Math.min(WORLD_H - 3, hy + 13);
  for (let y = fy0; y <= fy1; y += 1) {
    for (let x = fx0; x <= fx1; x += 1) {
      const c = at(x, y);
      if (c === "T" || c === "R" || c === "W") set(x, y, "G");
    }
  }
  for (let dy = 0; dy < 2; dy += 1) {
    for (let dx = 0; dx < 2; dx += 1) set(hx + dx, hy + dy, "H");
  }
  const bx = Math.min(Math.max(hx + ir(-3, 4), fx0 + 1), fx1 - 1);
  const by = hy + 7 + ir(0, 2);
  set(bx, by, "B");
  for (let y = hy + 2; y <= by; y += 1) {
    for (let k = 0; k < 2; k += 1) {
      const x = hx + k;
      const c = at(x, y);
      if (c === "G" || c === "F") set(x, y, "D");
    }
  }
  for (let x = Math.min(hx, bx); x <= Math.max(hx + 1, bx); x += 1) {
    const c = at(x, by + 1);
    if (c === "G" || c === "F") set(x, by + 1, "D");
  }
  const sa: TilePos = [hx - 3, hy + 4];
  const sb: TilePos = [hx + 5, hy + 4];
  for (const spawn of [sa, sb]) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = spawn[0] + dx;
        const y = spawn[1] + dy;
        if (x >= 1 && x < WORLD_W - 1 && y >= 1 && y < WORLD_H - 1 && at(x, y) !== "H" && at(x, y) !== "B") {
          set(x, y, "G");
        }
      }
    }
  }
  return { g, sa, sb, bin: [bx, by], house: [hx, hy] };
}

/** Spawn must be connected to a pond and the bin, with enough tillable land. */
export function validateWorld(world: RawWorld): boolean {
  const g = world.g;
  const seen = new Uint8Array(WORLD_W * WORLD_H);
  const start = world.sa[1] * WORLD_W + world.sa[0];
  const queue: number[] = [start];
  seen[start] = 1;
  let qi = 0;
  let tillable = 0;
  let pond = 0;
  let waterAdjacent = false;
  let binAdjacent = false;
  while (qi < queue.length) {
    const cur = queue[qi] ?? 0;
    qi += 1;
    const x = cur % WORLD_W;
    const y = (cur / WORLD_W) | 0;
    const c = g[cur] ?? "T";
    if (c === "G" || c === "F") tillable += 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const ni = ny * WORLD_W + nx;
      const nc = g[ni] ?? "T";
      if (nc === "W") waterAdjacent = true;
      if (nc === "B") binAdjacent = true;
      if (!seen[ni] && SOLID_TILES.indexOf(nc) < 0) {
        seen[ni] = 1;
        queue.push(ni);
      }
    }
  }
  for (let i = 0; i < WORLD_W * WORLD_H; i += 1) if (g[i] === "W") pond += 1;
  if (!seen[world.sb[1] * WORLD_W + world.sb[0]]) return false;
  return pond >= 6 && waterAdjacent && binAdjacent && tillable >= 60;
}

function fallbackWorld(): RawWorld {
  const g: string[] = new Array(WORLD_W * WORLD_H).fill("G");
  for (let x = 0; x < WORLD_W; x += 1) {
    g[x] = "T";
    g[(WORLD_H - 1) * WORLD_W + x] = "T";
  }
  for (let y = 0; y < WORLD_H; y += 1) {
    g[y * WORLD_W] = "T";
    g[y * WORLD_W + WORLD_W - 1] = "T";
  }
  for (let y = WORLD_H - 9; y <= WORLD_H - 6; y += 1) {
    for (let x = 5; x <= 8; x += 1) g[y * WORLD_W + x] = "W";
  }
  for (let dy = 0; dy < 2; dy += 1) {
    for (let dx = 0; dx < 2; dx += 1) g[(5 + dy) * WORLD_W + 18 + dx] = "H";
  }
  g[12 * WORLD_W + 20] = "B";
  for (let y = 7; y <= 13; y += 1) {
    g[y * WORLD_W + 18] = "D";
    g[y * WORLD_W + 19] = "D";
  }
  return { g, sa: [15, 9], sb: [23, 9], bin: [20, 12], house: [18, 5] };
}

/*
 * Random worlds are always verified: spawn connected, pond and bin reachable,
 * enough tillable land. If 50 attempts fail, use the guaranteed fallback.
 */
export function generateWorld(seed: number): FarmWorld {
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const used = (seed * 7919 + attempt * 104729) >>> 0;
    const raw = buildWorld(used);
    if (validateWorld(raw)) {
      return {
        tiles: raw.g.join(""),
        sa: raw.sa,
        sb: raw.sb,
        bin: raw.bin,
        house: raw.house,
        ok: true,
        attempts: attempt,
        used,
      };
    }
  }
  const raw = fallbackWorld();
  return {
    tiles: raw.g.join(""),
    sa: raw.sa,
    sb: raw.sb,
    bin: raw.bin,
    house: raw.house,
    ok: true,
    attempts: 51,
    used: seed >>> 0,
  };
}

/* ------------------------------ farm runtime ------------------------------ */

export type PlotStage = "planted" | "ripe" | "withered";

export interface FarmPlot {
  crop: CropId;
  st: PlotStage;
  water: number;
  growth: number;
  dry: number;
}

export interface FarmPlayer {
  x: number;
  y: number;
  dir: TilePos;
  money: number;
  inv: Record<CropId, number>;
  can: number;
  name: string;
}

export interface FarmEventRuntime {
  at: number;
  type: FarmEventType;
  amount: number;
  duration: number;
  fired: boolean;
}

export interface FarmCheats {
  water: boolean;
  speed: boolean;
  freeze: boolean;
}

export type FarmResultReason = "target" | "season" | "cheat";

export interface FarmResult {
  win: boolean;
  reason: FarmResultReason;
  level: number;
}

export type FarmPhase = "play" | "over";

export interface FarmState {
  v: number;
  level: number;
  levelName: string;
  levelNote: string;
  endless: boolean;
  seed: number;
  tiles: string;
  spawn: TilePos;
  bin: TilePos;
  house: TilePos;
  worldAttempts: number;
  phase: FarmPhase;
  remain: number;
  seasonMs: number;
  elapsed: number;
  target: number;
  startMoney: number;
  canMax: number;
  player: FarmPlayer;
  plots: Record<number, FarmPlot>;
  cheats: FarmCheats;
  cheated: boolean;
  result: FarmResult | null;
  events: FarmEventRuntime[];
  marketBonus: number;
  marketBonusUntil: number;
}

export interface MoveInput {
  x: number;
  y: number;
}

export interface SimMessage {
  text: string;
  color: string;
}

export interface UseResult {
  ok: boolean;
  msg: string;
  fx?: "till" | "clear" | "plant" | "refill" | "water" | "harvest";
  crop?: CropId;
  sold?: number;
}

export interface SellResult {
  total: number;
  bonus: number;
  base: number;
}

export function sanitizeName(value: string): string {
  const trimmed = String(value || "").trim().slice(0, 14);
  return trimmed || "Player";
}

function mkPlayer(spawn: TilePos, name: string, startMoney: number, canMax: number): FarmPlayer {
  return {
    x: spawn[0] + 0.5,
    y: spawn[1] + 0.5,
    dir: [0, 1],
    money: startMoney,
    inv: { carrot: 0, tomato: 0, pumpkin: 0 },
    can: canMax,
    name,
  };
}

export function makeFarmState(level: FarmLevel, playerName = "Farmer"): FarmState {
  const world = generateWorld(level.seed >>> 0);
  return {
    v: 2,
    level: level.id,
    levelName: level.name,
    levelNote: level.note,
    endless: Boolean(level.endless),
    seed: level.seed >>> 0,
    tiles: world.tiles,
    spawn: world.sa,
    bin: world.bin,
    house: world.house,
    worldAttempts: world.attempts,
    phase: "play",
    remain: level.seasonMs,
    seasonMs: level.seasonMs,
    elapsed: 0,
    target: level.target,
    startMoney: level.startMoney,
    canMax: level.canMax,
    player: mkPlayer(world.sa, sanitizeName(playerName), level.startMoney, level.canMax),
    plots: {},
    cheats: { water: false, speed: false, freeze: false },
    cheated: false,
    result: null,
    events: (level.events ?? []).map((event) => ({
      at: Number(event.at) || 0,
      type: event.type,
      amount: Number(event.amount) || 0,
      duration: Number(event.duration) || 0,
      fired: false,
    })),
    marketBonus: 0,
    marketBonusUntil: 0,
  };
}

/* ------------------------------ small helpers ----------------------------- */

export function tileAt(state: FarmState, x: number, y: number): TileChar {
  if (!inBounds(x, y)) return "T";
  return (state.tiles[y * WORLD_W + x] ?? "T") as TileChar;
}

export function setTile(state: FarmState, index: number, tile: string): void {
  state.tiles = state.tiles.slice(0, index) + tile + state.tiles.slice(index + 1);
}

export function invTotal(player: FarmPlayer): number {
  return player.inv.carrot + player.inv.tomato + player.inv.pumpkin;
}

export function speedFor(state: FarmState): number {
  return SPEED_PLAYER * (state.cheats.speed ? 1.55 : 1);
}

export function collides(state: FarmState, x: number, y: number): boolean {
  const r = 0.3;
  const xs = [x - r, x + r];
  const ys = [y - r, y + r];
  for (const px of xs) {
    for (const py of ys) {
      const tx = Math.floor(px);
      const ty = Math.floor(py);
      if (!inBounds(tx, ty) || SOLID_TILES.indexOf(tileAt(state, tx, ty)) >= 0) return true;
    }
  }
  return false;
}

export function movePlayer(state: FarmState, input: MoveInput, dtMs: number): void {
  let dx = input.x;
  let dy = input.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.05) return;
  if (len > 1) {
    dx /= len;
    dy /= len;
  }
  const player = state.player;
  if (Math.abs(dx) >= Math.abs(dy)) player.dir = [dx > 0 ? 1 : -1, 0];
  else player.dir = [0, dy > 0 ? 1 : -1];
  const step = (speedFor(state) * dtMs) / 1000;
  const nx = player.x + dx * step;
  if (!collides(state, nx, player.y)) player.x = nx;
  const ny = player.y + dy * step;
  if (!collides(state, player.x, ny)) player.y = ny;
  player.x = clamp(player.x, 1.35, WORLD_W - 1.35);
  player.y = clamp(player.y, 1.35, WORLD_H - 1.35);
}

export function frontTile(state: FarmState): TilePos {
  const player = state.player;
  return [
    clamp(Math.floor(player.x + player.dir[0] * 0.9), 0, WORLD_W - 1),
    clamp(Math.floor(player.y + player.dir[1] * 0.9), 0, WORLD_H - 1),
  ];
}

/* ------------------------------ crop lifecycle ---------------------------- */

/** Crops only grow while wet; dry for WITHER_MS turns them withered. Pure. */
export function advanceCrop(plot: FarmPlot | undefined, dtMs: number): FarmPlot | undefined {
  if (!plot || plot.st !== "planted") return plot;
  const crop = CROPS[plot.crop];
  const water = plot.water - dtMs;
  if (water <= 0) {
    const dry = (plot.dry || 0) + dtMs;
    if (dry >= WITHER_MS) return { crop: plot.crop, st: "withered", water: 0, growth: plot.growth, dry };
    return { crop: plot.crop, st: "planted", water: 0, growth: plot.growth, dry };
  }
  const growth = plot.growth + dtMs;
  if (growth >= crop.growMs) return { crop: plot.crop, st: "ripe", water, growth: crop.growMs, dry: 0 };
  return { crop: plot.crop, st: "planted", water, growth, dry: 0 };
}

/** 0 seed, 1 sprout, 2 leaves, 3 ripe, -1 withered. */
export function cropStage(plot: FarmPlot | undefined): number {
  if (!plot) return 0;
  if (plot.st === "ripe") return 3;
  if (plot.st === "withered") return -1;
  const growMs = CROPS[plot.crop].growMs;
  if (plot.growth >= growMs * 0.55) return 2;
  if (plot.growth >= growMs * 0.25) return 1;
  return 0;
}

/* -------------------------------- actions -------------------------------- */

export function endMatch(state: FarmState, reason: FarmResultReason): FarmResult | null {
  if (state.phase === "over") return state.result;
  state.phase = "over";
  state.result = { win: reason !== "season", reason, level: state.level };
  return state.result;
}

export function checkTarget(state: FarmState): void {
  if (state.phase === "play" && state.player.money >= state.target) endMatch(state, "target");
}

export function doSell(state: FarmState): SellResult {
  const player = state.player;
  let base = 0;
  for (const id of CROP_IDS) {
    base += player.inv[id] * CROPS[id].sell;
    player.inv[id] = 0;
  }
  let bonus = 0;
  if (state.marketBonus > 0 && state.elapsed <= state.marketBonusUntil) {
    bonus = Math.round(base * (state.marketBonus / 100));
  }
  player.money += base + bonus;
  checkTarget(state);
  return { total: base + bonus, bonus, base };
}

/** Legacy doUse: bin selling first, then the tile in front / under the pointer. */
export function doUse(
  state: FarmState,
  tool: ToolId,
  seed: CropId,
  tx: number | null,
  ty: number | null,
): UseResult {
  if (state.phase !== "play") return { ok: false, msg: "" };
  const player = state.player;
  const binDist = Math.hypot(player.x - (state.bin[0] + 0.5), player.y - (state.bin[1] + 0.5));
  if (binDist <= SELL_REACH && invTotal(player) > 0) {
    const sold = doSell(state);
    const msg = `+${sold.total} coins${sold.bonus > 0 ? ` (market bonus +${sold.bonus})` : ""}`;
    return { ok: true, msg, sold: sold.total };
  }
  if (tx === null || ty === null || !inBounds(tx, ty)) return { ok: false, msg: "" };
  const dist = Math.hypot(player.x - (tx + 0.5), player.y - (ty + 0.5));
  if (dist > USE_REACH) return { ok: false, msg: "Too far away" };
  if (Math.abs(tx + 0.5 - player.x) >= Math.abs(ty + 0.5 - player.y)) player.dir = [tx + 0.5 > player.x ? 1 : -1, 0];
  else player.dir = [0, ty + 0.5 > player.y ? 1 : -1];

  const index = ty * WORLD_W + tx;
  const tile = tileAt(state, tx, ty);
  const plot = state.plots[index];

  if (tool === "hoe") {
    if (tile === "G" || tile === "F") {
      setTile(state, index, "S");
      return { ok: true, msg: "Soil tilled", fx: "till" };
    }
    if (tile === "S" && plot && plot.st === "withered") {
      delete state.plots[index];
      return { ok: true, msg: "Withered crop cleared", fx: "clear" };
    }
    if (tile === "S" && !plot) {
      setTile(state, index, "G");
      return { ok: true, msg: "" };
    }
    return { ok: false, msg: "Cannot till here" };
  }
  if (tool === "seed") {
    if (tile !== "S") return { ok: false, msg: "Till the soil first with the hoe" };
    if (plot) return { ok: false, msg: "This plot is already planted" };
    const crop = CROPS[seed];
    if (player.money < crop.cost) return { ok: false, msg: "Not enough coins" };
    player.money -= crop.cost;
    state.plots[index] = {
      crop: seed,
      st: "planted",
      water: Math.round(crop.waterMs / 2),
      growth: 0,
      dry: 0,
    };
    return { ok: true, msg: `Planted: ${crop.name}`, fx: "plant" };
  }
  if (tool === "can") {
    if (tile === "W") {
      player.can = state.canMax;
      return { ok: true, msg: "Watering can refilled", fx: "refill" };
    }
    if (tile === "S" && plot && plot.st === "planted") {
      const god = state.cheats.water;
      if (player.can <= 0 && !god) return { ok: false, msg: "No water - refill at the pond" };
      plot.water = CROPS[plot.crop].waterMs;
      plot.dry = 0;
      if (!god) player.can -= 1;
      return { ok: true, msg: "Watered", fx: "water" };
    }
    return { ok: false, msg: "Water a planted plot" };
  }
  if (tool === "hand") {
    if (!plot) return { ok: false, msg: "Nothing to harvest" };
    if (plot.st === "ripe") {
      player.inv[plot.crop] += 1;
      delete state.plots[index];
      return { ok: true, msg: `+1 ${CROPS[plot.crop].name}`, fx: "harvest", crop: plot.crop };
    }
    if (plot.st === "withered") {
      delete state.plots[index];
      return { ok: true, msg: "Cleared", fx: "clear" };
    }
    return { ok: false, msg: "Not ripe yet" };
  }
  return { ok: false, msg: "" };
}

export function applyCheat(state: FarmState, id: CheatId): void {
  if (CHEAT_IDS.indexOf(id) < 0) return;
  state.cheated = true;
  const player = state.player;
  if (id === "coins") {
    player.money += 100;
    checkTarget(state);
  } else if (id === "grow") {
    for (const key of Object.keys(state.plots)) {
      const plot = state.plots[Number(key)];
      if (plot && plot.st === "planted") {
        plot.st = "ripe";
        plot.growth = CROPS[plot.crop].growMs;
        plot.water = CROPS[plot.crop].waterMs;
        plot.dry = 0;
      }
    }
  } else if (id === "time") {
    state.remain = Math.min(state.seasonMs, state.remain + 30000);
  } else if (id === "win") {
    player.money = Math.max(player.money, state.target);
    if (state.phase === "play") endMatch(state, "cheat");
  } else if (id === "water") {
    state.cheats.water = !state.cheats.water;
    if (state.cheats.water) player.can = state.canMax;
  } else if (id === "speed") {
    state.cheats.speed = !state.cheats.speed;
  } else if (id === "freeze") {
    state.cheats.freeze = !state.cheats.freeze;
  }
}

/** Contextual one-liner shown under the farm (legacy contextHint). */
export function contextHint(state: FarmState, tool: ToolId, seed: CropId): string {
  if (state.phase !== "play") return "";
  const player = state.player;
  const key = "E";
  const binDist = Math.hypot(player.x - (state.bin[0] + 0.5), player.y - (state.bin[1] + 0.5));
  if (binDist <= SELL_REACH && invTotal(player) > 0) {
    let sum = 0;
    for (const id of CROP_IDS) sum += player.inv[id] * CROPS[id].sell;
    return `${key}: Sell harvest (+${sum} coins)`;
  }
  const [tx, ty] = frontTile(state);
  const tile = tileAt(state, tx, ty);
  const plot = state.plots[ty * WORLD_W + tx];
  if (tile === "W" && tool === "can") return `${key}: Refill the watering can`;
  if (plot && plot.st === "ripe") return `${key}: Harvest ${CROPS[plot.crop].name}`;
  if (plot && plot.st === "planted" && plot.water <= 0) return "Dry! Water it now";
  if (plot && plot.st === "withered") return `${key}: Clear the withered crop`;
  if (tool === "seed" && (tile === "G" || tile === "F")) return "Till the soil first with the hoe (1)";
  if (tool === "hoe" && (tile === "G" || tile === "F")) return `${key}: Till soil`;
  if (tool === "seed" && tile === "S" && !plot) return `${key}: Plant ${CROPS[seed].name} (${CROPS[seed].cost})`;
  return "";
}

/* ------------------------------- simulation ------------------------------- */

export function fireDueEvents(state: FarmState): SimMessage[] {
  const messages: SimMessage[] = [];
  for (const event of state.events) {
    if (event.fired || state.elapsed < event.at) continue;
    event.fired = true;
    if (event.type === "rain") {
      state.player.can = Math.max(state.player.can, state.canMax);
      for (const key of Object.keys(state.plots)) {
        const plot = state.plots[Number(key)];
        if (plot && plot.st === "planted") {
          plot.water = Math.max(plot.water, CROPS[plot.crop].waterMs);
          plot.dry = 0;
        }
      }
      messages.push({ text: "Rain! Crops watered and the can refilled.", color: "#38bdf8" });
    } else if (event.type === "gift") {
      const amount = Math.max(1, event.amount || 10);
      state.player.money += amount;
      messages.push({ text: `Seed money gift +${amount} coins!`, color: "#f59e0b" });
      checkTarget(state);
    } else if (event.type === "market") {
      const bonus = Math.max(5, event.amount || 10);
      state.marketBonus = bonus;
      state.marketBonusUntil = state.elapsed + 30000;
      messages.push({ text: `Market rush! +${bonus}% sale bonus for 30s.`, color: "#22c55e" });
    } else if (event.type === "drought") {
      const drain = Math.max(500, event.amount || 2500);
      let hit = 0;
      for (const key of Object.keys(state.plots)) {
        const plot = state.plots[Number(key)];
        if (plot && plot.st === "planted") {
          plot.water = Math.max(0, plot.water - drain);
          if (plot.water <= 0) hit += 1;
        }
      }
      messages.push({
        text: `Dry weather! Soil water drained.${hit ? ` (${hit} plots dry)` : ""}`,
        color: "#ef4444",
      });
    }
  }
  return messages;
}

/** One fixed simulation step. Returns the event messages raised this step. */
export function simStep(state: FarmState, dtMs: number, input: MoveInput): SimMessage[] {
  if (state.phase !== "play") return [];
  movePlayer(state, input, dtMs);
  for (const key of Object.keys(state.plots)) {
    const index = Number(key);
    const advanced = advanceCrop(state.plots[index], dtMs);
    if (advanced) state.plots[index] = advanced;
  }
  if (!state.cheats.freeze) {
    state.remain -= dtMs;
    state.elapsed += dtMs;
  }
  const messages = fireDueEvents(state);
  if (state.remain <= 0) {
    state.remain = 0;
    endMatch(state, "season");
  }
  return messages;
}

/* ------------------------------ endless levels ---------------------------- */

/** Legacy generateEndlessLevel with the seeded RNG kept deterministic. */
export function generateEndlessLevel(n: number): FarmLevel {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32((num * 1103515245 + 12345) >>> 0);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)] ?? (arr[0] as T);
  const seed = ((num * 2654435761) ^ Math.floor(rng() * 1e9)) >>> 0;
  const target = 1200 + k * 18 + Math.floor(rng() * 60);
  const seasonMs = Math.max(
    110000,
    Math.round((200000 - Math.min(70000, k * 400) - Math.floor(rng() * 8000)) / 1000) * 1000,
  );
  const startMoney = Math.max(10, 18 - Math.floor(k / 10) - Math.floor(rng() * 3));
  const canMax = Math.max(3, 5 - Math.floor(k / 25));
  const namesA = ["Endless", "Wild Market", "Season Storm", "Flash Harvest", "Random Field", "Crazy Weather", "Bold Target", "Extreme Season"];
  const namesB = ["Carrot", "Tomato", "Pumpkin", "Mixed", "Dry", "Rainy", "Market", "Dawn"];
  const name = `${pick(namesA)} ${pick(namesB)} #${num}`;
  const events: FarmEvent[] = [];
  const eventCount = Math.min(5, 1 + Math.floor(k / 10) + (rng() < 0.5 ? 1 : 0));
  const types: readonly FarmEventType[] = ["rain", "gift", "market", "drought"];
  for (let i = 0; i < eventCount; i += 1) {
    const type = pick(types);
    const at = Math.floor(seasonMs * (0.15 + rng() * 0.7));
    if (type === "rain") events.push({ at, type: "rain", amount: 0 });
    else if (type === "gift") events.push({ at, type: "gift", amount: 8 + Math.floor(rng() * (12 + k)) });
    else if (type === "market") events.push({ at, type: "market", amount: 10 + Math.floor(rng() * (15 + Math.floor(k / 2))) });
    else events.push({ at, type: "drought", amount: 2000 + Math.floor(rng() * 2500) + Math.min(3000, k * 20) });
  }
  events.sort((a, b) => a.at - b.at);
  const note = "Random endless scenario (seeded). Reach the profit target before the season ends.";
  const level: FarmLevel = {
    id: num,
    name,
    seed,
    target,
    seasonMs,
    startMoney,
    canMax,
    events,
    note,
    endless: true,
  };
  // Keep endless targets inside the profit ceiling so deep levels stay winnable.
  level.target = Math.max(70, Math.min(level.target, Math.floor(optimisticMoney(level) * 0.9)));
  return level;
}

/* -------------------------------- validation ------------------------------ */

/**
 * Optimistic profit ceiling (water, walking and selling are free): nine plots,
 * best affordable crop, harvest income at grow time, level events applied.
 * Used to reject targets that cannot be reached even with friction removed.
 */
export function optimisticMoney(level: FarmLevel): number {
  const harvests: Array<{ at: number; value: number }> = [];
  const events = (level.events ?? []).map((event) => ({ ...event, fired: false }));
  let money = level.startMoney;
  let plots = 0;
  let marketBonus = 0;
  let marketUntil = 0;
  const maxPlots = 9;
  for (let t = 0; t <= level.seasonMs; t += 500) {
    for (const event of events) {
      if (event.fired || t < event.at) continue;
      event.fired = true;
      if (event.type === "gift") money += Math.max(1, event.amount || 10);
      else if (event.type === "market") {
        marketBonus = Math.max(5, event.amount || 10);
        marketUntil = t + 30000;
      }
    }
    for (let i = harvests.length - 1; i >= 0; i -= 1) {
      const harvest = harvests[i];
      if (harvest && harvest.at <= t) {
        const bonus = marketBonus > 0 && t <= marketUntil ? harvest.value * (marketBonus / 100) : 0;
        money += harvest.value + bonus;
        plots = Math.max(0, plots - 1);
        harvests.splice(i, 1);
      }
    }
    const crop = CROPS.pumpkin.cost <= money ? CROPS.pumpkin : CROPS.tomato.cost <= money ? CROPS.tomato : CROPS.carrot;
    while (plots < maxPlots && money >= crop.cost) {
      money -= crop.cost;
      plots += 1;
      harvests.push({ at: t + crop.growMs, value: crop.sell });
    }
  }
  return money;
}

/** Structural problems with a level payload; empty when it is fine. */
export function validateFarmLevel(level: FarmLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.seed)) problems.push("Level seed must be a number.");
  if (!Number.isFinite(level.target) || level.target < 1) problems.push("Target must be at least 1 coin.");
  if (!Number.isFinite(level.seasonMs) || level.seasonMs < 30000) problems.push("Season must last at least 30 seconds.");
  if (!Number.isFinite(level.startMoney) || level.startMoney < CROPS.carrot.cost) {
    problems.push(`Start money must buy at least one carrot (${CROPS.carrot.cost}).`);
  }
  if (!Number.isInteger(level.canMax) || level.canMax < 1) problems.push("canMax must be a positive integer.");
  for (const [index, event] of (level.events ?? []).entries()) {
    if (!Number.isFinite(event.at) || event.at < 0) problems.push(`Event ${index + 1}: at must be >= 0.`);
    if (["rain", "gift", "market", "drought"].indexOf(event.type) < 0) {
      problems.push(`Event ${index + 1}: unknown type "${event.type}".`);
    }
    if (event.amount !== undefined && !Number.isFinite(event.amount)) {
      problems.push(`Event ${index + 1}: amount must be finite.`);
    }
  }
  return problems;
}

/**
 * Conservative feasibility check for the campaign validator: the seeded world
 * must regenerate as a connected farm with pond, bin and enough tillable land,
 * and the target must sit under the optimistic profit ceiling.
 */
export function isLevelSolvable(level: FarmLevel): boolean {
  if (validateFarmLevel(level).length > 0) return false;
  const world = generateWorld(level.seed >>> 0);
  if (!world.ok) return false;
  return level.target <= optimisticMoney(level);
}
