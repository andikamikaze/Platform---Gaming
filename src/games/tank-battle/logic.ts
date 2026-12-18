/*
 * Pure Tank Battle rules, arena geometry and bot AI. No Phaser, no DOM:
 * shared by the play session, the Phaser scene, the campaign validator and
 * unit tests.
 *
 * The arena is a 17x13 tile grid. Tanks move in realtime (continuous
 * positions, 360 degree turrets) while shells fly as entities. One player
 * defends the eagle base against waves of enemies, upgrading through eight
 * tank tiers with power-ups. Bricks absorb two shells, steel stops
 * everything, water blocks tanks but not shells.
 */

export const COLS = 17;
export const ROWS = 13;
export const CELL = 40;
export const BW = COLS * CELL;
export const BH = ROWS * CELL;

export const EMPTY = 0;
export const BRICK2 = 1;
export const BRICK1 = 2;
export const STEEL = 3;
export const WATER = 4;
export const BUSH = 5;
export const ICE = 6;
/** Tile values stored in a level's flat cell array. */
export type Terrain = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** 0=up 1=right 2=down 3=left: grid steps for level building and pathing. */
export const DIRV: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** Reference hull of the standard tank; each tier carries its own hp. */
export const MAX_HP = 4;
/** Tank collision radius in board pixels (a 40px cell leaves room to slip through gaps). */
export const TANK_RADIUS = 13;
/** Eagle base footprint and collision radius. */
export const BASE_RADIUS = 12;
export const BASE_HP = 3;
export const BASE_TILE: readonly [number, number] = [8, 12];
/** Where the player spawns, just above the base walls. */
export const BASE_SPAWN: readonly [number, number] = [8, 10];
/** Duels kept the west/east bases; the arcade keeps the east side for enemies. */
export const SPAWNS: readonly (readonly [number, number])[] = [
  [1, 6],
  [15, 6],
];
/**
 * Candidate enemy entry points along the top and east edges. Index 0 is the
 * east lane that `prepareArena` always keeps drivable as a fallback.
 */
export const ENEMY_SPAWNS: readonly (readonly [number, number])[] = [
  [15, 6],
  [15, 2],
  [15, 10],
  [13, 0],
  [9, 0],
  [5, 0],
  [2, 0],
];
export const THEMES = ["Brickyard", "Steel Cross", "Riverbed", "Ruins", "Bunker Line"] as const;
export const COLORS = ["Indigo", "Red"] as const;

/* ------------------------------- arcade rules ----------------------------- */

export const PLAYER_LIVES = 3;
export const RESPAWN_MS = 1100;
export const RESPAWN_SHIELD_MS = 2000;
export const SPAWN_SHIELD_MS = 700;
export const SPAWN_FIRST_MS = 1200;
export const SPAWN_INTERVAL_MS = 2600;
export const MAX_ACTIVE_ENEMIES = 3;
/** Seconds a dropped power-up stays on the field. */
export const PICKUP_LIFE_S = 12;
export const FREEZE_MS = 5000;
export const SHOVEL_MS = 8000;

/* ------------------------------- realtime tuning -------------------------- */

export const BULLET_RADIUS = 3;
export const BODY_TURN = 9;
export const POINTER_TURN = 14;
export const MANUAL_TURN = 5;
/** Radians of aim assist: a shot that would just graze snaps onto the enemy. */
export const AIM_ASSIST = 0.12;

export type RandomFn = () => number;

export function idx(c: number, r: number): number {
  return r * COLS + c;
}

export function inGrid(c: number, r: number): boolean {
  return c >= 0 && c < COLS && r >= 0 && r < ROWS;
}

export function other(actor: number): number {
  return actor === 0 ? 1 : 0;
}

/* ------------------------------- levels ---------------------------------- */

/** One campaign level payload: a handcrafted map or an endless seed. */
export interface TankLevel {
  id: number;
  name: string;
  theme: string;
  /** 13 rows of 17 tile characters for handcrafted levels. */
  map?: readonly string[];
  /** Seed for endless levels (101+). */
  seed?: number;
  endless?: boolean;
}

/** A level resolved to a playable arena. */
export interface BuiltLevel {
  id: number;
  name: string;
  theme: string;
  endless: boolean;
  seed: number;
  cells: Terrain[];
  /** Enemy tiers in spawn order; defaults to a small mixed wave. */
  wave?: number[];
}

const TILE: Readonly<Record<string, Terrain>> = {
  ".": EMPTY,
  B: BRICK2,
  b: BRICK1,
  S: STEEL,
  W: WATER,
  T: BUSH,
  I: ICE,
};

/** Parses map rows, clears both 3x3 spawn areas and carves a corridor when needed. */
export function parseLevelMap(rows: readonly string[]): Terrain[] {
  const cells: Terrain[] = new Array<Terrain>(COLS * ROWS).fill(EMPTY);
  for (let r = 0; r < ROWS && r < rows.length; r += 1) {
    const row = String(rows[r] ?? "");
    for (let c = 0; c < COLS && c < row.length; c += 1) {
      const value = TILE[row[c] ?? ""];
      if (value !== undefined) cells[idx(c, r)] = value;
    }
  }
  clearSpawns(cells);
  if (!connected(cells, SPAWNS[0]!, SPAWNS[1]!)) {
    for (let c = SPAWNS[0]![0]; c <= SPAWNS[1]![0]; c += 1) cells[idx(c, 6)] = EMPTY;
  }
  return cells;
}

function clearSpawns(cells: Terrain[]): void {
  for (const spawn of SPAWNS) {
    const [sc, sr] = spawn;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (inGrid(sc + dc, sr + dr)) cells[idx(sc + dc, sr + dr)] = EMPTY;
      }
    }
  }
}

export function levelSeed(n: number): number {
  return ((Math.floor(Number(n) || 0) * 1103515245 + 12345) >>> 0);
}

/* -------------------------------- random --------------------------------- */

/** Small deterministic RNG (same algorithm as the legacy generator). */
export function rng(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- generator ------------------------------- */

/**
 * Deterministic endless map generator, mirrored left-to-right so both bases
 * are equally covered. Bricks are destructible; steel/water block tanks.
 * A BFS check guarantees the two bases stay connected (bricks passable).
 */
export function genLevel(seed: number): { seed: number; theme: string; cells: Terrain[] } {
  const rand = rng(seed);
  const themeIndex = Math.floor(rand() * THEMES.length);
  const cells: Terrain[] = new Array<Terrain>(COLS * ROWS).fill(EMPTY);
  const put = (c: number, r: number, value: Terrain): void => {
    cells[idx(c, r)] = value;
    cells[idx(COLS - 1 - c, r)] = value;
  };
  const half = Math.ceil(COLS / 2);
  const scatter = (probability: number, value: Terrain): void => {
    for (let r = 1; r < ROWS - 1; r += 1) {
      for (let c = 1; c < half; c += 1) {
        if (cells[idx(c, r)] === EMPTY && rand() < probability) put(c, r, value);
      }
    }
  };

  if (themeIndex === 0) {
    // Brickyard
    scatter(0.24, BRICK2);
    for (let k = 0; k < 2; k += 1) {
      const br = 2 + Math.floor(rand() * (ROWS - 4));
      const bc = 2 + Math.floor(rand() * 4);
      const len = 2 + Math.floor(rand() * 3);
      for (let i = 0; i < len && bc + i < half; i += 1) put(bc + i, br, BRICK2);
    }
  } else if (themeIndex === 1) {
    // Steel Cross
    for (let r = 3; r <= 9; r += 1) if (r !== 6 && rand() < 0.85) put(8, r, STEEL);
    for (let c = 4; c <= 8; c += 1) if (rand() < 0.8) put(c, 6, STEEL);
    scatter(0.16, BRICK2);
  } else if (themeIndex === 2) {
    // Riverbed
    const gaps = new Set([2 + Math.floor(rand() * 4), 7 + Math.floor(rand() * 4)]);
    for (let r = 1; r < ROWS - 1; r += 1) if (!gaps.has(r)) put(8, r, WATER);
    for (let r = 1; r < ROWS - 1; r += 1) if (!gaps.has(r) && rand() < 0.45) put(6, r, WATER);
    scatter(0.14, BRICK2);
  } else if (themeIndex === 3) {
    // Ruins
    for (let r = 1; r < ROWS - 1; r += 1) {
      for (let c = 1; c < half; c += 1) {
        const roll = rand();
        if (roll < 0.18) put(c, r, BRICK2);
        else if (roll < 0.25) put(c, r, STEEL);
        else if (roll < 0.3) put(c, r, WATER);
      }
    }
  } else {
    // Bunker Line
    const g1 = 2 + Math.floor(rand() * 3);
    const g2 = 8 + Math.floor(rand() * 3);
    for (let r = 2; r <= 10; r += 1) if (r !== g1 && r !== g2) put(4, r, STEEL);
    const g3 = 3 + Math.floor(rand() * 7);
    for (let r = 2; r <= 10; r += 1) if (r !== g3) put(6, r, BRICK2);
    scatter(0.1, BRICK2);
  }

  clearSpawns(cells);
  if (!connected(cells, SPAWNS[0]!, SPAWNS[1]!)) {
    for (let c = SPAWNS[0]![0]; c <= SPAWNS[1]![0]; c += 1) cells[idx(c, 6)] = EMPTY;
  }
  return { seed: seed >>> 0, theme: THEMES[themeIndex] ?? THEMES[0], cells };
}

/**
 * Sprinkles classic cover onto a level: bush patches hide tanks, ice patches
 * make them slide. Deterministic from the level number so a retry matches,
 * and only converts floor tiles, never spawn areas.
 */
export function decorateArena(cells: readonly Terrain[], n: number): Terrain[] {
  const result = cells.slice();
  const rand = rng(levelSeed(n) ^ 0x5f356495);
  const reserved: ReadonlyArray<readonly [number, number]> = [...SPAWNS, BASE_TILE, BASE_SPAWN];
  const reservedAt = (c: number, r: number): boolean =>
    reserved.some(([rc, rr]) => Math.abs(c - rc) <= 1 && Math.abs(r - rr) <= 1);
  const clusters = 2 + Math.floor(rand() * 3);
  for (let k = 0; k < clusters; k += 1) {
    const kind: Terrain = rand() < 0.6 ? BUSH : ICE;
    const c0 = 1 + Math.floor(rand() * (COLS - 2));
    const r0 = 1 + Math.floor(rand() * (ROWS - 2));
    const horizontal = rand() < 0.5;
    const length = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < length; i += 1) {
      const c = horizontal ? c0 + i : c0;
      const r = horizontal ? r0 : r0 + i;
      if (!inGrid(c, r) || reservedAt(c, r)) continue;
      if ((result[idx(c, r)] ?? EMPTY) !== EMPTY) continue;
      result[idx(c, r)] = kind;
    }
  }
  return result;
}

