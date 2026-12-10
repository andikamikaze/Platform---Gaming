/*
 * Pure Lost Island rules, map generation, quest validation and turn reducer,
 * ported from Gaming/lost-island.js. No Phaser, no DOM: shared by the scene,
 * the campaign validator and the unit tests.
 *
 * Two survivors race across a 15x11 island: gather resources, craft a bridge
 * and the right barrier tool, cross to the helipad and fire a rescue flare.
 * 3 action points per turn, swamps cost 1 HP, the clock closes the window.
 */

export const IW = 15;
export const IH = 11;
export const TS = 38;
export const VIEW_W = IW * TS;
export const VIEW_H = IH * TS;
export const MAX_HP = 5;
export const AP_TURN = 3;
export const GAME_SECONDS = 300;

export const T = {
  WATER: 0,
  BEACH: 1,
  GRASS: 2,
  FOREST: 3,
  ROCK: 4,
  RIVER: 5,
  SWAMP: 6,
  PASS: 7,
  HELI: 8,
  BRIDGE: 9,
  OPEN: 10,
  GATE: 11,
  CLIMB: 12,
  SCREE: 13,
  CRATE: 14,
  VINE: 15,
} as const;

export const DIR4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export type ResourceName = "wood" | "vine" | "stone" | "cloth" | "herb";
export type ToolName = "bridge" | "rope" | "ladder" | "key" | "flare";
export type LootName = ResourceName | "key";
export type Inventory = Record<ResourceName, number>;
export type Toolbelt = Record<ToolName, number>;
export type LootTable = Partial<Record<LootName, number>>;

export const RES: readonly ResourceName[] = ["wood", "vine", "stone", "cloth", "herb"];
export const TOOLS: readonly ToolName[] = ["bridge", "rope", "ladder", "key", "flare"];

export const BARRIER_TOOL: Record<number, ToolName> = {
  [T.PASS]: "rope",
  [T.GATE]: "key",
  [T.CLIMB]: "ladder",
};

export const RECIPES: Record<ToolName, Partial<Record<ResourceName, number>>> = {
  bridge: { wood: 3 },
  rope: { vine: 3 },
  ladder: { wood: 2, vine: 2 },
  key: {},
  flare: { cloth: 1, stone: 1, wood: 1 },
};

export const LABEL: Record<LootName | ToolName, string> = {
  wood: "Wood",
  vine: "Vine",
  stone: "Stone",
  cloth: "Cloth",
  herb: "Herb",
  bridge: "Bridge kit",
  rope: "Rope",
  ladder: "Ladder",
  key: "Key",
  flare: "Flare",
};

export interface Point {
  x: number;
  y: number;
}

export interface Barrier extends Point {
  type: number;
}

/** One handcrafted island quest, kept in the legacy shape. */
export interface IslandLevelDef {
  id: number;
  name: string;
  time?: number;
  grid: number[][];
  spawns: number[][];
  wreck: [number, number];
  cave: [number, number];
  heli: [number, number];
  barrier: Barrier;
  loot: Record<string, LootTable>;
  objective: string;
}

/** Mutable play map built from a level definition. */
export interface IslandMap {
  grid: number[][];
  spawns: Point[];
  wreck: Point;
  cave: Point;
  heli: Point;
  barrier: Barrier;
  loot: Record<string, LootTable>;
  looted: Record<string, number>;
}

export interface PlayerState {
  x: number;
  y: number;
  hp: number;
  ap: number;
  inv: Inventory;
  tools: Toolbelt;
  alive: boolean;
  escaped: boolean;
  god: boolean;
}

export interface IslandCheats {
  freezeTime: boolean;
  botFreeze: boolean;
}

export interface IslandNote {
  text: string;
  to: number | null;
  id: number;
}

export interface IslandState {
  id: number;
  seed: number;
  bot: number | null;
  levelNum: number | null;
  levelName: string;
  objective: string;
  map: IslandMap;
  players: [PlayerState, PlayerState];
  turn: number;
  turnCount: number;
  timeLeft: number;
  timeLimit: number;
  phase: "playing" | "over";
  winner: number | null;
  reason: string;
  cheats: IslandCheats;
  cheated: boolean;
  note: IslandNote | null;
}

export type CheatKind =
  | "god"
  | "time"
  | "botfreeze"
  | "rich"
  | "tools"
  | "heal"
  | "teleport"
  | "win";

export type IslandAction =
  | { type: "tick" }
  | { type: "cheat"; cheat: CheatKind }
  | { type: "move"; dx: number; dy: number }
  | { type: "search" }
  | { type: "craft"; item: ToolName }
  | { type: "use"; item: "herb" }
  | { type: "end" };

export type Actor = number | "clock";

/* ================================ helpers ================================ */

export const k = (x: number, y: number): string => `${x},${y}`;

export const inB = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < IW && y < IH;

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export function tileAt(grid: readonly (readonly number[])[], x: number, y: number): number {
  return grid[y]?.[x] ?? T.WATER;
}

function setTile(grid: number[][], x: number, y: number, tile: number): void {
  const row = grid[y];
  if (row) row[x] = tile;
}

function distAt(dist: readonly (readonly number[])[], x: number, y: number): number {
  return dist[y]?.[x] ?? -1;
}

