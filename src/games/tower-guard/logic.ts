/*
 * Pure Tower Guard rules: towers, maps, path geometry, wave definitions, the
 * deterministic tower-defense simulation and the rival bot.
 *
 * Ported from the legacy `Gaming/tower-guard.js` (SVG/DOM version). This file
 * keeps no Phaser and no DOM so the same rules run in the scene, the campaign
 * validator and unit tests. The legacy two-seat duel is preserved: seat 0 is
 * the player, seat 1 is the bot, lives are shared and each seat earns its own
 * kill gold.
 */

/* ------------------------------- constants ------------------------------- */

export const COLS = 16;
export const ROWS = 10;
export const CELL = 44;
export const BOARD_W = COLS * CELL;
export const BOARD_H = ROWS * CELL;
export const WAVES = 8;
export const LIVES = 12;
export const START_GOLD = 70;
export const TOTAL_LEVELS = 100;

/** Seat ring colours, P1 / P2 (legacy SEAT_COLORS). */
export const SEAT_COLORS = ["#818cf8", "#34d399"] as const;

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export type RandomFn = () => number;

/** Mulberry32: the deterministic RNG used by the legacy map generator. */
export function mulberry32(seed: number): RandomFn {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export type Seat = 0 | 1;
export type Coord = readonly [number, number];

/* -------------------------------- towers --------------------------------- */

export type TowerType = "arrow" | "frost" | "cannon";

export interface TowerSpec {
  key: TowerType;
  name: string;
  cost: number;
  range: number;
  dmg: number;
  /** Cooldown between shots in ms. */
  rate: number;
  slow?: number;
  slowMs?: number;
  splash?: number;
  color: string;
}

export const TOWERS: Record<TowerType, TowerSpec> = {
  arrow: { key: "arrow", name: "Arrow", cost: 30, range: 96, dmg: 6, rate: 550, color: "#a5b4fc" },
  frost: {
    key: "frost",
    name: "Frost",
    cost: 40,
    range: 84,
    dmg: 2,
    rate: 750,
    slow: 0.55,
    slowMs: 1300,
    color: "#67e8f9",
  },
  cannon: {
    key: "cannon",
    name: "Cannon",
    cost: 55,
    range: 118,
    dmg: 15,
    rate: 1250,
    splash: 46,
    color: "#fdba74",
  },
};

export const TOWER_KEYS: readonly TowerType[] = ["arrow", "frost", "cannon"];

/* --------------------------------- maps ---------------------------------- */

export interface GameMapDef {
  name: string;
  waypoints: readonly Coord[];
}

/** Handcrafted arena maps, ported verbatim from the legacy MAPS table. */
export const MAPS: readonly GameMapDef[] = [
  { name: "Switchback", waypoints: [[0, 2], [13, 2], [13, 5], [2, 5], [2, 8], [15, 8]] },
  { name: "Serpent", waypoints: [[0, 1], [14, 1], [14, 4], [1, 4], [1, 7], [15, 7]] },
  { name: "Riverbend", waypoints: [[0, 5], [4, 5], [4, 1], [9, 1], [9, 8], [13, 8], [13, 3], [15, 3]] },
  { name: "Terrace", waypoints: [[0, 8], [3, 8], [3, 2], [7, 2], [7, 6], [11, 6], [11, 1], [15, 1]] },
  { name: "Zigzag", waypoints: [[0, 1], [3, 1], [3, 8], [6, 8], [6, 1], [9, 1], [9, 8], [12, 8], [12, 1], [15, 1]] },
  { name: "Long Mile", waypoints: [[0, 4], [5, 4], [5, 1], [10, 1], [10, 7], [15, 7]] },
  { name: "Hairpin", waypoints: [[0, 2], [12, 2], [12, 4], [2, 4], [2, 7], [15, 7]] },
  { name: "Causeway", waypoints: [[0, 8], [2, 8], [2, 1], [5, 1], [5, 8], [8, 8], [8, 1], [12, 1], [12, 8], [15, 8]] },
  { name: "Highland", waypoints: [[0, 6], [4, 6], [4, 2], [8, 2], [8, 7], [12, 7], [12, 3], [15, 3]] },
  { name: "Stairway", waypoints: [[0, 8], [2, 8], [2, 6], [5, 6], [5, 4], [8, 4], [8, 2], [11, 2], [11, 1], [15, 1]] },
  { name: "Basin", waypoints: [[0, 1], [6, 1], [6, 8], [10, 8], [10, 3], [15, 3]] },
  { name: "Fork Run", waypoints: [[0, 4], [3, 4], [3, 1], [7, 1], [7, 8], [11, 8], [11, 5], [15, 5]] },
  { name: "Sawtooth", waypoints: [[0, 2], [4, 2], [4, 7], [7, 7], [7, 2], [10, 2], [10, 7], [13, 7], [13, 4], [15, 4]] },
  { name: "Ridge", waypoints: [[0, 7], [6, 7], [6, 2], [1, 2], [1, 5], [10, 5], [10, 1], [15, 1]] },
  { name: "Canal", waypoints: [[0, 3], [2, 3], [2, 7], [13, 7], [13, 2], [6, 2], [6, 5], [15, 5]] },
  { name: "Citadel", waypoints: [[0, 5], [3, 5], [3, 1], [12, 1], [12, 8], [7, 8], [7, 4], [15, 4]] },
];

export function mapByIndex(index: number): GameMapDef {
  const wrapped = ((index % MAPS.length) + MAPS.length) % MAPS.length;
  return MAPS[wrapped] ?? MAPS[0]!;
}

export function inBounds(c: number, r: number): boolean {
  return c >= 0 && c < COLS && r >= 0 && r < ROWS;
}

/* ------------------------------ path geometry ----------------------------- */

export interface PathGeometry {
  /** Waypoints in board pixels (cell centres). */
  wp: Coord[];
  /** Length of every segment in pixels. */
  seg: number[];
  total: number;
  cells: string[];
  set: Set<string>;
  centers: Coord[];
}

const GEOM = new WeakMap<readonly Coord[], PathGeometry>();

export function pathCellsOf(waypoints: readonly Coord[]): string[] {
  const cells: string[] = [];
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const from = waypoints[i]!;
    const to = waypoints[i + 1]!;
    const dc = Math.sign(to[0] - from[0]);
    const dr = Math.sign(to[1] - from[1]);
    let c = from[0];
    let r = from[1];
    cells.push(`${c},${r}`);
    while (c !== to[0] || r !== to[1]) {
      c += dc;
      r += dr;
      cells.push(`${c},${r}`);
    }
  }
  return cells.filter((key, index) => index === 0 || key !== cells[index - 1]);
}