/* ------------------------------- pathing ---------------------------------- */

/** BFS connectivity; bricks count as passable because they can be breached. */
export function connected(
  cells: readonly Terrain[],
  a: readonly [number, number],
  b: readonly [number, number],
): boolean {
  const seen: boolean[] = new Array<boolean>(COLS * ROWS).fill(false);
  const queue: Array<[number, number]> = [[a[0], a[1]]];
  seen[idx(a[0], a[1])] = true;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head]!;
    const [c, r] = current;
    if (c === b[0] && r === b[1]) return true;
    for (const [dc, dr] of DIRV) {
      const nc = c + dc;
      const nr = r + dr;
      if (!inGrid(nc, nr) || seen[idx(nc, nr)]) continue;
      const value = cells[idx(nc, nr)] ?? EMPTY;
      if (value === STEEL || value === WATER) continue;
      seen[idx(nc, nr)] = true;
      queue.push([nc, nr]);
    }
  }
  return false;
}

/** Shortest step directions from (sc,sr) to (tc,tr), or null when unreachable. */
export function pathDirs(
  cells: readonly Terrain[],
  sc: number,
  sr: number,
  tc: number,
  rc: number,
  blocked: readonly number[] = [],
): number[] | null {
  if (!inGrid(tc, rc) || cells[idx(tc, rc)] !== EMPTY) return null;
  if (sc === tc && sr === rc) return [];
  const block = new Set(blocked);
  if (block.has(idx(tc, rc))) return null;
  const prev: number[] = new Array<number>(COLS * ROWS).fill(-1);
  const prevDir: number[] = new Array<number>(COLS * ROWS).fill(-1);
  prev[idx(sc, sr)] = idx(sc, sr);
  const queue: Array<[number, number]> = [[sc, sr]];
  for (let head = 0; head < queue.length; head += 1) {
    const [c, r] = queue[head]!;
    for (let d = 0; d < 4; d += 1) {
      const delta = DIRV[d]!;
      const nc = c + delta[0];
      const nr = r + delta[1];
      if (!inGrid(nc, nr)) continue;
      const i = idx(nc, nr);
      if (prev[i] !== -1 || block.has(i) || cells[i] !== EMPTY) continue;
      prev[i] = idx(c, r);
      prevDir[i] = d;
      if (nc === tc && nr === rc) {
        const dirs: number[] = [];
        let cur = i;
        while (cur !== idx(sc, sr)) {
          dirs.push(prevDir[cur] ?? 0);
          cur = prev[cur] ?? idx(sc, sr);
        }
        return dirs.reverse();
      }
      queue.push([nc, nr]);
    }
  }
  return null;
}

/* ------------------------------ realtime math ----------------------------- */

/** Shortest signed angle from `from` to `to`, in (-PI, PI]. */
export function angleDiff(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function turnToward(from: number, to: number, maxStep: number): number {
  const delta = angleDiff(from, to);
  if (Math.abs(delta) <= maxStep) return to;
  return from + Math.sign(delta) * maxStep;
}

function circleHitsTile(cx: number, cy: number, radius: number, c: number, r: number): boolean {
  const nearestX = Math.max(c * CELL, Math.min(cx, (c + 1) * CELL));
  const nearestY = Math.max(r * CELL, Math.min(cy, (r + 1) * CELL));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < radius * radius;
}

function tileBlocksShell(value: Terrain): boolean {
  return value === BRICK1 || value === BRICK2 || value === STEEL;
}

/** Bush and ice are floor cover: tanks drive right through. */
function tileBlocksTank(value: Terrain): boolean {
  return value !== EMPTY && value !== BUSH && value !== ICE;
}

/**
 * True when a circle at (x,y) overlaps a wall or leaves the arena. Tanks are
 * stopped by water too; shells (forShell) fly over it.
 */
export function blockedAt(
  cells: readonly Terrain[],
  x: number,
  y: number,
  radius: number,
  forShell = false,
): boolean {
  if (x - radius < 0 || y - radius < 0 || x + radius > BW || y + radius > BH) return true;
  const c0 = Math.floor((x - radius) / CELL);
  const c1 = Math.floor((x + radius) / CELL);
  const r0 = Math.floor((y - radius) / CELL);
  const r1 = Math.floor((y + radius) / CELL);
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const value = cells[idx(c, r)] ?? EMPTY;
      const solid = forShell ? tileBlocksShell(value) : tileBlocksTank(value);
      if (solid && circleHitsTile(x, y, radius, c, r)) return true;
    }
  }
  return false;
}

/* ------------------------------- tank roster ------------------------------ */

export type BulletKind =
  | "shell"
  | "mg"
  | "sniper"
  | "heavy"
  | "arty"
  | "laser"
  | "flame"
  | "plasma";

/** One of the twenty-two tank tiers: hull stats plus the shell it fires. */
export interface TankType {
  id: string;
  name: string;
  hp: number;
  speed: number;
  /** Milliseconds between trigger pulls. */
  cooldown: number;
  damage: number;
  bulletSpeed: number;
  bulletRadius: number;
  /** Pellets per volley. */
  shots: number;
  /** Total spread of the pellets, radians. */
  spread: number;
  /** Tanks one shell passes through before stopping. */
  pierce: number;
  /** Splash radius in pixels, 0 = single target. */
  splash: number;
  kind: BulletKind;
  /** Volleys per trigger: burst fire repeats the volley. */
  burst: number;
  /** Milliseconds between burst volleys. */
  burstGap: number;
  /** Seconds a shell stays alive, which sets its range. */
  life: number;
  /** Rounds before a forced reload. */
  magazine: number;
  /** Milliseconds to refill an empty magazine. */
  reload: number;
}