/** Deterministic mulberry32 RNG, exactly the legacy sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

export function walkable(t: number, tools?: Partial<Toolbelt> | null): boolean {
  if (t === T.BRIDGE || t === T.OPEN) return true;
  if (t === T.RIVER) return (tools?.bridge ?? 0) > 0;
  const tool = BARRIER_TOOL[t];
  if (tool) return (tools?.[tool] ?? 0) > 0;
  return !(t === T.WATER || t === T.ROCK);
}

export function reach(
  grid: readonly (readonly number[])[],
  sx: number,
  sy: number,
  tools?: Partial<Toolbelt> | null,
): boolean[][] {
  const seen: boolean[][] = Array.from({ length: IH }, () => new Array<boolean>(IW).fill(false));
  if (!inB(sx, sy) || !walkable(tileAt(grid, sx, sy), tools)) return seen;
  const startRow = seen[sy];
  if (!startRow) return seen;
  startRow[sx] = true;
  const queue: Array<[number, number]> = [[sx, sy]];
  for (let i = 0; i < queue.length; i += 1) {
    const current = queue[i];
    if (!current) continue;
    const [x, y] = current;
    for (const [dx, dy] of DIR4) {
      const nx = x + dx;
      const ny = y + dy;
      const row = seen[ny];
      if (!inB(nx, ny) || !row || row[nx]) continue;
      if (!walkable(tileAt(grid, nx, ny), tools)) continue;
      row[nx] = true;
      queue.push([nx, ny]);
    }
  }
  return seen;
}

export function findPath(
  grid: readonly (readonly number[])[],
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  tools?: Partial<Toolbelt> | null,
  avoidSwamp = false,
): Point[] | null {
  if (!inB(tx, ty) || !walkable(tileAt(grid, tx, ty), tools)) return null;
  const attempt = (blockSwamp: boolean): Point[] | null => {
    let block = blockSwamp;
    if (block && tileAt(grid, tx, ty) === T.SWAMP) block = false;
    const prev: Array<Array<Point | null>> = Array.from({ length: IH }, () =>
      new Array<Point | null>(IW).fill(null),
    );
    const seen: boolean[][] = Array.from({ length: IH }, () => new Array<boolean>(IW).fill(false));
    if (!inB(sx, sy)) return null;
    const startRow = seen[sy];
    if (!startRow) return null;
    startRow[sx] = true;
    const queue: Array<[number, number]> = [[sx, sy]];
    for (let i = 0; i < queue.length; i += 1) {
      const current = queue[i];
      if (!current) continue;
      const [x, y] = current;
      for (const [dx, dy] of DIR4) {
        const nx = x + dx;
        const ny = y + dy;
        const row = seen[ny];
        if (!inB(nx, ny) || !row || row[nx] || !walkable(tileAt(grid, nx, ny), tools)) continue;
        if (block && tileAt(grid, nx, ny) === T.SWAMP) continue;
        row[nx] = true;
        const prevRow = prev[ny];
        if (prevRow) prevRow[nx] = { x, y };
        if (nx === tx && ny === ty) {
          const path: Point[] = [];
          let cur: Point = { x: tx, y: ty };
          while (cur.x !== sx || cur.y !== sy) {
            path.push(cur);
            const parent = prev[cur.y]?.[cur.x];
            if (!parent) return null;
            cur = parent;
          }
          return path.reverse();
        }
        queue.push([nx, ny]);
      }
    }
    return null;
  };
  if (!avoidSwamp) return attempt(false);
  return attempt(true) ?? attempt(false);
}

export function distField(
  grid: readonly (readonly number[])[],
  sx: number,
  sy: number,
  tools?: Partial<Toolbelt> | null,
  blockSwamp = false,
): number[][] {
  const dist: number[][] = Array.from({ length: IH }, () => new Array<number>(IW).fill(-1));
  if (!inB(sx, sy)) return dist;
  const startRow = dist[sy];
  if (!startRow) return dist;
  startRow[sx] = 0;
  const queue: Array<[number, number]> = [[sx, sy]];
  for (let i = 0; i < queue.length; i += 1) {
    const current = queue[i];
    if (!current) continue;
    const [x, y] = current;
    const base = distAt(dist, x, y);
    for (const [dx, dy] of DIR4) {
      const nx = x + dx;
      const ny = y + dy;
      const row = dist[ny];
      if (!inB(nx, ny) || !row || (row[nx] ?? -1) >= 0 || !walkable(tileAt(grid, nx, ny), tools)) continue;
      if (blockSwamp && tileAt(grid, nx, ny) === T.SWAMP) continue;
      row[nx] = base + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

/* ============================ map generation ============================ */

/** First validated generated island, exactly like the legacy genMap. */
export function genMap(rng: () => number): IslandMap {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const map = tryMap(rng);
    if (map && validateMap(map)) return map;
  }
  return fallbackMap();
}