/** Drops duplicate points and merges collinear runs (legacy simplifyWps). */
export function simplifyWps(waypoints: readonly Coord[]): Coord[] {
  const out: Coord[] = [];
  for (const point of waypoints) {
    const last = out[out.length - 1];
    if (last && last[0] === point[0] && last[1] === point[1]) continue;
    if (out.length >= 2) {
      const a = out[out.length - 2]!;
      const b = out[out.length - 1]!;
      if ((a[0] === b[0] && b[0] === point[0]) || (a[1] === b[1] && b[1] === point[1])) {
        out[out.length - 1] = point;
        continue;
      }
    }
    out.push(point);
  }
  return out;
}

export function geometryFor(waypoints: readonly Coord[]): PathGeometry {
  const cached = GEOM.get(waypoints);
  if (cached) return cached;
  const wp: Coord[] = waypoints.map(
    ([c, r]) => [c * CELL + CELL / 2, r * CELL + CELL / 2] as Coord,
  );
  const seg: number[] = [];
  for (let i = 0; i < wp.length - 1; i += 1) {
    const a = wp[i]!;
    const b = wp[i + 1]!;
    seg.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = seg.reduce((sum, value) => sum + value, 0);
  const cells = pathCellsOf(waypoints);
  const centers: Coord[] = cells.map((key) => {
    const [c, r] = key.split(",").map(Number);
    return [(c ?? 0) * CELL + CELL / 2, (r ?? 0) * CELL + CELL / 2] as Coord;
  });
  const geometry: PathGeometry = { wp, seg, total, cells, set: new Set(cells), centers };
  GEOM.set(waypoints, geometry);
  return geometry;
}

/** Point at distance `d` along the path, in board pixels. */
export function posAt(geometry: PathGeometry, d: number): { x: number; y: number } {
  let left = clamp(d, 0, geometry.total);
  for (let i = 0; i < geometry.wp.length - 1; i += 1) {
    const length = geometry.seg[i] ?? 0;
    if (left <= length) {
      const a = geometry.wp[i]!;
      const b = geometry.wp[i + 1]!;
      const k = length ? left / length : 0;
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k };
    }
    left -= length;
  }
  const last = geometry.wp[geometry.wp.length - 1] ?? [0, 0];
  return { x: last[0], y: last[1] };
}