export const TANK_TYPES: readonly TankType[] = [
  { id: "scout", name: "Scout", hp: 3, speed: 150, cooldown: 240, damage: 1, bulletSpeed: 400, bulletRadius: 2.5, shots: 1, spread: 0, pierce: 0, splash: 0, kind: "mg", burst: 1, burstGap: 0, life: 1.4, magazine: 5, reload: 1500 },
  { id: "standard", name: "Standard", hp: 4, speed: 132, cooldown: 360, damage: 1, bulletSpeed: 430, bulletRadius: 3, shots: 1, spread: 0, pierce: 0, splash: 0, kind: "shell", burst: 1, burstGap: 0, life: 2.4, magazine: 10, reload: 1475 },
  { id: "machine", name: "Machine Gun", hp: 4, speed: 138, cooldown: 210, damage: 1, bulletSpeed: 400, bulletRadius: 2.5, shots: 3, spread: 0.22, pierce: 0, splash: 0, kind: "mg", burst: 1, burstGap: 0, life: 1.6, magazine: 14, reload: 1450 },
  { id: "sniper", name: "Sniper", hp: 4, speed: 124, cooldown: 640, damage: 2, bulletSpeed: 640, bulletRadius: 2.5, shots: 1, spread: 0, pierce: 1, splash: 0, kind: "sniper", burst: 1, burstGap: 0, life: 3.2, magazine: 19, reload: 1425 },
  { id: "heavy", name: "Heavy", hp: 6, speed: 104, cooldown: 680, damage: 2, bulletSpeed: 340, bulletRadius: 4.5, shots: 1, spread: 0, pierce: 0, splash: 0, kind: "heavy", burst: 1, burstGap: 0, life: 2.4, magazine: 23, reload: 1400 },
  { id: "artillery", name: "Artillery", hp: 5, speed: 112, cooldown: 760, damage: 1, bulletSpeed: 300, bulletRadius: 5, shots: 1, spread: 0, pierce: 0, splash: 56, kind: "arty", burst: 1, burstGap: 0, life: 1, magazine: 28, reload: 1375 },
  { id: "laser", name: "Laser", hp: 5, speed: 122, cooldown: 520, damage: 2, bulletSpeed: 820, bulletRadius: 2, shots: 1, spread: 0, pierce: 2, splash: 0, kind: "laser", burst: 1, burstGap: 0, life: 2.8, magazine: 32, reload: 1350 },
  { id: "plasma", name: "Plasma", hp: 6, speed: 128, cooldown: 430, damage: 2, bulletSpeed: 520, bulletRadius: 4, shots: 1, spread: 0, pierce: 1, splash: 40, kind: "plasma", burst: 1, burstGap: 0, life: 2.4, magazine: 37, reload: 1325 },
  { id: "striker", name: "Striker", hp: 5, speed: 140, cooldown: 300, damage: 1, bulletSpeed: 460, bulletRadius: 3, shots: 2, spread: 0.12, pierce: 0, splash: 0, kind: "mg", burst: 2, burstGap: 90, life: 1.8, magazine: 41, reload: 1300 },
  { id: "ranger", name: "Ranger", hp: 5, speed: 130, cooldown: 560, damage: 2, bulletSpeed: 600, bulletRadius: 3, shots: 1, spread: 0, pierce: 1, splash: 0, kind: "sniper", burst: 1, burstGap: 0, life: 3.4, magazine: 46, reload: 1275 },
  { id: "vulcan", name: "Vulcan", hp: 5, speed: 126, cooldown: 190, damage: 1, bulletSpeed: 420, bulletRadius: 2.5, shots: 1, spread: 0.1, pierce: 0, splash: 0, kind: "mg", burst: 4, burstGap: 70, life: 1.6, magazine: 50, reload: 1250 },
  { id: "mortar", name: "Mortar", hp: 6, speed: 110, cooldown: 820, damage: 2, bulletSpeed: 320, bulletRadius: 5.5, shots: 1, spread: 0, pierce: 0, splash: 64, kind: "arty", burst: 1, burstGap: 0, life: 0.9, magazine: 55, reload: 1225 },
  { id: "saber", name: "Saber", hp: 6, speed: 134, cooldown: 380, damage: 2, bulletSpeed: 700, bulletRadius: 3, shots: 1, spread: 0, pierce: 1, splash: 0, kind: "laser", burst: 1, burstGap: 0, life: 3, magazine: 59, reload: 1200 },
  { id: "nova", name: "Nova", hp: 6, speed: 126, cooldown: 480, damage: 2, bulletSpeed: 540, bulletRadius: 4, shots: 1, spread: 0, pierce: 1, splash: 36, kind: "plasma", burst: 1, burstGap: 0, life: 1.8, magazine: 64, reload: 1175 },
  { id: "bulwark", name: "Bulwark", hp: 8, speed: 96, cooldown: 740, damage: 3, bulletSpeed: 360, bulletRadius: 5, shots: 1, spread: 0, pierce: 0, splash: 0, kind: "heavy", burst: 2, burstGap: 180, life: 2.6, magazine: 68, reload: 1150 },
  { id: "specter", name: "Specter", hp: 5, speed: 146, cooldown: 330, damage: 1, bulletSpeed: 600, bulletRadius: 2.5, shots: 1, spread: 0, pierce: 1, splash: 0, kind: "sniper", burst: 1, burstGap: 0, life: 3.6, magazine: 73, reload: 1125 },
  { id: "inferno", name: "Inferno", hp: 6, speed: 120, cooldown: 60, damage: 1, bulletSpeed: 420, bulletRadius: 3, shots: 2, spread: 0.5, pierce: 0, splash: 0, kind: "flame", burst: 1, burstGap: 0, life: 0.35, magazine: 77, reload: 1100 },
  { id: "quasar", name: "Quasar", hp: 7, speed: 124, cooldown: 460, damage: 2, bulletSpeed: 560, bulletRadius: 4, shots: 1, spread: 0, pierce: 2, splash: 0, kind: "laser", burst: 2, burstGap: 120, life: 3.2, magazine: 82, reload: 1075 },
  { id: "warden", name: "Warden", hp: 8, speed: 106, cooldown: 600, damage: 2, bulletSpeed: 400, bulletRadius: 5, shots: 1, spread: 0, pierce: 0, splash: 48, kind: "arty", burst: 1, burstGap: 0, life: 1, magazine: 86, reload: 1050 },
  { id: "reaper", name: "Reaper", hp: 7, speed: 116, cooldown: 520, damage: 3, bulletSpeed: 640, bulletRadius: 3.5, shots: 1, spread: 0, pierce: 1, splash: 0, kind: "sniper", burst: 2, burstGap: 160, life: 3.6, magazine: 91, reload: 1025 },
  { id: "titan", name: "Titan", hp: 9, speed: 100, cooldown: 700, damage: 3, bulletSpeed: 380, bulletRadius: 5.5, shots: 1, spread: 0, pierce: 0, splash: 60, kind: "heavy", burst: 2, burstGap: 220, life: 1.6, magazine: 95, reload: 1000 },
  { id: "overlord", name: "Overlord", hp: 10, speed: 112, cooldown: 440, damage: 3, bulletSpeed: 620, bulletRadius: 5, shots: 2, spread: 0.16, pierce: 2, splash: 40, kind: "plasma", burst: 2, burstGap: 110, life: 1.8, magazine: 100, reload: 975 },
];

export const MAX_TIER = TANK_TYPES.length - 1;

export function tankType(kind: number): TankType {
  const index = Math.max(0, Math.min(MAX_TIER, Math.floor(Number(kind) || 0)));
  return TANK_TYPES[index] ?? TANK_TYPES[0]!;
}

/* ------------------------------- game state ------------------------------- */

export type HitKind = "none" | "steel" | "brick" | "tank";
export type PickupKind = "star" | "shield" | "repair" | "freeze" | "life" | "shovel" | "speed";

export const PICKUP_LABELS: Readonly<Record<PickupKind, string>> = {
  star: "Weapon upgrade",
  shield: "Shield",
  repair: "Hull repair",
  freeze: "Enemy freeze",
  life: "Extra life",
  shovel: "Base fortify",
  speed: "Speed boost",
};

const PICKUP_POPUP: Readonly<Record<PickupKind, string>> = {
  star: "UPGRADE",
  shield: "SHIELD",
  repair: "REPAIR",
  freeze: "FREEZE",
  life: "1UP",
  shovel: "FORTIFY",
  speed: "SPEED",
};

/** The eagle the player defends. */
export interface Base {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flash: number;
}

/** Enemy archetype layered on top of the tank tier. */
export type EnemyRole = "basic" | "fast" | "power" | "armor";
export const ENEMY_ROLES: readonly EnemyRole[] = ["basic", "fast", "power", "armor"];

export interface RoleMods {
  speed: number;
  hp: number;
  cooldown: number;
  bullet: number;
}

/** Stat multipliers for each enemy archetype. */
export function roleMods(role: EnemyRole): RoleMods {
  switch (role) {
    case "fast":
      return { speed: 1.35, hp: 0.75, cooldown: 0.9, bullet: 1 };
    case "power":
      return { speed: 1, hp: 1, cooldown: 0.75, bullet: 1.3 };
    case "armor":
      return { speed: 0.8, hp: 1.8, cooldown: 1.1, bullet: 1 };
    default:
      return { speed: 1, hp: 1, cooldown: 1, bullet: 1 };
  }
}

/** A tank in the realtime world. Angles are radians, 0 = +x (east). */
export interface RTank {
  x: number;
  y: number;
  /** Hull facing. */
  body: number;
  /** Barrel facing. */
  turret: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** Milliseconds until the next shot. */
  cooldown: number;
  /** Milliseconds of damage flash left. */
  flash: number;
  /** Milliseconds of muzzle flash left. */
  muzzle: number;
  /** Milliseconds before flame can burn this hull again. */
  burnCd: number;
  /** Rounds left before a reload. */
  ammo: number;
  /** Milliseconds left in the reload; 0 when ready. */
  reloadTimer: number;
  /** Queued burst volleys left and the timer to the next one. */
  burstLeft: number;
  burstTimer: number;
  /** Tank tier (index into TANK_TYPES). */
  kind: number;
  /** Archetype; the player is always "basic". */
  role: EnemyRole;
  /** Blinks and always drops a power-up when destroyed. */
  carrier: boolean;
  /** Milliseconds of invulnerability left. */
  shield: number;
  /** Milliseconds of speed boost left. */
  boost: number;
  /** Ice momentum in px/s. */
  slideX: number;
  slideY: number;
  /** Per-tank bot memory; unused by the player. */
  ai: BotMemory;
  /** 0 = hunts the player, 1 = hunts the base, 2 = patrols first. */
  target: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: number;
  /** Seconds left before it fizzles. */
  life: number;
  kind: BulletKind;
  /** Tank tier that fired it, so the VFX can match the hull. */
  tier: number;
  damage: number;
  pierce: number;
  splash: number;
  radius: number;
  /** Tank indices already struck, so a piercing shell hits each hull once. */
  struck: number[];
}