function tryMap(rng: () => number): IslandMap | null {
  const R = (n: number): number => Math.floor(rng() * n);
  const grid: number[][] = Array.from({ length: IH }, () => new Array<number>(IW).fill(T.WATER));
  for (let y = 1; y < IH - 1; y += 1) {
    for (let x = 1; x < IW - 1; x += 1) {
      grid[y]![x] = y === 1 || y === IH - 2 || x === 1 || x === IW - 2 ? T.BEACH : T.GRASS;
    }
  }
  const rx0 = 5 + R(4);
  const mx = Math.min(IW - 4, rx0 + 3 + R(2));
  const bType = [T.PASS, T.GATE, T.CLIMB][R(3)] ?? T.PASS;
  const bY = 2 + R(IH - 5);
  let rx = rx0;
  let minRx = rx0;
  let maxRx = rx0;
  for (let y = 1; y < IH - 1; y += 1) {
    if (y > 1 && rng() < 0.45) {
      const nx = rx + (rng() < 0.5 ? -1 : 1);
      if (nx >= 4 && nx <= mx - 3) rx = nx;
    }
    setTile(grid, rx, y, T.RIVER);
    if (rx < minRx) minRx = rx;
    if (rx > maxRx) maxRx = rx;
  }
  let barrier: Barrier | null = null;
  for (let y = 1; y < IH - 1; y += 1) {
    setTile(grid, mx, y, y === bY ? bType : T.ROCK);
    if (y === bY) barrier = { x: mx, y: bY, type: bType };
  }
  if (!barrier) return null;
  const heli: Point = { x: IW - 3, y: rng() < 0.5 ? 2 : IH - 3 };
  const heliTile = tileAt(grid, heli.x, heli.y);
  const blockedTiles: readonly number[] = [T.RIVER, T.ROCK, T.PASS, T.GATE, T.CLIMB];
  if (blockedTiles.includes(heliTile)) return null;
  setTile(grid, heli.x, heli.y, T.HELI);
  const spawns: Point[] = [
    { x: 2, y: 2 + R(3) },
    { x: 2, y: 6 + R(3) },
  ];
  for (const spawn of spawns) setTile(grid, spawn.x, spawn.y, T.GRASS);
  const wreck: Point = { x: 1, y: 1 + R(IH - 2) };
  setTile(grid, wreck.x, wreck.y, T.BEACH);
  const eastX0 = maxRx + 1;
  let cave: Point | null = null;
  for (let attempt = 0; attempt < 120 && !cave; attempt += 1) {
    const x = eastX0 + R(Math.max(1, mx - eastX0));
    const y = 1 + R(IH - 2);
    const tile = tileAt(grid, x, y);
    if (
      x > 1 &&
      x < IW - 2 &&
      y > 0 &&
      y < IH - 1 &&
      x < mx &&
      (tile === T.GRASS || tile === T.BEACH)
    ) {
      cave = { x, y };
    }
  }
  if (!cave) return null;
  const loot: Record<string, LootTable> = {};
  const looted: Record<string, number> = {};
  const keySpots = new Set<string>([
    k(spawns[0]?.x ?? 0, spawns[0]?.y ?? 0),
    k(spawns[1]?.x ?? 0, spawns[1]?.y ?? 0),
    k(wreck.x, wreck.y),
    k(cave.x, cave.y),
    k(heli.x, heli.y),
  ]);
  const nearSpawn = (x: number, y: number, distance: number): boolean =>
    spawns.some((spawn) => Math.abs(x - spawn.x) + Math.abs(y - spawn.y) < distance);
  const place = (
    tile: number,
    count: number,
    x0: number,
    x1: number,
    minDistance: number,
    lootFn?: () => LootTable,
  ): number => {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < 400) {
      tries += 1;
      const x = x0 + R(Math.max(1, x1 - x0 + 1));
      const y = 1 + R(IH - 2);
      if (x < 2 || x > IW - 3 || y < 1 || y > IH - 2) continue;
      const tileNow = tileAt(grid, x, y);
      if (tileNow !== T.GRASS && tileNow !== T.BEACH) continue;
      if (keySpots.has(k(x, y))) continue;
      if (nearSpawn(x, y, minDistance)) continue;
      setTile(grid, x, y, tile);
      if (lootFn) loot[k(x, y)] = lootFn();
      keySpots.add(k(x, y));
      placed += 1;
    }
    return placed;
  };
  const westX1 = Math.max(2, minRx - 1);
  if (place(T.FOREST, 7, 2, westX1, 1, () => ({ wood: 2 })) < 7) return null;
  if (place(T.VINE, 4, 2, westX1, 1, () => ({ vine: 2 })) < 4) return null;
  if (place(T.SCREE, 2, 2, westX1, 1, () => ({ stone: 1 })) < 2) return null;
  if (place(T.FOREST, 3, eastX0, mx - 1, 1, () => ({ wood: 1, vine: 1 })) < 3) return null;
  if (place(T.SCREE, 2, eastX0, mx - 1, 1, () => ({ stone: 1 })) < 2) return null;
  if (place(T.SWAMP, 5, 2, IW - 3, 2, () => ({ herb: 1 })) < 5) return null;
  if (place(T.CRATE, 1, 2, westX1, 1, () => ({ cloth: 1 })) < 1) return null;
  if (
    place(T.CRATE, 1, eastX0, mx - 1, 1, () =>
      rng() < 0.5 ? { herb: 1, vine: 1 } : { wood: 2, stone: 1 },
    ) < 1
  ) {
    return null;
  }
  loot[k(wreck.x, wreck.y)] = { cloth: 3, vine: 1 };
  loot[k(cave.x, cave.y)] = bType === T.GATE ? { stone: 2, herb: 1, key: 1 } : { stone: 2, herb: 1 };
  return { grid, spawns, wreck, cave, heli, barrier, loot, looted };
}