/* --------------------------------- waves ---------------------------------- */

export interface WavePlanEntry {
  count: number;
  hp: number;
  speed: number;
  gold: number;
  spacingMs: number;
  runners: boolean;
  tanks: boolean;
}

export type EnemyKind = "grunt" | "runner" | "tank";

export interface EnemySpec {
  hp: number;
  speed: number;
  gold: number;
  kind: EnemyKind;
}

export function baseWaveDef(w: number): WavePlanEntry {
  return {
    count: 5 + w + (w >= 5 ? 2 : 0),
    hp: 16 + w * 12,
    speed: 20 + w * 1.8,
    gold: 5 + w,
    spacingMs: 1150,
    runners: w >= 4,
    tanks: w >= 5,
  };
}

export function waveDef(level: TowerGuardLevelData | null, w: number): WavePlanEntry {
  const base = baseWaveDef(w);
  const plan = level?.wavePlan?.[w - 1];
  if (!plan) return base;
  return {
    count: plan.count ?? base.count,
    hp: plan.hp ?? base.hp,
    speed: plan.speed ?? base.speed,
    gold: plan.gold ?? base.gold,
    spacingMs: plan.spacingMs ?? base.spacingMs,
    runners: plan.runners ?? base.runners,
    tanks: plan.tanks ?? base.tanks,
  };
}

export function enemySpec(level: TowerGuardLevelData | null, w: number, i: number): EnemySpec {
  const def = waveDef(level, w);
  const spec: EnemySpec = { hp: def.hp, speed: def.speed, gold: def.gold, kind: "grunt" };
  if (def.runners && i % 4 === 3) {
    spec.hp = Math.round(def.hp * 0.5);
    spec.speed = def.speed * 1.7;
    spec.kind = "runner";
  }
  if (def.tanks && i % 5 === 4) {
    spec.hp = Math.round(def.hp * 2.4);
    spec.speed = def.speed * 0.6;
    spec.gold = def.gold + 2;
    spec.kind = "tank";
  }
  return spec;
}

export function waveBonus(w: number): number {
  return 10 + w * 4;
}

/* ------------------------------ level data -------------------------------- */

export interface TowerGuardLevelData {
  id: number;
  name: string;
  /** Index into MAPS (handcrafted levels). */
  map: number;
  startGold: number;
  lives: number;
  wavePlan: WavePlanEntry[];
  endless?: boolean;
  /** Endless levels carry their generated path instead of a MAPS index. */
  waypoints?: Coord[];
  mapName?: string;
}

export function resolveMap(level: TowerGuardLevelData): GameMapDef {
  if (level.waypoints && level.waypoints.length >= 2) {
    return { name: level.mapName ?? "Endless Map", waypoints: level.waypoints };
  }
  return mapByIndex(level.map);
}

/* -------------------------------- match ----------------------------------- */

export type Phase = "build" | "wave";

export interface Tower {
  id: number;
  c: number;
  r: number;
  type: TowerType;
  owner: Seat;
  cd: number;
}

export interface Enemy {
  id: number;
  /** Distance along the path in board pixels. */
  d: number;
  hp: number;
  maxHp: number;
  speed: number;
  gold: number;
  kind: EnemyKind;
  slowT: number;
  hitBy: number;
}