export interface Blast {
  x: number;
  y: number;
  kind: HitKind;
  tone: BulletKind;
  life: number;
  max: number;
  /** Explosion radius in board pixels (0 = default spark). */
  radius: number;
}

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  /** Seconds left on the field. */
  life: number;
}

/** AI memory for one enemy tank. */
export interface BotMemory {
  path: number[];
  think: number;
  strafe: number;
  strafeDir: number;
  /** Milliseconds left in patrol mode. */
  patrol: number;
  /** Patrol waypoint tile, -1 when unset. */
  wanderX: number;
  wanderY: number;
}

export type Phase = "playing" | "over";

/** Rising score/label text drawn over the arena. */
export interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
}

export interface TankState {
  v: number;
  seed: number;
  theme: string;
  cells: Terrain[];
  /** 0 = player, 1+ = enemies (dead entries stay so bullet owners keep their index). */
  tanks: RTank[];
  bullets: Bullet[];
  blasts: Blast[];
  pickups: Pickup[];
  popups: Popup[];
  base: Base;
  /** Cell indices of the eagle's brick walls (for the shovel power-up). */
  baseWalls: number[];
  /** Enemy tiers still queued to spawn. */
  wave: number[];
  spawnTimer: number;
  lives: number;
  /** Coins banked for the power-up wheel. */
  coins: number;
  /** Milliseconds until the player respawns; 0 while alive. */
  respawn: number;
  /** Milliseconds enemies stay frozen (power-up). */
  frozen: number;
  /** Milliseconds the base walls stay steel (power-up). */
  shovel: number;
  /** Enemies destroyed, drives the power-up pity drop. */
  kills: number;
  /** Kill streak that multiplies score. */
  combo: number;
  comboTimer: number;
  /** Next score threshold that grants an extra life. */
  lifeScore: number;
  phase: Phase;
  winner: number | null;
  score: [number, number];
  /** Seconds of battle time. */
  time: number;
  level: number;
  levelName: string;
  endless: boolean;
  campaign: boolean;
  log: string[];
  nextId: number;
}

/** What the scene feeds the simulation each frame. */
export interface PlayerInput {
  moveX: number;
  moveY: number;
  /** Absolute aim angle from the pointer, or null to keep the turret. */
  aim: number | null;
  /** -1/0/1 manual turret rotation (Q/E or touch-pad buttons). */
  rotate: number;
  fire: boolean;
}

export const IDLE_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aim: null,
  rotate: 0,
  fire: false,
};

export interface CheatFlags {
  god: boolean;
  rapid: boolean;
  onehit: boolean;
  freeze: boolean;
}

export const NO_CHEATS: CheatFlags = { god: false, rapid: false, onehit: false, freeze: false };

export interface WorldEnv {
  cheats?: CheatFlags;
  rand?: RandomFn;
}

export interface RayHit {
  kind: HitKind;
  /** Impact point in board pixels. */
  x: number;
  y: number;
  /** Tank index for kind "tank", otherwise -1. */
  tank: number;
}

/**
 * Samples a ray until it leaves the arena or meets a wall or tank. Water is
 * flown over, matching the shell rules. `ignoreTank` keeps the shooter from
 * hitting itself at the muzzle.
 */
export function castRay(
  state: TankState,
  x: number,
  y: number,
  angle: number,
  maxDist = BW + BH,
  ignoreTank = -1,
): RayHit {
  const step = 4;
  const dx = Math.cos(angle) * step;
  const dy = Math.sin(angle) * step;
  let px = x;
  let py = y;
  for (let travelled = 0; travelled < maxDist; travelled += step) {
    px += dx;
    py += dy;
    if (px < 0 || py < 0 || px >= BW || py >= BH) return { kind: "none", x: px, y: py, tank: -1 };
    const value = state.cells[idx(Math.floor(px / CELL), Math.floor(py / CELL))] ?? EMPTY;
    if (value === STEEL) return { kind: "steel", x: px, y: py, tank: -1 };
    if (value === BRICK1 || value === BRICK2) return { kind: "brick", x: px, y: py, tank: -1 };
    for (let i = 0; i < state.tanks.length; i += 1) {
      if (i === ignoreTank) continue;
      const tank = state.tanks[i];
      if (!tank?.alive) continue;
      const tx = tank.x - px;
      const ty = tank.y - py;
      if (tx * tx + ty * ty < TANK_RADIUS * TANK_RADIUS) return { kind: "tank", x: px, y: py, tank: i };
    }
  }
  return { kind: "none", x: px, y: py, tank: -1 };
}

function pushLog(state: TankState, message: string): void {
  state.log.push(message);
  if (state.log.length > 6) state.log.shift();
}

function bumpScore(state: TankState, actor: number, amount: number): void {
  const i = actor === 0 ? 0 : 1;
  state.score[i] = (state.score[i] ?? 0) + amount;
}

export function scoreOf(state: TankState, actor: number): number {
  return state.score[actor === 0 ? 0 : 1] ?? 0;
}

function makeTank(
  kind: number,
  x: number,
  y: number,
  facing: number,
  target = 0,
  role: EnemyRole = "basic",
): RTank {
  const type = tankType(kind);
  const hp = Math.max(1, Math.round(type.hp * roleMods(role).hp));
  return {
    x,
    y,
    body: facing,
    turret: facing,
    hp,
    maxHp: hp,
    alive: true,
    cooldown: 0,
    flash: 0,
    muzzle: 0,
    burnCd: 0,
    ammo: type.magazine,
    reloadTimer: 0,
    burstLeft: 0,
    burstTimer: 0,
    kind: Math.max(0, Math.min(MAX_TIER, kind)),
    role,
    carrier: false,
    shield: 0,
    boost: 0,
    slideX: 0,
    slideY: 0,
    ai: { path: [], think: 0, strafe: 0, strafeDir: 1, patrol: 0, wanderX: -1, wanderY: -1 },
    target,
  };
}

/**
 * Clears a pocket for the eagle, walls it with bricks and guarantees a
 * drivable lane from the player spawn to the enemy side. Returns the wall
 * cell indices so the shovel power-up can restore them.
 */
function prepareArena(cells: Terrain[]): number[] {
  const [bc, br] = BASE_TILE;
  for (let r = br - 2; r <= br; r += 1) {
    for (let c = bc - 1; c <= bc + 1; c += 1) {
      if (inGrid(c, r)) cells[idx(c, r)] = EMPTY;
    }
  }
  const walls: Array<readonly [number, number]> = [
    [bc - 1, br - 1],
    [bc, br - 1],
    [bc + 1, br - 1],
    [bc - 1, br],
    [bc + 1, br],
  ];
  for (const [c, r] of walls) cells[idx(c, r)] = BRICK2;
  const [sc, sr] = BASE_SPAWN;
  const enemy = SPAWNS[1]!;
  const floor = cells.map((value) => (value === BUSH || value === ICE ? EMPTY : value));
  if (pathDirs(floor, sc, sr, enemy[0], enemy[1]) === null) {
    for (let r = 6; r <= sr; r += 1) cells[idx(sc, r)] = EMPTY;
    for (let c = sc; c <= enemy[0]; c += 1) cells[idx(c, 6)] = EMPTY;
  }
  return walls.map(([c, r]) => idx(c, r));
}

function newBase(): Base {
  const [bc, br] = BASE_TILE;
  return {
    x: (bc + 0.5) * CELL,
    y: (br + 0.5) * CELL,
    hp: BASE_HP,
    maxHp: BASE_HP,
    alive: true,
    flash: 0,
  };
}

/** Fresh arcade battle on a resolved campaign level. */
export function newGameFromLevel(level: BuiltLevel, rand: RandomFn = Math.random): TankState {
  const cells = level.cells.slice();
  const baseWalls = prepareArena(cells);
  const [sc, sr] = BASE_SPAWN;
  const player = makeTank(0, (sc + 0.5) * CELL, (sr + 0.5) * CELL, -Math.PI / 2);
  player.shield = RESPAWN_SHIELD_MS;
  const wave = [...(level.wave ?? [0, 0, 1])];
  // Draw once so a seeded run keeps its per-battle jitter deterministic.
  rand();
  return {
    v: 4,
    seed: level.seed >>> 0,
    theme: level.theme,
    cells,
    tanks: [player],
    bullets: [],
    blasts: [],
    pickups: [],
    popups: [],
    base: newBase(),
    baseWalls,
    wave,
    spawnTimer: SPAWN_FIRST_MS,
    lives: PLAYER_LIVES,
    coins: 0,
    respawn: 0,
    frozen: 0,
    shovel: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    lifeScore: 5000,
    phase: "playing",
    winner: null,
    score: [0, 0],
    time: 0,
    level: level.id,
    levelName: level.name || level.theme,
    endless: level.endless,
    campaign: true,
    log: [
      `Level ${level.id}: ${level.name || level.theme}`,
      "Defend the eagle - destroy every enemy tank.",
    ],
    nextId: 1,
  };
}