/** Reachability + resource proof for a generated island (legacy validateMap). */
export function validateMap(map: IslandMap): boolean {
  const { grid, spawns, wreck, cave, heli, barrier, loot } = map;
  if (tileAt(grid, barrier.x, barrier.y) !== barrier.type) return false;
  const sumLoot = (seen: readonly (readonly boolean[])[], res: LootName): number => {
    let sum = 0;
    for (const key of Object.keys(loot)) {
      const [xs, ys] = key.split(",");
      const x = Number(xs);
      const y = Number(ys);
      if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
      if (seen[y]?.[x]) sum += loot[key]?.[res] ?? 0;
    }
    return sum;
  };
  const noSwamp = grid.map((row) => row.map((t) => (t === T.SWAMP ? T.ROCK : t)));
  for (const spawn of spawns) {
    const r0 = reach(grid, spawn.x, spawn.y, null);
    if (!r0[wreck.y]?.[wreck.x]) return false;
    if (!reach(noSwamp, spawn.x, spawn.y, null)[wreck.y]?.[wreck.x]) return false;
    let woodT = 0;
    for (const key of Object.keys(loot)) {
      const [xs, ys] = key.split(",");
      const x = Number(xs);
      const y = Number(ys);
      if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
      if ((loot[key]?.wood ?? 0) > 0 && r0[y]?.[x]) woodT += 1;
    }
    if (woodT < 4) return false;
    if (sumLoot(r0, "vine") < 6) return false;
    if (sumLoot(r0, "cloth") < 2) return false;
    const candidates: Point[] = [];
    for (let y = 1; y < IH - 1; y += 1) {
      for (let x = 1; x < IW - 1; x += 1) {
        if (
          tileAt(grid, x, y) === T.RIVER &&
          (r0[y]?.[x - 1] || r0[y]?.[x + 1] || r0[y - 1]?.[x] || r0[y + 1]?.[x])
        ) {
          candidates.push({ x, y });
        }
      }
    }
    if (candidates.length === 0) return false;
    for (const candidate of candidates) {
      const row = grid[candidate.y];
      if (!row) return false;
      const original = row[candidate.x] ?? T.WATER;
      row[candidate.x] = T.BRIDGE;
      const r1 = reach(grid, spawn.x, spawn.y, { bridge: 0, rope: 1, ladder: 1, key: 1 });
      row[candidate.x] = original;
      if (!r1[cave.y]?.[cave.x]) return false;
      if (!r1[barrier.y]?.[barrier.x]) return false;
      if (!r1[heli.y]?.[heli.x]) return false;
      if (sumLoot(r1, "stone") < 2) return false;
    }
  }
  return true;
}

/** Fixed handcrafted fallback island used when generation keeps failing. */
export function fallbackMap(): IslandMap {
  const grid: number[][] = Array.from({ length: IH }, (_, y) =>
    Array.from({ length: IW }, (_, x) =>
      x === 0 || y === 0 || x === IW - 1 || y === IH - 1
        ? T.WATER
        : x === 1 || y === 1 || x === IW - 2 || y === IH - 2
          ? T.BEACH
          : T.GRASS,
    ),
  );
  for (let y = 1; y < IH - 1; y += 1) setTile(grid, 5, y, T.RIVER);
  for (let y = 1; y < IH - 1; y += 1) setTile(grid, 9, y, y === 5 ? T.PASS : T.ROCK);
  const heli: Point = { x: 12, y: 2 };
  setTile(grid, heli.x, heli.y, T.HELI);
  const spawns: Point[] = [
    { x: 2, y: 3 },
    { x: 2, y: 7 },
  ];
  const wreck: Point = { x: 1, y: 5 };
  const cave: Point = { x: 7, y: 5 };
  const barrier: Barrier = { x: 9, y: 5, type: T.PASS };
  const loot: Record<string, LootTable> = {};
  const looted: Record<string, number> = {};
  const put = (x: number, y: number, tile: number, table?: LootTable): void => {
    setTile(grid, x, y, tile);
    if (table) loot[k(x, y)] = table;
  };
  for (const [x, y] of [[3, 2], [4, 3], [3, 4], [3, 6], [4, 7], [3, 8], [4, 5]] as const) {
    put(x, y, T.FOREST, { wood: 2 });
  }
  for (const [x, y] of [[2, 2], [2, 8], [3, 5], [4, 4]] as const) put(x, y, T.VINE, { vine: 2 });
  for (const [x, y] of [[2, 4], [2, 6]] as const) put(x, y, T.SCREE, { stone: 1 });
  for (const [x, y] of [[6, 2], [7, 7], [6, 8]] as const) put(x, y, T.FOREST, { wood: 1, vine: 1 });
  for (const [x, y] of [[7, 3], [6, 6]] as const) put(x, y, T.SCREE, { stone: 1 });
  for (const [x, y] of [[4, 6], [6, 4], [7, 8], [11, 6], [12, 7]] as const) {
    put(x, y, T.SWAMP, { herb: 1 });
  }
  put(3, 3, T.CRATE, { cloth: 1 });
  put(11, 3, T.CRATE, { herb: 1, vine: 1 });
  loot[k(1, 5)] = { cloth: 3, vine: 1 };
  loot[k(7, 5)] = { stone: 2, herb: 1 };
  return { grid, spawns, wreck, cave, heli, barrier, loot, looted };
}

/** 101+ endless island: deterministic generator seeded by the level number. */
export function genEndlessMap(levelNum: number): IslandMap {
  const seed = (Math.imul(levelNum | 0, 1103515245) + 12345) >>> 0;
  return genMap(mulberry32(seed));
}

/** Clones a level definition into a mutable play map. */
export function mapFromLevelDef(def: IslandLevelDef): IslandMap {
  const loot: Record<string, LootTable> = {};
  for (const [key, table] of Object.entries(def.loot)) loot[key] = { ...table };
  return {
    grid: def.grid.map((row) => row.slice()),
    spawns: def.spawns.map((spawn) => ({ x: spawn[0] ?? 0, y: spawn[1] ?? 0 })),
    wreck: { x: def.wreck[0], y: def.wreck[1] },
    cave: { x: def.cave[0], y: def.cave[1] },
    heli: { x: def.heli[0], y: def.heli[1] },
    barrier: { x: def.barrier.x, y: def.barrier.y, type: def.barrier.type },
    loot,
    looted: {},
  };
}

/* ============================== game state ============================== */

export interface NewGameOptions {
  bot?: number | null;
  levelNum?: number | null;
  levelDef?: IslandLevelDef | null;
}