export interface Shot {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

export interface Cheats {
  free: boolean;
  rapid: boolean;
  power: boolean;
  slow: boolean;
}

export interface MatchState {
  levelNum: number;
  levelName: string;
  level: TowerGuardLevelData;
  endless: boolean;
  mapName: string;
  waypoints: readonly Coord[];
  phase: Phase;
  wave: number;
  waveCount: number;
  spacingMs: number;
  spawned: number;
  spawnT: number;
  gold: [number, number];
  earned: [number, number];
  lives: number;
  maxLives: number;
  startGold: number;
  firstSeat: Seat;
  turn: Seat;
  ready: [boolean, boolean];
  towers: Tower[];
  enemies: Enemy[];
  shots: Shot[];
  nextTowerId: number;
  cheats: Cheats;
  cheatsUsed: boolean;
  over: boolean;
  won: boolean;
  winner: number;
  seed: number;
  toast: string;
}

const CLONE_TUPLE = (pair: [number, number]): [number, number] => [pair[0], pair[1]];

export function costOf(state: MatchState, type: TowerType): number {
  return state.cheats.free ? 0 : TOWERS[type].cost;
}

export function canBuild(state: MatchState, c: number, r: number): boolean {
  if (!inBounds(c, r) || geometryFor(state.waypoints).set.has(`${c},${r}`)) return false;
  return !state.towers.some((tower) => tower.c === c && tower.r === r);
}

/** Creates a fresh match for a level. Deterministic: no Math.random. */
export function newMatch(level: TowerGuardLevelData, levelNum = level.id): MatchState {
  const map = resolveMap(level);
  const rng = mulberry32(((levelNum * 2654435761) ^ 0x9e3779b9) >>> 0);
  const firstSeat: Seat = rng() < 0.5 ? 0 : 1;
  const startGold = level.startGold ?? START_GOLD;
  const lives = level.lives ?? LIVES;
  return {
    levelNum,
    levelName: level.name,
    level,
    endless: Boolean(level.endless) || levelNum > TOTAL_LEVELS,
    mapName: map.name,
    waypoints: map.waypoints,
    phase: "build",
    wave: 0,
    waveCount: 0,
    spacingMs: 1150,
    spawned: 0,
    spawnT: 0,
    gold: [startGold, startGold],
    earned: [0, 0],
    lives,
    maxLives: lives,
    startGold,
    firstSeat,
    turn: firstSeat,
    ready: [false, false],
    towers: [],
    enemies: [],
    shots: [],
    nextTowerId: 1,
    cheats: { free: false, rapid: false, power: false, slow: false },
    cheatsUsed: false,
    over: false,
    won: false,
    winner: -1,
    seed: Math.floor(rng() * 0xffffffff) >>> 0,
    toast: "",
  };
}

/* ------------------------------- actions ---------------------------------- */

export type CheatKind = "free" | "rapid" | "power" | "slow" | "gold" | "lives" | "clear";

export type TowerGuardAction =
  | { type: "build"; c: number; r: number; t: TowerType }
  | { type: "sell"; id: number }
  | { type: "ready" }
  | { type: "cheat"; kind: CheatKind }
  | { type: "shuffle" };

function seatName(seat: Seat, humanName = "You"): string {
  return seat === 0 ? humanName : "Bot";
}

export function startWave(state: MatchState): void {
  state.wave += 1;
  const def = waveDef(state.level, state.wave);
  state.waveCount = def.count;
  state.spacingMs = def.spacingMs;
  state.spawned = 0;
  state.spawnT = 0;
  state.phase = "wave";
  state.toast = `Wave ${state.wave} - ${def.count} attackers incoming`;
}

export function waveCleared(state: MatchState): void {
  const bonus = waveBonus(state.wave);
  state.gold[0] += bonus;
  state.gold[1] += bonus;
  if (state.wave >= WAVES) {
    state.over = true;
    state.won = true;
    state.winner =
      state.earned[0] === state.earned[1] ? -1 : state.earned[0] > state.earned[1] ? 0 : 1;
    state.toast = "The gate holds!";
  } else {
    state.phase = "build";
    state.ready = [false, false];
    state.firstSeat = state.firstSeat === 0 ? 1 : 0;
    state.turn = state.firstSeat;
    state.toast = `Wave ${state.wave} cleared! +${bonus}g each - ${seatName(state.turn)} builds first`;
  }
}

function buildTower(state: MatchState, seat: Seat, type: TowerType, c: number, r: number): string {
  if (state.over || (state.phase !== "build" && state.phase !== "wave")) return "";
  if (state.phase === "build" && state.turn !== seat && !state.ready[seat === 0 ? 1 : 0]) {
    return "Not your turn yet";
  }
  const spec = TOWERS[type];
  if (!spec || !inBounds(c, r)) return "";
  if (!canBuild(state, c, r)) return "Cannot build there";
  const cost = costOf(state, type);
  if (state.gold[seat] < cost) return `Not enough gold for ${spec.name}`;
  state.gold[seat] -= cost;
  state.towers.push({ id: state.nextTowerId++, c, r, type, owner: seat, cd: 0 });
  if (state.phase === "build" && !state.ready[seat === 0 ? 1 : 0]) {
    state.turn = seat === 0 ? 1 : 0;
  }
  return `${seatName(seat)} built ${spec.name}${cost ? ` (-${cost}g)` : " (free)"}`;
}

function sellTower(state: MatchState, seat: Seat, id: number): string {
  if (state.over || state.phase !== "build") return "";
  const tower = state.towers.find((entry) => entry.id === id);
  if (!tower || tower.owner !== seat) return "";
  const refund = Math.floor(TOWERS[tower.type].cost * 0.6);
  state.gold[seat] += refund;
  state.towers = state.towers.filter((entry) => entry.id !== id);
  return `Sold ${TOWERS[tower.type].name} (+${refund}g)`;
}

function ready(state: MatchState, seat: Seat): string {
  if (state.over || state.phase !== "build" || state.ready[seat]) return "";
  state.ready[seat] = true;
  if (state.ready[0] && state.ready[1]) {
    startWave(state);
  } else {
    state.turn = seat === 0 ? 1 : 0;
    return `${seatName(seat)} is ready`;
  }
  return "";
}

function cheat(state: MatchState, seat: Seat, kind: CheatKind): string {
  state.cheatsUsed = true;
  switch (kind) {
    case "gold":
      state.gold[seat] += 150;
      return "+150 gold";
    case "lives":
      state.lives = state.maxLives;
      return "Lives refilled";
    case "clear":
      if (state.phase === "wave") {
        state.enemies = [];
        state.spawned = state.waveCount;
        return "Wave skipped";
      }
      return "";
    default: {
      state.cheats[kind] = !state.cheats[kind];
      return `Cheat ${kind}: ${state.cheats[kind] ? "ON" : "OFF"}`;
    }
  }
}

function shuffleMap(state: MatchState): string {
  if (state.over || state.phase !== "build" || state.wave !== 0 || !state.endless) return "";
  for (const tower of state.towers) state.gold[tower.owner] += TOWERS[tower.type].cost;
  state.towers = [];
  state.seed = (state.seed + 0x9e3779b9) >>> 0;
  const map = generateMap(mulberry32(state.seed));
  state.mapName = map.name;
  state.waypoints = map.waypoints;
  return `New map: ${map.name} (towers refunded)`;
}

/** Applies an action in place. Returns the toast message (empty = ignored). */
export function applyAction(state: MatchState, action: TowerGuardAction, seat: Seat): string {
  let message = "";
  switch (action.type) {
    case "build":
      message = buildTower(state, seat, action.t, action.c, action.r);
      break;
    case "sell":
      message = sellTower(state, seat, action.id);
      break;
    case "ready":
      message = ready(state, seat);
      break;
    case "cheat":
      message = cheat(state, seat, action.kind);
      break;
    case "shuffle":
      message = shuffleMap(state);
      break;
  }
  if (message) state.toast = message;
  return message;
}

/* ------------------------------- simulation ------------------------------- */

/**
 * Advances the simulation by `dtMs` and returns the next state. Order matches
 * the legacy stepSim: spawn, move, leaks, towers fire, deaths, defeat.
 */
export function stepSim(state: MatchState, dtMs: number): MatchState {
  const geometry = geometryFor(state.waypoints);
  const next: MatchState = {
    ...state,
    gold: CLONE_TUPLE(state.gold),
    earned: CLONE_TUPLE(state.earned),
    ready: [state.ready[0], state.ready[1]],
    cheats: { ...state.cheats },
    enemies: state.enemies.map((enemy) => ({ ...enemy })),
    towers: state.towers.map((tower) => ({ ...tower })),
    shots: [],
  };
  const dt = dtMs / 1000;

  if (next.spawned < next.waveCount) {
    next.spawnT -= dtMs;
    while (next.spawnT <= 0 && next.spawned < next.waveCount) {
      const spec = enemySpec(next.level, next.wave, next.spawned);
      next.enemies.push({
        id: next.wave * 1000 + next.spawned,
        d: 0,
        hp: spec.hp,
        maxHp: spec.hp,
        speed: spec.speed,
        gold: spec.gold,
        kind: spec.kind,
        slowT: 0,
        hitBy: 0,
      });
      next.spawned += 1;
      next.spawnT += next.spacingMs;
    }
  }

  const slowCheat = next.cheats.slow ? 0.6 : 1;
  for (const enemy of next.enemies) {
    enemy.slowT = Math.max(0, enemy.slowT - dtMs);
    enemy.d += enemy.speed * (enemy.slowT > 0 ? (TOWERS.frost.slow ?? 1) : 1) * slowCheat * dt;
  }

  const leaked = next.enemies.filter((enemy) => enemy.d >= geometry.total);
  if (leaked.length) {
    next.lives -= leaked.length;
    next.enemies = next.enemies.filter((enemy) => enemy.d < geometry.total);
  }

  const damageMul = next.cheats.power ? 2 : 1;
  for (const tower of next.towers) {
    tower.cd = (tower.cd || 0) - dtMs;
    if (tower.cd > 0) continue;
    const spec = TOWERS[tower.type];
    const cx = tower.c * CELL + CELL / 2;
    const cy = tower.r * CELL + CELL / 2;
    let target: Enemy | null = null;
    for (const enemy of next.enemies) {
      const point = posAt(geometry, enemy.d);
      if (
        Math.hypot(point.x - cx, point.y - cy) <= spec.range &&
        (!target || enemy.d > target.d)
      ) {
        target = enemy;
      }
    }
    if (!target) continue;
    tower.cd = spec.rate * (next.cheats.rapid ? 0.45 : 1);
    const targetPoint = posAt(geometry, target.d);
    next.shots.push({ x1: cx, y1: cy, x2: targetPoint.x, y2: targetPoint.y, color: spec.color });
    const damage = Math.round(spec.dmg * damageMul);
    if (spec.splash) {
      for (const enemy of next.enemies) {
        const point = posAt(geometry, enemy.d);
        if (Math.hypot(point.x - targetPoint.x, point.y - targetPoint.y) <= spec.splash) {
          enemy.hp -= enemy === target ? damage : Math.round(damage * 0.6);
          enemy.hitBy = tower.owner;
        }
      }
    } else {
      target.hp -= damage;
      target.hitBy = tower.owner;
      if (spec.slowMs) target.slowT = spec.slowMs;
    }
  }

  const dead = next.enemies.filter((enemy) => enemy.hp <= 0);
  if (dead.length) {
    for (const enemy of dead) {
      const owner: Seat = enemy.hitBy === 1 ? 1 : 0;
      next.gold[owner] += enemy.gold;
      next.earned[owner] += enemy.gold;
    }
    next.enemies = next.enemies.filter((enemy) => enemy.hp > 0);
  }

  if (next.lives <= 0) {
    next.lives = 0;
    next.over = true;
    next.won = false;
    next.toast = "Gate breached";
  }
  return next;
}

/** True when every enemy of the current wave is spawned and gone. */
export function waveIsCleared(state: MatchState): boolean {
  return (
    state.phase === "wave" &&
    !state.over &&
    state.spawned >= state.waveCount &&
    state.enemies.length === 0
  );
}

/* ---------------------------------- bot ----------------------------------- */

export interface BuildOption {
  c: number;
  r: number;
  t: TowerType;
  value: number;
  coverage: number;
}

export function affordableTowerTypes(state: MatchState, seat: Seat): TowerType[] {
  return TOWER_KEYS.filter((type) => costOf(state, type) <= state.gold[seat]);
}

/**
 * Best tower placement for a seat, scored like the legacy bot:
 * path coverage x damage per second x role weight - cost penalty.
 */
export function bestBuildOption(
  state: MatchState,
  seat: Seat,
  types: readonly TowerType[] = affordableTowerTypes(state, seat),
): BuildOption | null {
  if (!types.length) return null;
  const geometry = geometryFor(state.waypoints);
  let best: BuildOption | null = null;
  for (let c = 0; c < COLS; c += 1) {
    for (let r = 0; r < ROWS; r += 1) {
      if (!canBuild(state, c, r)) continue;
      const cx = c * CELL + CELL / 2;
      const cy = r * CELL + CELL / 2;
      for (const type of types) {
        const spec = TOWERS[type];
        let coverage = 0;
        for (const [px, py] of geometry.centers) {
          if (Math.hypot(px - cx, py - cy) <= spec.range) coverage += 1;
        }
        const role = type === "cannon" ? 1.25 : type === "frost" ? 0.8 : 1;
        const value = coverage * ((spec.dmg * 1000) / spec.rate) * role - costOf(state, type) * 0.3;
        if (!best || value > best.value) best = { c, r, t: type, value, coverage };
      }
    }
  }
  return best;
}

/** One bot decision for seat 1 (build or ready). Ported from the legacy botAct. */
export function botAction(state: MatchState): TowerGuardAction | null {
  if (state.phase !== "build" || state.over || state.turn !== 1 || state.ready[1]) return null;
  const mine = state.towers.filter((tower) => tower.owner === 1).length;
  const theirs = state.towers.length - mine;
  const affordable = affordableTowerTypes(state, 1);
  if (
    !affordable.length ||
    (mine >= theirs + 2 && mine >= 3) ||
    (state.wave >= 2 && mine > theirs && state.gold[1] < 70)
  ) {
    return { type: "ready" };
  }
  const best = bestBuildOption(state, 1, affordable);
  if (!best || best.value < 5) return { type: "ready" };
  return { type: "build", c: best.c, r: best.r, t: best.t };
}

/** Hint for the human: the best placement for the current tool / budget. */
export function hintBuild(state: MatchState, seat: Seat, type: TowerType): BuildOption | null {
  const affordable = costOf(state, type) <= state.gold[seat];
  if (!affordable) return bestBuildOption(state, seat);
  return bestBuildOption(state, seat, [type]);
}

/* ------------------------------- generation ------------------------------- */

function coverageTop2(cells: readonly string[], set: Set<string>, range: number): number {
  const centers: Coord[] = cells.map((key) => {
    const [c, r] = key.split(",").map(Number);
    return [(c ?? 0) * CELL + CELL / 2, (r ?? 0) * CELL + CELL / 2] as Coord;
  });
  const scores: number[] = [];
  for (let c = 0; c < COLS; c += 1) {
    for (let r = 0; r < ROWS; r += 1) {
      if (set.has(`${c},${r}`)) continue;
      const cx = c * CELL + CELL / 2;
      const cy = r * CELL + CELL / 2;
      let coverage = 0;
      for (const [px, py] of centers) if (Math.hypot(px - cx, py - cy) <= range) coverage += 1;
      scores.push(coverage);
    }
  }
  scores.sort((a, b) => b - a);
  return (scores[0] ?? 0) + (scores[1] ?? 0);
}

export interface GeneratedMap {
  name: string;
  waypoints: Coord[];
  cells: string[];
}

/**
 * Seeded arena generator, ported from the legacy generateMap. Retries until the
 * path is long enough, jogs enough, has open build space and the two best Arrow
 * towers cover at least 14 path cells (the legacy solvable proof).
 */
export function generateMap(rand: RandomFn): GeneratedMap {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    let r = 1 + Math.floor(rand() * (ROWS - 2));
    const raw: Coord[] = [[0, r]];
    let jog = 0;
    for (let c = 1; c < COLS; c += 1) {
      if (rand() < 0.6) {
        const dir = rand() < 0.5 ? -1 : 1;
        const nr = clamp(r + dir * (2 + Math.floor(rand() * 4)), 0, ROWS - 1);
        if (Math.abs(nr - r) >= 2) {
          raw.push([c - 1, nr]);
          jog += Math.abs(nr - r);
          r = nr;
        }
      }
      raw.push([c, r]);
    }
    const waypoints = simplifyWps(raw);
    const cells = pathCellsOf(waypoints);
    const set = new Set(cells);
    if (cells.length < 26 || cells.length > 48 || jog < 8) continue;
    let adjacent = 0;
    const seen = new Set<string>();
    for (const key of cells) {
      const [c, r] = key.split(",").map(Number);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nc = (c ?? 0) + dc;
        const nr = (r ?? 0) + dr;
        const nk = `${nc},${nr}`;
        if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && !set.has(nk) && !seen.has(nk)) {
          seen.add(nk);
          adjacent += 1;
        }
      }
    }
    if (adjacent < 18) continue;
    if (coverageTop2(cells, set, TOWERS.arrow.range) < 14) continue;
    return { name: "Endless Map", waypoints, cells };
  }
  const fallback = MAPS[Math.floor(rand() * MAPS.length)] ?? MAPS[0]!;
  return {
    name: fallback.name,
    waypoints: fallback.waypoints.map(([c, r]) => [c, r] as Coord),
    cells: pathCellsOf(fallback.waypoints),
  };
}