/** Queues one enemy into the arena; also used by the wave spawner. */
export function spawnEnemy(  state: TankState,
  kind: number,
  spawnIndex = 0,
  target = 0,
  role: EnemyRole = "basic",
  carrier = false,
): RTank {
  const spawn = ENEMY_SPAWNS[spawnIndex] ?? ENEMY_SPAWNS[0]!;
  const enemy = makeTank(kind, (spawn[0] + 0.5) * CELL, (spawn[1] + 0.5) * CELL, Math.PI, target, role);
  enemy.shield = SPAWN_SHIELD_MS;
  enemy.carrier = carrier;
  if (target === 2) enemy.ai.patrol = 4500 + kind * 300;
  state.tanks.push(enemy);
  return enemy;
}

/** Dresses the player's tank as the tier chosen in the main menu. */
export function setPlayerTank(state: TankState, kind: number): void {
  const player = state.tanks[0];
  if (!player) return;
  const index = Math.max(0, Math.min(MAX_TIER, Math.floor(Number(kind) || 0)));
  const type = tankType(index);
  player.kind = index;
  player.maxHp = type.hp;
  player.hp = type.hp;
  player.ammo = type.magazine;
  player.reloadTimer = 0;
}

/**
 * Picks a spread spawn point: clear of walls and tanks, reachable from the
 * defended area (bricks count as reachable because enemies can breach them),
 * and weighted toward points far from the player and the base. Close points
 * are only used when nothing farther qualifies.
 */
function pickEnemySpawn(state: TankState, rand: RandomFn): number {
  const player = state.tanks[0];
  const base = state.base;
  const goal: [number, number] = player?.alive
    ? [Math.floor(player.x / CELL), Math.floor(player.y / CELL)]
    : [BASE_TILE[0], BASE_TILE[1] - 1];

  const options: Array<{ index: number; clearance: number }> = [];
  ENEMY_SPAWNS.forEach(([c, r], index) => {
    if ((state.cells[idx(c, r)] ?? EMPTY) !== EMPTY) return;
    const x = (c + 0.5) * CELL;
    const y = (r + 0.5) * CELL;
    // Keep spawns from stacking on each other.
    if (state.tanks.some((tank) => tank.alive && Math.hypot(tank.x - x, tank.y - y) < CELL * 2)) {
      return;
    }
    if (!connected(state.cells, [c, r], goal)) return;
    const toPlayer = player?.alive ? Math.hypot(player.x - x, player.y - y) : Infinity;
    const toBase = base.alive ? Math.hypot(base.x - x, base.y - y) : Infinity;
    options.push({ index, clearance: Math.min(toPlayer, toBase) });
  });
  if (options.length === 0) return 0;

  // Prefer points at least five tiles from the objective; relax only if none.
  const far = options.filter((option) => option.clearance >= CELL * 5);
  const pool = far.length > 0 ? far : options;
  // Distance-squared weights keep far spawns dominant without killing variety.
  const weights = pool.map((option) => Math.max(1, option.clearance * option.clearance));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = rand() * total;
  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i] ?? 0;
    if (roll <= 0) return pool[i]!.index;
  }
  return pool[pool.length - 1]!.index;
}

/* -------------------------------- movement -------------------------------- */

function hitsBase(state: TankState, x: number, y: number): boolean {
  const base = state.base;
  if (!base.alive) return false;
  const dx = x - base.x;
  const dy = y - base.y;
  return dx * dx + dy * dy < (TANK_RADIUS + BASE_RADIUS) ** 2;
}

function drive(
  state: TankState,
  tank: RTank,
  moveX: number,
  moveY: number,
  speed: number,
  dt: number,
): void {
  const length = Math.hypot(moveX, moveY);
  const nx = length > 0.001 ? moveX / length : 0;
  const ny = length > 0.001 ? moveY / length : 0;
  const under = state.cells[idx(Math.floor(tank.x / CELL), Math.floor(tank.y / CELL))] ?? EMPTY;
  if (under === ICE) {
    // Low grip: the hull carries momentum and answers the stick slowly.
    const grip = Math.min(1, dt * 2.2);
    tank.slideX += (nx * speed - tank.slideX) * grip;
    tank.slideY += (ny * speed - tank.slideY) * grip;
  } else {
    tank.slideX = nx * speed;
    tank.slideY = ny * speed;
  }
  const dx = tank.slideX * dt;
  const dy = tank.slideY * dt;
  const clear = (x: number, y: number): boolean =>
    !blockedAt(state.cells, x, y, TANK_RADIUS) && !hitsBase(state, x, y);
  // Axis-separated so the hull slides along walls instead of sticking.
  if (clear(tank.x + dx, tank.y)) tank.x += dx;
  else tank.slideX = 0;
  if (clear(tank.x, tank.y + dy)) tank.y += dy;
  else tank.slideY = 0;
  if (length > 0.001) tank.body = turnToward(tank.body, Math.atan2(ny, nx), BODY_TURN * dt);
}

function separateTanks(state: TankState): void {
  const tanks = state.tanks;
  for (let a = 0; a < tanks.length; a += 1) {
    const first = tanks[a];
    if (!first?.alive) continue;
    for (let b = a + 1; b < tanks.length; b += 1) {
      const second = tanks[b];
      if (!second?.alive) continue;
      let dx = second.x - first.x;
      let dy = second.y - first.y;
      let distance = Math.hypot(dx, dy);
      if (distance >= TANK_RADIUS * 2) continue;
      if (distance < 0.001) {
        dx = 1;
        dy = 0;
        distance = 1;
      }
      const nx = dx / distance;
      const ny = dy / distance;
      const push = (TANK_RADIUS * 2 - distance) / 2;
      if (!blockedAt(state.cells, first.x - nx * push, first.y - ny * push, TANK_RADIUS)) {
        first.x -= nx * push;
        first.y -= ny * push;
      }
      if (!blockedAt(state.cells, second.x + nx * push, second.y + ny * push, TANK_RADIUS)) {
        second.x += nx * push;
        second.y += ny * push;
      }
    }
  }
}

/* ---------------------------------- combat -------------------------------- */

/** Nudges the barrel onto the enemy when the shot would only just miss. */
function assistAim(state: TankState, actor: number, tank: RTank): void {
  const target = assistTargetIndex(state, actor);
  if (target < 0) return;
  const foe = state.tanks[target];
  if (!foe) return;
  const angle = Math.atan2(foe.y - tank.y, foe.x - tank.x);
  if (Math.abs(angleDiff(tank.turret, angle)) > AIM_ASSIST) return;
  const hit = castRay(state, tank.x, tank.y, tank.turret, BW + BH, actor);
  if (hit.kind === "tank" && hit.tank === target) tank.turret = angle;
}