export function newGame(seed: number, opts: NewGameOptions = {}): IslandState {
  const s = seed >>> 0;
  const rng = mulberry32(s);
  const levelNum = opts.levelNum == null ? null : Math.max(1, opts.levelNum | 0);
  const def = opts.levelDef ?? null;
  const map = def ? mapFromLevelDef(def) : genMap(rng);
  const timeLimit = def && Number.isFinite(def.time) ? (def.time ?? GAME_SECONDS) : GAME_SECONDS;
  const first = rng() < 0.5 ? 0 : 1;
  const players: [PlayerState, PlayerState] = [0, 1].map((i) => ({
    x: map.spawns[i]?.x ?? 2,
    y: map.spawns[i]?.y ?? 2 + i * 4,
    hp: MAX_HP,
    ap: i === first ? AP_TURN : 0,
    inv: { wood: 0, vine: 0, stone: 0, cloth: 0, herb: 0 },
    tools: { bridge: 0, rope: 0, ladder: 0, key: 0, flare: 0 },
    alive: true,
    escaped: false,
    god: false,
  })) as [PlayerState, PlayerState];
  return {
    id: s,
    seed: s,
    bot: opts.bot == null ? null : opts.bot,
    levelNum,
    levelName: def ? def.name : levelNum != null ? `Endless Island ${levelNum}` : "Random Island",
    objective: def ? def.objective : "Fire the flare at the helipad.",
    map,
    players,
    turn: first,
    turnCount: 0,
    timeLeft: timeLimit,
    timeLimit,
    phase: "playing",
    winner: null,
    reason: "",
    cheats: { freezeTime: false, botFreeze: false },
    cheated: false,
    note: null,
  };
}

function note(st: IslandState, text: string, to?: number | null): void {
  st.note = { text, to: to == null ? null : to, id: st.note ? st.note.id + 1 : 1 };
}

function fail(st: IslandState, actor: number, text: string): true {
  note(st, text, actor);
  return true;
}

function turnOk(st: IslandState, actor: number): boolean {
  const player = st.players[actor];
  return st.phase === "playing" && st.turn === actor && !!player && player.alive && !player.escaped;
}

function passTurn(st: IslandState): void {
  st.turn = 1 - st.turn;
  st.turnCount += 1;
  const next = st.players[st.turn];
  if (next) next.ap = AP_TURN;
}

function spend(st: IslandState, actor: number): void {
  const player = st.players[actor];
  if (!player) return;
  player.ap -= 1;
  if (player.ap <= 0 && st.phase === "playing") passTurn(st);
}

function finish(st: IslandState, winner: number | null, reason: string): void {
  st.phase = "over";
  st.winner = winner;
  st.reason = reason;
}

export function anyBridge(grid: readonly (readonly number[])[]): boolean {
  for (let y = 0; y < IH; y += 1) {
    for (let x = 0; x < IW; x += 1) if (tileAt(grid, x, y) === T.BRIDGE) return true;
  }
  return false;
}

export function progress(st: IslandState, index: number): number {
  const player = st.players[index];
  if (!player) return -1e6;
  if (player.escaped) return 1e6;
  if (!player.alive) return -1e6;
  const map = st.map;
  const stage =
    (anyBridge(map.grid) ? 1 : 0) +
    (tileAt(map.grid, map.barrier.x, map.barrier.y) === T.OPEN ? 1 : 0) +
    (player.tools.flare > 0 ? 1 : 0);
  return stage * 100 - (Math.abs(player.x - map.heli.x) + Math.abs(player.y - map.heli.y)) + player.hp;
}

export function canCraft(player: PlayerState, item: ToolName): boolean {
  if (item === "key") return false;
  const recipe = RECIPES[item];
  for (const res of Object.keys(recipe) as ResourceName[]) {
    if (player.inv[res] < (recipe[res] ?? 0)) return false;
  }
  return true;
}

/* ============================ turn reducer ============================= */