/** Nearest live enemy for the player, or the player for an enemy. */
function assistTargetIndex(state: TankState, actor: number): number {
  if (actor !== 0) return state.tanks[0]?.alive ? 0 : -1;
  const me = state.tanks[0];
  if (!me) return -1;
  let best = -1;
  let bestDistance = Infinity;
  for (let i = 1; i < state.tanks.length; i += 1) {
    const tank = state.tanks[i];
    if (!tank?.alive) continue;
    const distance = Math.hypot(tank.x - me.x, tank.y - me.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}

/** Fires one volley of the tank's gun from its current turret angle. */
function spawnVolley(state: TankState, tank: RTank, actor: number): void {
  const type = tankType(tank.kind);
  const offset = TANK_RADIUS + 5;
  const count = Math.max(1, type.shots);
  const shellSpeed = type.bulletSpeed * roleMods(tank.role).bullet;
  for (let i = 0; i < count; i += 1) {
    const spread = count === 1 ? 0 : (i / (count - 1) - 0.5) * type.spread;
    // Flame is a jet, not aimed pellets: jitter each puff deterministically.
    const wobble = type.kind === "flame" ? (((state.nextId * 37) % 100) / 100 - 0.5) * 0.5 : 0;
    const speedJitter = type.kind === "flame" ? 0.7 + (((state.nextId * 53) % 100) / 100) * 0.6 : 1;
    const angle = tank.turret + spread + wobble;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    state.bullets.push({
      id: state.nextId,
      x: tank.x + cos * offset,
      y: tank.y + sin * offset,
      vx: cos * shellSpeed * speedJitter,
      vy: sin * shellSpeed * speedJitter,
      owner: actor,
      life: type.life,
      kind: type.kind,
      tier: tank.kind,
      damage: type.damage,
      pierce: type.pierce,
      splash: type.splash,
      radius: type.bulletRadius,
      struck: [],
    });
    state.nextId += 1;
  }
}

function fireTank(state: TankState, actor: number, cooldown: number): void {
  const tank = state.tanks[actor];
  if (!tank?.alive || tank.cooldown > 0) return;
  if (tank.reloadTimer > 0 || tank.ammo <= 0) return;
  assistAim(state, actor, tank);
  const type = tankType(tank.kind);
  tank.cooldown = cooldown;
  tank.muzzle = 90;
  spawnVolley(state, tank, actor);
  tank.burstLeft = Math.max(0, type.burst - 1);
  tank.burstTimer = type.burstGap;
  // One round per trigger pull, however many pellets it throws.
  tank.ammo -= 1;
  if (tank.ammo <= 0) {
    tank.ammo = 0;
    tank.reloadTimer = type.reload;
  }
}

/** Releases queued burst volleys over time. */
function serviceBurst(state: TankState, tank: RTank, actor: number, dtMs: number): void {
  if (!tank.alive || tank.burstLeft <= 0) return;
  tank.burstTimer -= dtMs;
  if (tank.burstTimer > 0) return;
  spawnVolley(state, tank, actor);
  tank.muzzle = 60;
  tank.burstLeft -= 1;
  tank.burstTimer = tankType(tank.kind).burstGap;
}

function addBlast(
  state: TankState,
  x: number,
  y: number,
  kind: HitKind,
  tone: BulletKind,
  radius = 0,
): void {
  state.blasts.push({ x, y, kind, tone, life: 420, max: 420, radius });
  if (state.blasts.length > 16) state.blasts.shift();
}

function dropPickup(
  state: TankState,
  x: number,
  y: number,
  rand: RandomFn,
  guaranteed = false,
): void {
  state.kills += 1;
  let kind: PickupKind | null = null;
  if (guaranteed) {
    // Carriers always pay out; the star stays the rarest.
    const pool: PickupKind[] = ["star", "shield", "repair", "freeze", "shovel"];
    kind = pool[Math.floor(rand() * pool.length)] ?? "star";
  } else if (state.kills % 3 === 0) {
    kind = "star";
  } else if (rand() < 0.35) {
    const pool: PickupKind[] = ["shield", "repair", "freeze", "shovel", "speed"];
    kind = pool[Math.floor(rand() * pool.length)] ?? "repair";
    if (rand() < 0.08) kind = "life";
  }
  if (!kind) return;
  state.pickups.push({
    id: state.nextId,
    kind,
    x: Math.max(TANK_RADIUS, Math.min(BW - TANK_RADIUS, x)),
    y: Math.max(TANK_RADIUS, Math.min(BH - TANK_RADIUS, y)),
    life: PICKUP_LIFE_S,
  });
  state.nextId += 1;
  if (state.pickups.length > 4) state.pickups.shift();
}

function destroyTank(state: TankState, target: number): void {
  const tank = state.tanks[target];
  if (!tank) return;
  if (target === 0) {
    state.lives = Math.max(0, state.lives - 1);
    pushLog(state, `Player tank destroyed - ${state.lives} lives left.`);
    if (state.lives <= 0) {
      state.phase = "over";
      state.winner = 1;
      pushLog(state, "Out of lives!");
    } else {
      state.respawn = RESPAWN_MS;
    }
    return;
  }
  pushLog(state, `Enemy ${tankType(tank.kind).name} destroyed.`);
}

export function addPopup(state: TankState, x: number, y: number, text: string): void {
  state.popups.push({ x, y, text, life: 900, max: 900 });
  if (state.popups.length > 8) state.popups.shift();
}

function damageTank(
  state: TankState,
  target: number,
  shooter: number,
  cheats: CheatFlags,
  shellDamage = 1,
): boolean {
  const tank = state.tanks[target];
  if (!tank?.alive) return false;
  if (tank.shield > 0) {
    if (target === 0) pushLog(state, "Shield absorbed the shell.");
    return false;
  }
  let damage = Math.max(1, shellDamage);
  if (shooter === 0 && cheats.onehit) damage = MAX_HP;
  if (target === 0 && cheats.god) damage = 0;
  tank.flash = 150;
  if (damage === 0) {
    pushLog(state, "God mode absorbed the shell.");
    return false;
  }
  tank.hp = Math.max(0, tank.hp - damage);
  if (shooter === 0) bumpScore(state, 0, 120);
  if (target === 0) pushLog(state, `Hull hit - ${tank.hp} HP left.`);
  if (tank.hp > 0) return false;
  tank.alive = false;
  destroyTank(state, target);
  if (target !== 0 && shooter === 0) {
    state.combo = Math.min(4, state.combo + 1);
    state.comboTimer = 4000;
    const points = (100 + tank.kind * 40) * state.combo;
    bumpScore(state, 0, points);
    addPopup(state, tank.x, tank.y, state.combo > 1 ? `x${state.combo} +${points}` : `+${points}`);
    // Wallet for the power-up wheel; carriers pay double.
    const coins = 1 + Math.floor(tank.kind / 3) + (tank.carrier ? 1 : 0);
    state.coins += coins;
    addPopup(state, tank.x, tank.y + 12, `+${coins}c`);
  }
  return true;
}

function splashDamage(
  state: TankState,
  x: number,
  y: number,
  radius: number,
  owner: number,
  cheats: CheatFlags,
  rand: RandomFn,
  exclude = -1,
): void {
  if (radius <= 0) return;
  for (let i = 0; i < state.tanks.length; i += 1) {
    if (i === owner || i === exclude) continue;
    // Enemy shells never hurt other enemies, splash included.
    if (owner > 0 && i > 0) continue;
    const tank = state.tanks[i];
    if (!tank?.alive) continue;
    if (Math.hypot(tank.x - x, tank.y - y) > radius) continue;
    const killed = damageTank(state, i, owner, cheats);
    if (killed && i > 0) dropPickup(state, tank.x, tank.y, rand, tank.carrier);
  }
}

/** Ends a shell: wide blast visual plus splash damage around the impact. */
function detonate(
  state: TankState,
  bullet: Bullet,
  kind: HitKind,
  cheats: CheatFlags,
  rand: RandomFn,
  exclude = -1,
): void {
  addBlast(state, bullet.x, bullet.y, kind, bullet.kind, bullet.splash);
  if (bullet.splash > 0) {
    splashDamage(state, bullet.x, bullet.y, bullet.splash, bullet.owner, cheats, rand, exclude);
  }
}

function updateBullets(
  state: TankState,
  dt: number,
  cheats: CheatFlags,
  rand: RandomFn,
): void {
  const keep: Bullet[] = [];
  for (const bullet of state.bullets) {
    bullet.life -= dt;
    if (bullet.life <= 0) {
      // A short-fused splash shell explodes where it runs out instead of fizzling.
      detonate(state, bullet, "none", cheats, rand);
      continue;
    }
    const travel = Math.hypot(bullet.vx, bullet.vy) * dt;
    // Substep so a slow frame cannot tunnel a shell through a wall or tank.
    const steps = Math.max(1, Math.ceil(travel / 5));
    const stepDt = dt / steps;
    let alive = true;
    for (let step = 0; step < steps && alive; step += 1) {
      bullet.x += bullet.vx * stepDt;
      bullet.y += bullet.vy * stepDt;
      if (bullet.x < 0 || bullet.y < 0 || bullet.x >= BW || bullet.y >= BH) {
        detonate(state, bullet, "none", cheats, rand);
        alive = false;
        break;
      }
      const c = Math.floor(bullet.x / CELL);
      const r = Math.floor(bullet.y / CELL);
      const value = state.cells[idx(c, r)] ?? EMPTY;
      if (value === STEEL) {
        detonate(state, bullet, "steel", cheats, rand);
        alive = false;
        break;
      }
      if (value === BRICK1 || value === BRICK2) {
        if (value === BRICK2) state.cells[idx(c, r)] = BRICK1;
        else {
          state.cells[idx(c, r)] = EMPTY;
          if (bullet.owner === 0) bumpScore(state, 0, 15);
        }
        detonate(state, bullet, "brick", cheats, rand);
        alive = false;
        break;
      }
      const base = state.base;
      if (base.alive) {
        const bx = base.x - bullet.x;
        const by = base.y - bullet.y;
        if (bx * bx + by * by < (BASE_RADIUS + bullet.radius) ** 2) {
          base.hp = Math.max(0, base.hp - bullet.damage);
          base.flash = 200;
          detonate(state, bullet, "tank", cheats, rand);
          if (base.hp <= 0) {
            base.alive = false;
            state.phase = "over";
            state.winner = 1;
            pushLog(state, "The eagle base was destroyed!");
          }
          alive = false;
          break;
        }
      }
      for (let t = 0; t < state.tanks.length; t += 1) {
        const tank = state.tanks[t];
        if (!tank?.alive || t === bullet.owner || bullet.struck.includes(t)) continue;
        // Enemy shells never hurt other enemies.
        if (bullet.owner > 0 && t > 0) continue;
        // One burn per hull per window keeps a flame jet from melting tanks instantly.
        if (bullet.kind === "flame" && tank.burnCd > 0) continue;
        const dx = tank.x - bullet.x;
        const dy = tank.y - bullet.y;
        if (dx * dx + dy * dy > (TANK_RADIUS + bullet.radius) ** 2) continue;
        bullet.struck.push(t);
        if (bullet.kind === "flame") tank.burnCd = 220;
        const killed = damageTank(state, t, bullet.owner, cheats, bullet.damage);
        if (killed && t > 0) dropPickup(state, tank.x, tank.y, rand, tank.carrier);
        detonate(state, bullet, "tank", cheats, rand, t);
        if (bullet.pierce > 0) {
          bullet.pierce -= 1;
        } else {
          alive = false;
        }
        break;
      }
    }
    if (alive) keep.push(bullet);
  }
  state.bullets = keep;
}

/* ---------------------------------- bot AI --------------------------------- */

function chasePath(
  cells: readonly Terrain[],
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): number[] | null {
  // Bricks count as passable: the bot breaches them instead of walking into them.
  // Bush and ice are floor, so they stay walkable too.
  const walkable = cells.map((value) =>
    value === BRICK1 || value === BRICK2 || value === BUSH || value === ICE ? EMPTY : value,
  );
  return pathDirs(
    walkable,
    Math.floor(fromX / CELL),
    Math.floor(fromY / CELL),
    Math.floor(toX / CELL),
    Math.floor(toY / CELL),
  );
}

/**
 * One enemy: close on its target along a BFS path, breach walls on the route,
 * then strafe and fire once it has a firing line. Speed, armour and rate of
 * fire come from its tier.
 */
function updateEnemy(
  state: TankState,
  index: number,
  enemy: RTank,
  dt: number,
  rand: RandomFn,
  frozen: boolean,
): void {
  if (!enemy.alive || frozen) return;
  const player = state.tanks[0];
  const base = state.base;
  const memory = enemy.ai;

  // Patrollers wander for a while before joining the assault.
  let targetX: number;
  let targetY: number;
  let huntBase = false;
  if (enemy.target === 2 && memory.patrol > 0) {
    memory.patrol -= dt * 1000;
    if (memory.wanderX < 0) {
      memory.wanderX = 1 + Math.floor(rand() * (COLS - 2));
      memory.wanderY = 1 + Math.floor(rand() * (ROWS - 2));
    }
    targetX = (memory.wanderX + 0.5) * CELL;
    targetY = (memory.wanderY + 0.5) * CELL;
    if (Math.hypot(enemy.x - targetX, enemy.y - targetY) < CELL) memory.wanderX = -1;
  } else {
    if (enemy.target === 2) enemy.target = 0;
    huntBase = enemy.target === 1 || !player?.alive || !player;
    targetX = huntBase && base.alive ? base.x : player?.x ?? base.x;
    targetY = huntBase && base.alive ? base.y : player?.y ?? base.y;
  }

  const type = tankType(enemy.kind);
  const mods = roleMods(enemy.role);
  const patrolling = enemy.target === 2;

  const toTarget = Math.atan2(targetY - enemy.y, targetX - enemy.x);
  const distance = Math.hypot(targetX - enemy.x, targetY - enemy.y);
  const sight = castRay(state, enemy.x, enemy.y, toTarget, distance + TANK_RADIUS, index);
  const sees = patrolling
    ? false
    : huntBase
      ? sight.kind !== "brick" && sight.kind !== "steel"
      : sight.kind === "tank" && sight.tank === 0;

  memory.think -= dt * 1000;
  if (memory.think <= 0 || memory.path.length === 0) {
    memory.think = 280;
    memory.path = chasePath(state.cells, enemy.x, enemy.y, targetX, targetY) ?? [];
  }

  let moveX = 0;
  let moveY = 0;
  let aim = toTarget;

  if (sees && distance < 320) {
    memory.strafe -= dt * 1000;
    if (memory.strafe <= 0) {
      memory.strafe = 500 + rand() * 700;
      memory.strafeDir = rand() < 0.5 ? -1 : 1;
    }
    const strafe = toTarget + (Math.PI / 2) * memory.strafeDir;
    moveX = Math.cos(strafe);
    moveY = Math.sin(strafe);
  } else {
    const next = memory.path[0];
    if (next !== undefined) {
      const delta = DIRV[next] ?? DIRV[0]!;
      const nc = Math.floor(enemy.x / CELL) + delta[0];
      const nr = Math.floor(enemy.y / CELL) + delta[1];
      const value = state.cells[idx(nc, nr)] ?? EMPTY;
      if (value === BRICK1 || value === BRICK2) {
        // A wall on the route: park and breach it.
        aim = Math.atan2((nr + 0.5) * CELL - enemy.y, (nc + 0.5) * CELL - enemy.x);
      } else {
        moveX = delta[0];
        moveY = delta[1];
        if (!sees) aim = Math.atan2(moveY, moveX);
      }
    }
  }

  // Keep some distance from other enemies so they don't clump up.
  for (let j = 1; j < state.tanks.length; j += 1) {
    if (j === index) continue;
    const mate = state.tanks[j];
    if (!mate?.alive) continue;
    const dx = enemy.x - mate.x;
    const dy = enemy.y - mate.y;
    const gap = Math.hypot(dx, dy);
    if (gap < 0.001 || gap > CELL * 1.8) continue;
    const push = (1 - gap / (CELL * 1.8)) * 1.5;
    moveX += (dx / gap) * push;
    moveY += (dy / gap) * push;
  }

  drive(state, enemy, moveX, moveY, type.speed * mods.speed * 0.75, dt);
  enemy.turret = turnToward(enemy.turret, aim, 3.2 * dt);
  // Flame enemies spray too; everything else reloads slower than the player.
  const reload =
    type.kind === "flame" ? 160 : Math.max(1100, type.cooldown * mods.cooldown * 1.5);
  if (Math.abs(angleDiff(enemy.turret, aim)) < 0.12) fireTank(state, index, reload);
}

/* --------------------------------- update --------------------------------- */

function updatePlayer(state: TankState, dt: number, input: PlayerInput, cheats: CheatFlags): void {
  const me = state.tanks[0];
  if (!me?.alive) return;
  const type = tankType(me.kind);
  drive(state, me, input.moveX, input.moveY, type.speed * (me.boost > 0 ? 1.5 : 1), dt);
  if (input.rotate !== 0) me.turret += input.rotate * MANUAL_TURN * dt;
  else if (input.aim !== null) me.turret = turnToward(me.turret, input.aim, POINTER_TURN * dt);
  if (input.fire) fireTank(state, 0, cheats.rapid ? type.cooldown * 0.4 : type.cooldown);
}

function updateSpawner(state: TankState, dtMs: number, rand: RandomFn): void {
  const active = state.tanks.reduce((count, tank, i) => count + (i > 0 && tank.alive ? 1 : 0), 0);
  // Early levels keep the pressure low while the player learns the controls.
  const cap = state.level < 6 ? 2 : MAX_ACTIVE_ENEMIES;
  state.spawnTimer -= dtMs;
  if (state.spawnTimer > 0 || state.wave.length === 0 || active >= cap) return;
  const kind = state.wave.shift();
  if (kind === undefined) return;
  // Archetypes unlock as the campaign ramps, so level 1 stays a gentle start.
  const roleCount = state.level < 5 ? 1 : state.level < 12 ? 2 : state.level < 25 ? 3 : 4;
  const role = ENEMY_ROLES[Math.floor(rand() * roleCount)] ?? "basic";
  const roll = rand();
  const target = roll < 0.25 ? 1 : roll < 0.55 ? 2 : 0;
  spawnEnemy(state, kind, pickEnemySpawn(state, rand), target, role, rand() < 0.25);
  state.spawnTimer = SPAWN_INTERVAL_MS;
  pushLog(state, `Enemy ${tankType(kind).name} deployed.`);
}

function respawnPlayer(state: TankState): void {
  const [sc, sr] = BASE_SPAWN;
  const player = state.tanks[0];
  if (!player) return;
  // Keep the tank's tier: the menu pick and any stars earned stay with it.
  const type = tankType(player.kind);
  player.x = (sc + 0.5) * CELL;
  player.y = (sr + 0.5) * CELL;
  player.body = -Math.PI / 2;
  player.turret = -Math.PI / 2;
  player.hp = type.hp;
  player.maxHp = type.hp;
  player.alive = true;
  player.shield = RESPAWN_SHIELD_MS;
  player.cooldown = 0;
  player.ammo = type.magazine;
  player.reloadTimer = 0;
  player.burstLeft = 0;
  player.burstTimer = 0;
  player.slideX = 0;
  player.slideY = 0;
  pushLog(state, "Tank respawned with a shield.");
}

function updatePickups(state: TankState, dt: number): void {
  const player = state.tanks[0];
  const keep: Pickup[] = [];
  for (const pickup of state.pickups) {
    pickup.life -= dt;
    if (pickup.life <= 0) continue;
    if (player?.alive && Math.hypot(player.x - pickup.x, player.y - pickup.y) < TANK_RADIUS + 10) {
      applyPickup(state, pickup.kind);
      continue;
    }
    keep.push(pickup);
  }
  state.pickups = keep;
}

function applyPickup(state: TankState, kind: PickupKind): void {
  const player = state.tanks[0];
  if (!player) return;
  addPopup(state, player.x, player.y - 12, PICKUP_POPUP[kind]);
  if (kind === "star") {
    player.kind = Math.min(MAX_TIER, player.kind + 1);
    const next = tankType(player.kind);
    player.maxHp = next.hp;
    player.hp = Math.min(next.hp, player.hp + 2);
    player.shield = Math.max(player.shield, 1200);
    player.ammo = next.magazine;
    player.reloadTimer = 0;
    pushLog(state, `Weapon upgraded: ${next.name}!`);
  } else if (kind === "shield") {
    player.shield = Math.max(player.shield, 4000);
    pushLog(state, "Shield online.");
  } else if (kind === "repair") {
    player.hp = player.maxHp;
    pushLog(state, "Hull repaired.");
  } else if (kind === "freeze") {
    state.frozen = Math.max(state.frozen, FREEZE_MS);
    pushLog(state, "Enemies frozen.");
  } else if (kind === "life") {
    state.lives += 1;
    pushLog(state, "Extra life!");
  } else if (kind === "speed") {
    player.boost = Math.max(player.boost, 6000);
    pushLog(state, "Speed boost!");
  } else {
    state.shovel = SHOVEL_MS;
    for (const i of state.baseWalls) state.cells[i] = STEEL;
    pushLog(state, "Base walls reinforced.");
  }
}

/** Advances the battle by one frame. `dtMs` is clamped so a tab switch cannot teleport tanks. */
export function updateWorld(
  state: TankState,
  dtMs: number,
  input: PlayerInput,
  env: WorldEnv = {},
): void {
  if (state.phase !== "playing") return;
  const dt = Math.max(0, Math.min(50, dtMs)) / 1000;
  if (dt <= 0) return;
  const cheats = env.cheats ?? NO_CHEATS;
  const rand = env.rand ?? Math.random;
  state.time += dt;

  for (const tank of state.tanks) {
    tank.cooldown = Math.max(0, tank.cooldown - dtMs);
    tank.flash = Math.max(0, tank.flash - dtMs);
    tank.muzzle = Math.max(0, tank.muzzle - dtMs);
    tank.shield = Math.max(0, tank.shield - dtMs);
    tank.boost = Math.max(0, tank.boost - dtMs);
    tank.burnCd = Math.max(0, tank.burnCd - dtMs);
    if (tank.reloadTimer > 0) {
      tank.reloadTimer = Math.max(0, tank.reloadTimer - dtMs);
      if (tank.reloadTimer === 0) tank.ammo = tankType(tank.kind).magazine;
    }
  }
  state.base.flash = Math.max(0, state.base.flash - dtMs);
  state.frozen = Math.max(0, state.frozen - dtMs);
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dtMs);
    if (state.comboTimer === 0) state.combo = 0;
  }
  if (state.shovel > 0) {
    state.shovel = Math.max(0, state.shovel - dtMs);
    if (state.shovel === 0) {
      for (const i of state.baseWalls) if (state.cells[i] === STEEL) state.cells[i] = BRICK2;
    }
  }
  if (state.respawn > 0) {
    state.respawn = Math.max(0, state.respawn - dtMs);
    if (state.respawn === 0 && state.lives > 0) respawnPlayer(state);
  }

  updatePlayer(state, dt, input, cheats);
  updateSpawner(state, dtMs, rand);
  const enemiesFrozen = cheats.freeze || state.frozen > 0;
  for (let i = 1; i < state.tanks.length; i += 1) {
    const enemy = state.tanks[i];
    if (enemy) updateEnemy(state, i, enemy, dt, rand, enemiesFrozen);
  }
  // Burst volleys keep firing after the trigger pull, for every tank.
  for (let i = 0; i < state.tanks.length; i += 1) {
    const tank = state.tanks[i];
    if (tank) serviceBurst(state, tank, i, dtMs);
  }
  separateTanks(state);
  updateBullets(state, dt, cheats, rand);
  updatePickups(state, dt);
  for (const popup of state.popups) popup.life -= dtMs;
  state.popups = state.popups.filter((popup) => popup.life > 0);
  // Classic arcade extra life at each score threshold.
  const points = state.score[0] ?? 0;
  while (points >= state.lifeScore) {
    state.lives += 1;
    state.lifeScore += 5000;
    pushLog(state, "Extra life earned!");
  }
  for (const blast of state.blasts) blast.life -= dtMs;
  state.blasts = state.blasts.filter((blast) => blast.life > 0);
  // A kill inside updateBullets flips the phase; leave a clean arena behind.
  if (state.winner !== null) state.bullets = [];

  const enemiesLeft = state.tanks.some((tank, i) => i > 0 && tank.alive);
  if (state.phase === "playing" && state.wave.length === 0 && !enemiesLeft) {
    state.phase = "over";
    state.winner = 0;
    pushLog(state, "All enemies destroyed - level clear!");
  }
}