/** Authoritative reducer, ported from the legacy reduce(). Returns true when state changed. */
export function reduce(st: IslandState, action: IslandAction, actor: Actor): boolean {
  const type = action.type;
  if (type === "tick") {
    if (actor !== "clock" || st.phase !== "playing" || st.cheats.freezeTime) return false;
    st.timeLeft = Math.max(0, st.timeLeft - 1);
    if (st.timeLeft <= 0) {
      const s0 = progress(st, 0);
      const s1 = progress(st, 1);
      finish(st, s0 === s1 ? null : s0 > s1 ? 0 : 1, "Night falls - the rescue window closed.");
    }
    return true;
  }
  if (actor !== 0 && actor !== 1) return false;
  const player = st.players[actor];
  if (!player) return false;

  if (type === "cheat") {
    if (st.phase !== "playing") return false;
    const cheat = action.cheat;
    st.cheated = true;
    if (cheat === "god") {
      player.god = !player.god;
      note(st, `God mode ${player.god ? "on" : "off"}.`, actor);
    } else if (cheat === "time") {
      st.cheats.freezeTime = !st.cheats.freezeTime;
      note(st, `Time ${st.cheats.freezeTime ? "frozen" : "flowing"}.`, actor);
    } else if (cheat === "botfreeze") {
      st.cheats.botFreeze = !st.cheats.botFreeze;
      note(st, `Bot ${st.cheats.botFreeze ? "frozen" : "active"}.`, actor);
    } else if (cheat === "rich") {
      for (const res of RES) player.inv[res] += 5;
      note(st, "+5 of every resource.", actor);
    } else if (cheat === "tools") {
      for (const tool of TOOLS) player.tools[tool] += 1;
      note(st, "+1 of every tool.", actor);
    } else if (cheat === "heal") {
      player.hp = MAX_HP;
      note(st, "Fully healed.", actor);
    } else if (cheat === "teleport") {
      player.x = st.map.heli.x;
      player.y = st.map.heli.y;
      note(st, "Teleported to the helipad.", actor);
    } else if (cheat === "win") {
      player.escaped = true;
      finish(st, actor, "Cheat: instant rescue.");
    } else {
      return false;
    }
    return true;
  }

  if (!turnOk(st, actor)) return false;

  if (type === "move") {
    const dx = action.dx | 0;
    const dy = action.dy | 0;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (!inB(nx, ny)) return false;
    let tile = tileAt(st.map.grid, nx, ny);
    const barrierTool = BARRIER_TOOL[tile];
    if (tile === T.RIVER) {
      if (player.tools.bridge > 0) {
        player.tools.bridge -= 1;
        setTile(st.map.grid, nx, ny, T.BRIDGE);
        tile = T.BRIDGE;
        note(st, "Bridge laid across the river.");
      } else {
        return fail(st, actor, "Deep river - a bridge kit is needed.");
      }
    } else if (barrierTool) {
      if (player.tools[barrierTool] > 0) {
        player.tools[barrierTool] -= 1;
        setTile(st.map.grid, nx, ny, T.OPEN);
        tile = T.OPEN;
        note(
          st,
          barrierTool === "key"
            ? "The ancient gate swings open."
            : barrierTool === "rope"
              ? "Rope fixed - the pass is open."
              : "Ladder set - the cliff is climbable.",
        );
      } else {
        return fail(
          st,
          actor,
          tile === T.PASS
            ? "A rock chimney - rope is needed."
            : tile === T.GATE
              ? "An ancient gate - its key lies in the cave."
              : "A sheer cliff - a ladder would help.",
        );
      }
    } else if (!walkable(tile, null)) {
      return fail(
        st,
        actor,
        tile === T.WATER ? "The sea is too rough to swim." : "Sheer rock - no way through.",
      );
    }
    player.x = nx;
    player.y = ny;
    if (tile === T.SWAMP && !player.god) {
      player.hp -= 1;
      if (player.hp <= 0) {
        player.hp = 0;
        player.alive = false;
        finish(st, 1 - actor, "The swamp claimed a survivor.");
        return true;
      }
      note(st, "The swamp saps you. -1 HP", actor);
    }
    spend(st, actor);
    return true;
  }

  if (type === "search") {
    const key = k(player.x, player.y);
    if (player.x === st.map.heli.x && player.y === st.map.heli.y) {
      if (player.tools.flare > 0) {
        player.tools.flare -= 1;
        player.escaped = true;
        finish(st, actor, "Signal flare fired - the chopper is inbound.");
        return true;
      }
      return fail(st, actor, "The helipad is silent - a signal flare is needed.");
    }
    const loot = st.map.loot[key];
    if (loot) {
      const parts: string[] = [];
      for (const name of Object.keys(loot) as LootName[]) {
        const amount = loot[name] ?? 0;
        if (name === "key") player.tools.key += amount;
        else player.inv[name] += amount;
        parts.push(`+${amount} ${LABEL[name]}`);
      }
      delete st.map.loot[key];
      st.map.looted[key] = 1;
      note(st, parts.join("  \u00b7  "), actor);
      spend(st, actor);
      return true;
    }
    return fail(st, actor, "Nothing to find here.");
  }

  if (type === "craft") {
    const item = action.item;
    const recipe = RECIPES[item];
    if (!canCraft(player, item)) {
      return fail(st, actor, `Not enough materials for ${LABEL[item]}.`);
    }
    for (const res of Object.keys(recipe) as ResourceName[]) {
      player.inv[res] -= recipe[res] ?? 0;
    }
    player.tools[item] += 1;
    note(st, `Crafted: ${LABEL[item]}.`, actor);
    return true;
  }

  if (type === "use") {
    if (action.item !== "herb") return false;
    if (player.inv.herb <= 0) return fail(st, actor, "No herbs left.");
    if (player.hp >= MAX_HP) return fail(st, actor, "Already at full health.");
    player.inv.herb -= 1;
    player.hp += 1;
    note(st, "Herb used. +1 HP", actor);
    return true;
  }

  if (type === "end") {
    passTurn(st);
    return true;
  }

  return false;
}

/* ================================ bot AI ================================ */

export function nearestLoot(st: IslandState, player: PlayerState, res: ResourceName): Point | null {
  const scan = (dist: readonly (readonly number[])[]): Point | null => {
    let best: Point | null = null;
    let bestLen = 1e9;
    for (const key of Object.keys(st.map.loot)) {
      const table = st.map.loot[key];
      if (!table?.[res]) continue;
      const [xs, ys] = key.split(",");
      const x = Number(xs);
      const y = Number(ys);
      const d = distAt(dist, x, y);
      if (d >= 0 && d < bestLen) {
        bestLen = d;
        best = { x, y };
      }
    }
    return best;
  };
  return (
    scan(distField(st.map.grid, player.x, player.y, player.tools, true)) ??
    scan(distField(st.map.grid, player.x, player.y, player.tools, false))
  );
}

export function riverSpot(st: IslandState, player: PlayerState): Point | null {
  const dist = distField(st.map.grid, player.x, player.y, null, true);
  let best: Point | null = null;
  let bestLen = 1e9;
  for (let y = 1; y < IH - 1; y += 1) {
    for (let x = 1; x < IW - 1; x += 1) {
      if (tileAt(st.map.grid, x, y) !== T.RIVER) continue;
      for (const [dx, dy] of DIR4) {
        const ax = x + dx;
        const ay = y + dy;
        const d = inB(ax, ay) ? distAt(dist, ax, ay) : -1;
        if (d >= 0 && d < bestLen) {
          bestLen = d;
          best = { x, y };
        }
      }
    }
  }
  return best;
}

function lootUseful(
  table: LootTable,
  goals: ReadonlyArray<{ tool: ToolName }>,
  player: PlayerState,
): boolean {
  if ((table.herb ?? 0) > 0 && player.hp < MAX_HP) return true;
  for (const goal of goals) {
    if (goal.tool === "key") {
      if (table.key) return true;
      continue;
    }
    const recipe = RECIPES[goal.tool];
    for (const res of Object.keys(recipe) as ResourceName[]) {
      if (player.inv[res] < (recipe[res] ?? 0) && table[res]) return true;
    }
  }
  return false;
}

/** Bot brain: one action per call, ported from the legacy botStep. */
export function botStep(st: IslandState): IslandAction {
  const bot = st.bot;
  if (bot == null || st.phase !== "playing" || st.turn !== bot) return { type: "end" };
  const player = st.players[bot];
  if (!player || !player.alive || player.escaped) return { type: "end" };
  if (player.inv.herb > 0 && player.hp <= 2) return { type: "use", item: "herb" };
  const bridgeBuilt = anyBridge(st.map.grid);
  const barrierOpen = tileAt(st.map.grid, st.map.barrier.x, st.map.barrier.y) === T.OPEN;
  const barrierTool = BARRIER_TOOL[st.map.barrier.type] ?? "rope";
  const goals: Array<{ tool: ToolName }> = [];
  if (!bridgeBuilt && player.tools.bridge <= 0) goals.push({ tool: "bridge" });
  if (!barrierOpen && player.tools[barrierTool] <= 0) goals.push({ tool: barrierTool });
  if (player.tools.flare <= 0) goals.push({ tool: "flare" });
  for (const goal of goals) {
    if (goal.tool !== "key" && canCraft(player, goal.tool)) return { type: "craft", item: goal.tool };
  }
  if (player.x === st.map.heli.x && player.y === st.map.heli.y && player.tools.flare > 0) {
    return { type: "search" };
  }
  const here = st.map.loot[k(player.x, player.y)];
  if (here && lootUseful(here, goals, player)) return { type: "search" };
  const plan: Array<{ act?: string; gather?: ToolName }> = [];
  if (!bridgeBuilt) plan.push(player.tools.bridge > 0 ? { act: "river" } : { gather: "bridge" });
  if (!barrierOpen) {
    plan.push(player.tools[barrierTool] > 0 ? { act: "barrier" } : { gather: barrierTool });
  }
  plan.push(player.tools.flare > 0 ? { act: "heli" } : { gather: "flare" });
  let target: Point | null = null;
  for (const step of plan) {
    if (step.act === "river") {
      target = riverSpot(st, player);
      if (target) break;
      continue;
    }
    if (step.act === "barrier") {
      target = { x: st.map.barrier.x, y: st.map.barrier.y };
      break;
    }
    if (step.act === "heli") {
      target = { x: st.map.heli.x, y: st.map.heli.y };
      break;
    }
    if (step.gather === "key") {
      const caveLoot = st.map.loot[k(st.map.cave.x, st.map.cave.y)];
      if (caveLoot?.key) {
        target = { x: st.map.cave.x, y: st.map.cave.y };
        break;
      }
      return { type: "end" };
    }
    if (!step.gather) continue;
    const recipe = RECIPES[step.gather];
    for (const res of Object.keys(recipe) as ResourceName[]) {
      if (player.inv[res] < (recipe[res] ?? 0)) {
        target = nearestLoot(st, player, res);
        if (target) break;
      }
    }
    if (target) break;
  }
  if (!target) return { type: "end" };
  if (player.x === target.x && player.y === target.y) return { type: "search" };
  const path = findPath(st.map.grid, player.x, player.y, target.x, target.y, player.tools, true);
  const first = path?.[0];
  if (!first) return { type: "end" };
  return { type: "move", dx: first.x - player.x, dy: first.y - player.y };
}

/* ============================ level validation ========================== */

const KNOWN_LOOT = new Set<string>(["wood", "vine", "stone", "cloth", "herb", "key"]);
const KNOWN_BARRIERS = new Set<number>([T.PASS, T.GATE, T.CLIMB]);

/** Structural problems in one island level (plain data contract). */
export function islandProblems(def: IslandLevelDef): string[] {
  const problems: string[] = [];
  const grid = def.grid;
  if (!Array.isArray(grid) || grid.length !== IH) {
    problems.push(`Expected ${IH} grid rows, got ${Array.isArray(grid) ? grid.length : 0}.`);
    return problems;
  }
  for (let y = 0; y < IH; y += 1) {
    const row = grid[y];
    if (!row || row.length !== IW) {
      problems.push(`Row ${y} must have ${IW} tiles.`);
      continue;
    }
    for (let x = 0; x < IW; x += 1) {
      const tile = row[x];
      if (!Number.isInteger(tile) || tile === undefined || tile < 0 || tile > T.VINE) {
        problems.push(`Invalid tile ${String(tile)} at ${x},${y}.`);
      }
    }
  }
  if (problems.length > 0) return problems;

  if (!Array.isArray(def.spawns) || def.spawns.length !== 2) {
    problems.push(`Expected 2 spawns, got ${Array.isArray(def.spawns) ? def.spawns.length : 0}.`);
  } else {
    for (const spawn of def.spawns) {
      const x = spawn[0] ?? -1;
      const y = spawn[1] ?? -1;
      if (!inB(x, y)) problems.push(`Spawn ${x},${y} is outside the island.`);
      else if (!walkable(tileAt(grid, x, y), null)) problems.push(`Spawn ${x},${y} is not walkable.`);
    }
  }

  const points: ReadonlyArray<readonly [string, readonly [number, number]]> = [
    ["wreck", def.wreck],
    ["cave", def.cave],
    ["heli", def.heli],
  ];
  for (const [name, point] of points) {
    const x = point[0];
    const y = point[1];
    if (!inB(x, y)) problems.push(`${name} ${x},${y} is outside the island.`);
  }
  if (inB(def.heli[0], def.heli[1]) && tileAt(grid, def.heli[0], def.heli[1]) !== T.HELI) {
    problems.push(`Helipad tile must be ${T.HELI} at ${def.heli[0]},${def.heli[1]}.`);
  }

  const barrier = def.barrier;
  if (!inB(barrier.x, barrier.y)) problems.push(`Barrier ${barrier.x},${barrier.y} is outside the island.`);
  else if (!KNOWN_BARRIERS.has(barrier.type)) problems.push(`Unknown barrier type ${barrier.type}.`);
  else if (tileAt(grid, barrier.x, barrier.y) !== barrier.type) {
    problems.push(`Barrier tile mismatch at ${barrier.x},${barrier.y}.`);
  }

  for (const [key, table] of Object.entries(def.loot)) {
    const [xs, ys] = key.split(",");
    const x = Number(xs);
    const y = Number(ys);
    if (!Number.isInteger(x) || !Number.isInteger(y) || !inB(x, y)) {
      problems.push(`Loot key "${key}" is not a tile coordinate.`);
      continue;
    }
    for (const [name, amount] of Object.entries(table)) {
      if (!KNOWN_LOOT.has(name)) problems.push(`Unknown loot "${name}" at ${key}.`);
      if (!Number.isInteger(amount) || (amount ?? 0) <= 0) {
        problems.push(`Loot ${name} at ${key} must be a positive integer.`);
      }
    }
  }
  return problems;
}