/* --------------------------------- helpers -------------------------------- */

/** Short coaching line, shown when the player toggles Hint. */
export function hintLine(state: TankState, actor = 0): string {
  if (state.phase === "over") {
    if (state.winner === 0) return "Level clear! The next level is unlocked.";
    if (!state.base.alive) return "Base destroyed - retry the level.";
    return "Out of lives - retry the level.";
  }
  const me = state.tanks[actor];
  if (!state.base.alive) return "The eagle is gone.";
  if (state.base.hp <= 1) return "Base critical - fall back and defend the eagle!";
  if (!me?.alive) return "Respawning... keep the base safe.";
  if (me.hp <= 1) return "Hull critical - keep moving and break line of sight.";
  const enemies = state.tanks.reduce((n, tank, i) => n + (i > 0 && tank.alive ? 1 : 0), 0);
  if (enemies === 0 && state.wave.length > 0) return "Next enemy incoming - hold the line.";
  return "Drive, aim and hold fire - grab stars to upgrade your tank.";
}

/** Applies the in-game cheat actions that change the arena directly. */
export function applyCheat(state: TankState, op: "heal" | "clear"): void {
  if (op === "heal") {
    const me = state.tanks[0];
    if (me) me.hp = me.maxHp;
    pushLog(state, "Cheat: hull repaired.");
    return;
  }
  for (let i = 0; i < state.cells.length; i += 1) {
    if (state.cells[i] === BRICK2 || state.cells[i] === BRICK1) state.cells[i] = EMPTY;
  }
  pushLog(state, "Cheat: all brick walls cleared.");
}