function questRequirements(barrierType: number): Record<Exclude<LootName, "herb">, number> {
  const need: Record<Exclude<LootName, "herb">, number> = {
    wood: 4,
    vine: 3,
    stone: 1,
    cloth: 1,
    key: 0,
  };
  const tool = BARRIER_TOOL[barrierType];
  if (tool === "ladder") {
    need.wood += 2;
    need.vine += 2;
  }
  if (tool === "key") need.key = 1;
  return need;
}

function lootTotals(
  loot: Record<string, LootTable>,
  seen: readonly (readonly boolean[])[],
): Record<LootName, number> {
  const totals: Record<LootName, number> = { wood: 0, vine: 0, stone: 0, cloth: 0, herb: 0, key: 0 };
  for (const [key, table] of Object.entries(loot)) {
    const [xs, ys] = key.split(",");
    const x = Number(xs);
    const y = Number(ys);
    if (!Number.isInteger(x) || !Number.isInteger(y) || !seen[y]?.[x]) continue;
    for (const name of Object.keys(table) as LootName[]) totals[name] += table[name] ?? 0;
  }
  return totals;
}

/**
 * Quest solvability: every spawn can reach the wreck, cross a river with a
 * bridge kit, reach the cave / barrier / helipad with the barrier tool, and
 * collect enough loot to craft bridge + barrier tool + flare.
 */
export function islandSolvability(def: IslandLevelDef): string[] {
  const problems: string[] = [];
  if (islandProblems(def).length > 0) return ["Level structure is invalid."];
  const grid = def.grid;
  const need = questRequirements(def.barrier.type);
  const safeGrid = grid.map((row) => row.map((tile) => (tile === T.SWAMP ? T.ROCK : tile)));
  const allTools: Partial<Toolbelt> = { bridge: 1, rope: 1, ladder: 1, key: 1 };
  for (const spawn of def.spawns) {
    const sx = spawn[0] ?? 0;
    const sy = spawn[1] ?? 0;
    const r0 = reach(grid, sx, sy, null);
    if (!r0[def.wreck[1]]?.[def.wreck[0]]) {
      problems.push(`Spawn (${sx},${sy}) cannot reach the wreck.`);
      continue;
    }
    if (!reach(safeGrid, sx, sy, null)[def.wreck[1]]?.[def.wreck[0]]) {
      problems.push(`Spawn (${sx},${sy}) can only reach the wreck through the swamp.`);
    }
    const candidates: Point[] = [];
    for (let y = 1; y < IH - 1; y += 1) {
      for (let x = 1; x < IW - 1; x += 1) {
        if (
          tileAt(grid, x, y) === T.RIVER &&
          (r0[y]?.[x - 1] || r0[y]?.[x + 1] || r0[y - 1]?.[x] || r0[y + 1]?.[x])
        ) {
          candidates.push({ x, y });
        }
      }
    }
    if (candidates.length === 0) {
      problems.push(`Spawn (${sx},${sy}) has no river edge to bridge.`);
      continue;
    }
    let solved = false;
    for (const candidate of candidates) {
      const row = grid[candidate.y];
      if (!row) continue;
      const original = row[candidate.x] ?? T.WATER;
      row[candidate.x] = T.BRIDGE;
      const r1 = reach(grid, sx, sy, allTools);
      row[candidate.x] = original;
      if (!r1[def.cave[1]]?.[def.cave[0]]) continue;
      if (!r1[def.barrier.y]?.[def.barrier.x]) continue;
      if (!r1[def.heli[1]]?.[def.heli[0]]) continue;
      const totals = lootTotals(def.loot, r1);
      if (
        totals.wood >= need.wood &&
        totals.vine >= need.vine &&
        totals.stone >= need.stone &&
        totals.cloth >= need.cloth &&
        totals.key >= need.key
      ) {
        solved = true;
        break;
      }
    }
    if (!solved) problems.push(`Spawn (${sx},${sy}) cannot gather enough loot to finish the quest.`);
  }
  return problems;
}

export function isSolvableIsland(def: IslandLevelDef): boolean {
  return islandProblems(def).length === 0 && islandSolvability(def).length === 0;
}