/* ------------------------------ power-up wheel ---------------------------- */

export type WheelItem = "shield" | "speed" | "repair" | "freeze" | "life";

export const WHEEL_ITEMS: readonly WheelItem[] = ["shield", "speed", "repair", "freeze", "life"];

export const WHEEL_COSTS: Readonly<Record<WheelItem, number>> = {
  shield: 2,
  speed: 2,
  repair: 3,
  freeze: 3,
  life: 5,
};

/** Spends coins on a wheel power-up. Returns false when the wallet or hull is short. */
export function buyWheelItem(state: TankState, item: WheelItem): boolean {
  const cost = WHEEL_COSTS[item] ?? 0;
  if (state.coins < cost) return false;
  const player = state.tanks[0];
  const needsPlayer = item === "shield" || item === "speed" || item === "repair";
  if (needsPlayer && !player?.alive) return false;
  state.coins -= cost;
  if (item === "shield" && player) player.shield = Math.max(player.shield, 4000);
  else if (item === "speed" && player) player.boost = Math.max(player.boost, 6000);
  else if (item === "repair" && player) player.hp = player.maxHp;
  else if (item === "freeze") state.frozen = Math.max(state.frozen, FREEZE_MS);
  else if (item === "life") state.lives += 1;
  addPopup(
    state,
    player?.x ?? state.base.x,
    (player?.y ?? state.base.y) - 14,
    item === "life" ? "1UP" : item.toUpperCase(),
  );
  return true;
}

/* ------------------------------ serialisation ----------------------------- */

/** Structural problems with a level payload (empty = valid). */
export function levelPayloadProblems(level: TankLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!level.theme || !(THEMES as readonly string[]).includes(level.theme)) {
    problems.push(`Unknown theme "${level.theme ?? ""}".`);
  }
  if (level.map) {
    if (level.map.length !== ROWS) problems.push(`Map must have ${ROWS} rows, got ${level.map.length}.`);
    level.map.forEach((row, r) => {
      if (row.length !== COLS) problems.push(`Row ${r} must have ${COLS} cells, got ${row.length}.`);
      for (const ch of row) {
        if (!(ch in TILE)) problems.push(`Row ${r} has unknown tile "${ch}".`);
      }
    });
  } else if (!Number.isFinite(level.seed)) {
    problems.push("Generated level needs a numeric seed.");
  }
  return problems;
}
