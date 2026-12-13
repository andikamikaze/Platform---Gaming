/*
 * Pure Railway Empire Tycoon rules: the 12x12 rail grid, the city connection
 * check, the build economy, the exact Steiner-tree reference solver and the
 * deterministic endless generator, ported from Gaming/railway-empire-tycoon.js.
 *
 * No Phaser, no DOM: the play session, the Phaser scene, the campaign
 * validator and the unit tests all share this module.
 */

export const GRID_SIZE = 12;
export const TRACK_COST = 100;
export const CAMPAIGN_TOTAL = 100;
export const MAX_LEVEL = 9999;

/* Grid cell values, same encoding as the legacy canvas board. */
export const EMPTY = 0;
export const TRACK = 1;
export const CITY = 2;
export const BLOCKED = 3;
export type CellValue = typeof EMPTY | typeof TRACK | typeof CITY | typeof BLOCKED;
export type Grid = CellValue[][];
export type GridPoint = readonly [number, number];

const DIRS: readonly GridPoint[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Legacy clampLevel: 1..9999, NaN becomes 1. */
export function clampLevel(value: number): number {
  return clamp(Math.floor(Number(value) || 1), 1, MAX_LEVEL);
}

export interface RailwayAi {
  skill: number;
  aggression: number;
}

export interface RailwayModifiers {
  blocked?: GridPoint[];
}

/** One campaign scenario. Plain serialisable data. */
export interface RailwayLevelDef {
  id: number;
  name: string;
  cities: GridPoint[];
  startCapital: number;
  /** Minimum budget left when every city is connected. */
  targetMoney: number;
  ai: RailwayAi;
  objective: "connect_all";
  modifiers: RailwayModifiers;
  note: string;
  endless?: boolean;
}

export interface ReferenceRun {
  parTracks: number;
  parLeftover: number;
  targetMet: boolean;
  withinClaim: boolean;
}

export type LevelStatus = "playing" | "won" | "lost";

export interface BoardState {
  grid: Grid;
  budget: number;
  tracks: number;
  status: LevelStatus;
}

export type BuildOutcome =
  | "built"
  | "won"
  | "lost-target"
  | "lost-budget"
  | "lost-target-budget"
  | "invalid";

export type BuildReason = "ok" | "over" | "outside" | "blocked" | "occupied" | "disconnected" | "budget";

/* -------------------------------- randomness ------------------------------- */

/** Deterministic mulberry32 RNG: the same level always generates the same map. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------- reference solver ----------------------------- */

const steinerCache = new Map<string, number>();

function cacheKey(cities: readonly GridPoint[], blocked: readonly GridPoint[]): string {
  const a = cities.map(([r, c]) => `${r},${c}`).join(";");
  const b = blocked.map(([r, c]) => `${r},${c}`).join(";");
  return `${a}|${b}`;
}

/**
 * Reference solver (legacy minTrackCells): minimum number of rail cells
 * (non-city) that connects every city on the 12x12 grid while avoiding blocked
 * cells. Dreyfus-Wagner Steiner DP + 0-1 BFS. 1e9 means unreachable.
 */
export function minTrackCells(cities: readonly GridPoint[], blocked: readonly GridPoint[] = []): number {
  const key = cacheKey(cities, blocked);
  const cached = steinerCache.get(key);
  if (cached !== undefined) return cached;
  const result = computeMinTrackCells(cities, blocked);
  steinerCache.set(key, result);
  return result;
}

function computeMinTrackCells(cities: readonly GridPoint[], blocked: readonly GridPoint[]): number {
  const count = cities.length;
  if (count <= 1) return 0;
  const nodes = GRID_SIZE * GRID_SIZE;
  const terminal = new Uint8Array(nodes);
  cities.forEach(([r, c], index) => {
    terminal[r * GRID_SIZE + c] = index + 1;
  });
  const wall = new Uint8Array(nodes);
  for (const [r, c] of blocked) wall[r * GRID_SIZE + c] = 1;

  const INF = 1e9;
  const masks = 1 << count;
  const dp: Int32Array[] = Array.from({ length: masks }, () => new Int32Array(nodes).fill(INF));
  cities.forEach(([r, c], index) => {
    dp[1 << index]![r * GRID_SIZE + c] = 0;
  });

  for (let mask = 1; mask < masks; mask += 1) {
    const d = dp[mask]!;
    for (let sub = (mask - 1) & mask; sub; sub = (sub - 1) & mask) {
      const other = mask ^ sub;
      if (!other || sub > other) continue;
      const a = dp[sub]!;
      const b = dp[other]!;
      for (let v = 0; v < nodes; v += 1) {
        const value = a[v]! + b[v]!;
        if (value < d[v]!) d[v] = value;
      }
    }

    /* 0-1 BFS: entering a city terminal is free, every other cell costs one rail. */
    const deque: number[] = [];
    const inQueue = new Uint8Array(nodes);
    for (let v = 0; v < nodes; v += 1) {
      if (d[v]! < INF) {
        deque.push(v);
        inQueue[v] = 1;
      }
    }
    while (deque.length > 0) {
      const v = deque.shift();
      if (v === undefined) continue;
      inQueue[v] = 0;
      const row = Math.floor(v / GRID_SIZE);
      const col = v % GRID_SIZE;
      for (const [dr, dc] of DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        const u = nr * GRID_SIZE + nc;
        if (wall[u]) continue;
        const weight = terminal[u] ? 0 : 1;
        const next = d[v]! + weight;
        if (next < d[u]!) {
          d[u] = next;
          if (!inQueue[u]) {
            inQueue[u] = 1;
            if (weight === 0) deque.unshift(u);
            else deque.push(u);
          }
        }
      }
    }
  }

  const full = dp[masks - 1]!;
  let best = INF;
  for (let v = 0; v < nodes; v += 1) best = Math.min(best, full[v]!);
  return best;
}

/**
 * Legacy referenceRun: the optimal rail count, the leftover budget it leaves
 * and whether the level target is reachable (and kept under 75% of it).
 */
export function referenceRun(level: RailwayLevelDef): ReferenceRun {
  const parTracks = minTrackCells(level.cities, level.modifiers.blocked ?? []);
  const parLeftover = level.startCapital - parTracks * TRACK_COST;
  return {
    parTracks,
    parLeftover,
    targetMet: parLeftover >= level.targetMoney,
    withinClaim: level.targetMoney <= Math.floor(parLeftover * 0.75),
  };
}

/** True when the optimal network still leaves the level target in the bank. */
export function isLevelSolvable(level: RailwayLevelDef): boolean {
  return referenceRun(level).targetMet;
}

/* --------------------------- endless generator ----------------------------- */

const ENDLESS_NAMES = [
  "Lintas Fajar",
  "Rel Baja",
  "Jalur Kabut",
  "Simpang Naga",
  "Kota Mega",
  "Lintas Malam",
  "Rel Emas",
  "Jembatan Langit",
  "Pulau Rel",
  "Imperium Tanpa Batas",
] as const;

/**
 * Legacy generateEndlessLevel: deterministic from the level number. The target
 * derives from the exact Steiner solution, so every generated level is
 * solvable and gets tighter as the campaign goes on.
 */
export function generateEndlessLevel(levelNum: number): RailwayLevelDef {
  const num = clamp(
    Math.floor(Number(levelNum) || CAMPAIGN_TOTAL + 1),
    CAMPAIGN_TOTAL + 1,
    MAX_LEVEL,
  );
  const k = num - CAMPAIGN_TOTAL;
  const rng = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const tier = Math.floor((k - 1) / 25);
  const cityCount = Math.min(6, 3 + tier);
  const t = Math.min(1, (k - 1) / 200);

  const cities: GridPoint[] = [];
  let guard = 0;
  while (cities.length < cityCount && guard < 400) {
    guard += 1;
    const r = 1 + Math.floor(rng() * 10);
    const c = 1 + Math.floor(rng() * 10);
    if (cities.every(([rr, cc]) => Math.abs(rr - r) + Math.abs(cc - c) >= 3)) cities.push([r, c]);
  }

  const wallCount = Math.floor(rng() * (2 + t * 6)) + (tier > 0 ? Math.floor(t * 4) : 0);
  let blocked: GridPoint[] = [];
  guard = 0;
  while (blocked.length < wallCount && guard < 300) {
    guard += 1;
    const r = Math.floor(rng() * GRID_SIZE);
    const c = Math.floor(rng() * GRID_SIZE);
    if (cities.some(([rr, cc]) => Math.abs(rr - r) + Math.abs(cc - c) <= 1)) continue;
    if (blocked.some(([rr, cc]) => rr === r && cc === c)) continue;
    blocked.push([r, c]);
  }
  if (minTrackCells(cities, blocked) >= 1e9) blocked = [];

  const optimal = minTrackCells(cities, blocked);
  const reserve = Math.max(400, Math.round((1700 - t * 1150 + rng() * 200) / 50) * 50);
  const fraction = Math.min(0.75, 0.55 + t * 0.2);
  const startCapital = Math.ceil((optimal * TRACK_COST + reserve) / 100) * 100;
  const targetMoney = Math.max(100, Math.floor((reserve * fraction) / 100) * 100);

  return {
    id: num,
    name: `${ENDLESS_NAMES[(k - 1) % ENDLESS_NAMES.length] ?? "Imperium Tanpa Batas"} #${k}`,
    cities,
    startCapital,
    targetMoney,
    ai: { skill: +(0.55 + t * 0.4).toFixed(2), aggression: +(0.5 + t * 0.45).toFixed(2) },
    objective: "connect_all",
    modifiers: blocked.length > 0 ? { blocked } : {},
    note: "Endless seeded: target dihitung dari solusi Steiner optimal.",
    endless: true,
  };
}

/** "Level 12/100" for the campaign, "Endless 12 (Lv 112)" past level 100. */
export function levelLabel(levelNum: number): string {
  const n = clampLevel(levelNum);
  return n <= CAMPAIGN_TOTAL
    ? `Level ${n}/${CAMPAIGN_TOTAL}`
    : `Endless ${n - CAMPAIGN_TOTAL} (Lv ${n})`;
}

/* --------------------------------- board ---------------------------------- */

export function createBoard(level: RailwayLevelDef): Grid {
  const grid: Grid = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => EMPTY as CellValue),
  );
  for (const [r, c] of level.cities) {
    const row = grid[r];
    if (row) row[c] = CITY;
  }
  for (const [r, c] of level.modifiers.blocked ?? []) {
    const row = grid[r];
    if (row && row[c] === EMPTY) row[c] = BLOCKED;
  }
  return grid;
}

export function createBoardState(level: RailwayLevelDef): BoardState {
  return { grid: createBoard(level), budget: level.startCapital, tracks: 0, status: "playing" };
}

/**
 * Which cities are reachable from the first city through rails and cities.
 * Connected cities are also valid rail anchors, exactly like the legacy BFS.
 */
export function connectedCityMask(grid: Grid, cities: readonly GridPoint[]): boolean[] {
  const mask = cities.map(() => false);
  const first = cities[0];
  if (!first) return mask;

  const cityIndex = new Map<number, number>();
  cities.forEach(([r, c], index) => {
    const key = r * GRID_SIZE + c;
    if (!cityIndex.has(key)) cityIndex.set(key, index);
  });

  const visited = new Set<number>();
  const queue: GridPoint[] = [first];
  const firstKey = first[0] * GRID_SIZE + first[1];
  visited.add(firstKey);
  const firstIndex = cityIndex.get(firstKey);
  if (firstIndex !== undefined) mask[firstIndex] = true;

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    for (const [dr, dc] of DIRS) {
      const nr = current[0] + dr;
      const nc = current[1] + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const key = nr * GRID_SIZE + nc;
      if (visited.has(key)) continue;
      const value = grid[nr]?.[nc] ?? EMPTY;
      if (value !== TRACK && value !== CITY) continue;
      visited.add(key);
      const index = cityIndex.get(key);
      if (index !== undefined) mask[index] = true;
      queue.push([nr, nc]);
    }
  }
  return mask;
}

export function connectedCities(grid: Grid, cities: readonly GridPoint[]): number {
  return connectedCityMask(grid, cities).filter(Boolean).length;
}

export function allCitiesConnected(grid: Grid, cities: readonly GridPoint[]): boolean {
  return connectedCities(grid, cities) === cities.length;
}

/** A rail may only extend the network: next to a city or an existing rail. */
export function adjacentToNetwork(grid: Grid, r: number, c: number): boolean {
  for (const [dr, dc] of DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
    const value = grid[nr]?.[nc] ?? EMPTY;
    if (value === TRACK || value === CITY) return true;
  }
  return false;
}

export function buildCheck(board: BoardState, r: number, c: number): BuildReason {
  if (board.status !== "playing") return "over";
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) {
    return "outside";
  }
  const cell = board.grid[r]?.[c] ?? BLOCKED;
  if (cell === BLOCKED) return "blocked";
  if (cell !== EMPTY) return "occupied";
  if (!adjacentToNetwork(board.grid, r, c)) return "disconnected";
  if (board.budget < TRACK_COST) return "budget";
  return "ok";
}

/**
 * Legacy build action: place one rail, pay for it and settle the level when
 * the cities connect or the remaining budget can no longer reach the target.
 */
export function buildTrack(board: BoardState, level: RailwayLevelDef, r: number, c: number): BuildOutcome {
  if (buildCheck(board, r, c) !== "ok") return "invalid";
  const row = board.grid[r];
  if (!row) return "invalid";

  row[c] = TRACK;
  board.budget -= TRACK_COST;
  board.tracks += 1;

  if (allCitiesConnected(board.grid, level.cities)) {
    if (board.budget >= level.targetMoney) {
      board.status = "won";
      return "won";
    }
    board.status = "lost";
    return "lost-target";
  }
  if (board.budget < TRACK_COST) {
    board.status = "lost";
    return "lost-budget";
  }
  if (board.budget < level.targetMoney) {
    board.status = "lost";
    return "lost-target-budget";
  }
  return "built";
}

/** Player-facing reason for a rejected build. */
export function buildReasonText(reason: BuildReason): string {
  switch (reason) {
    case "budget":
      return "Anggaran tidak cukup untuk rel baru.";
    case "disconnected":
      return "Rel harus bersebelahan dengan kota atau rel yang sudah ada.";
    case "blocked":
      return "Sel air/batu tidak bisa dibangun.";
    case "occupied":
      return "Sel itu sudah terisi.";
    case "outside":
      return "Di luar peta.";
    case "over":
      return "Level sudah selesai.";
    default:
      return "";
  }
}

/* ------------------------------ level checks ------------------------------- */

/** Structural and solvability problems with one level definition (empty = valid). */
export function levelProblems(level: RailwayLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1 || level.id > MAX_LEVEL) {
    problems.push(`Level id is invalid: ${level.id}.`);
  }
  if (!level.name.trim()) problems.push(`Level ${level.id} has no name.`);
  if (level.objective !== "connect_all") {
    problems.push(`Level ${level.id} objective must be connect_all, got ${String(level.objective)}.`);
  }
  if (level.cities.length < 2 || level.cities.length > 8) {
    problems.push(`Level ${level.id} needs 2-8 cities, got ${level.cities.length}.`);
  }

  const cityKeys = new Set<string>();
  for (const [r, c] of level.cities) {
    if (
      !Number.isInteger(r) ||
      !Number.isInteger(c) ||
      r < 0 ||
      r >= GRID_SIZE ||
      c < 0 ||
      c >= GRID_SIZE
    ) {
      problems.push(`Level ${level.id} has a city outside the grid: ${r},${c}.`);
      continue;
    }
    const key = `${r},${c}`;
    if (cityKeys.has(key)) problems.push(`Level ${level.id} has a duplicate city at ${key}.`);
    cityKeys.add(key);
  }

  const blockedKeys = new Set<string>();
  for (const [r, c] of level.modifiers.blocked ?? []) {
    if (
      !Number.isInteger(r) ||
      !Number.isInteger(c) ||
      r < 0 ||
      r >= GRID_SIZE ||
      c < 0 ||
      c >= GRID_SIZE
    ) {
      problems.push(`Level ${level.id} has a blocked cell outside the grid: ${r},${c}.`);
      continue;
    }
    const key = `${r},${c}`;
    if (blockedKeys.has(key)) problems.push(`Level ${level.id} has a duplicate blocked cell at ${key}.`);
    blockedKeys.add(key);
    if (cityKeys.has(key)) problems.push(`Level ${level.id} blocks a city cell at ${key}.`);
  }

  if (!Number.isFinite(level.startCapital) || level.startCapital <= 0) {
    problems.push(`Level ${level.id} starting capital is invalid: ${level.startCapital}.`);
  }
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= 0) {
    problems.push(`Level ${level.id} target money is invalid: ${level.targetMoney}.`);
  }
  if (!(level.ai.skill >= 0 && level.ai.skill <= 1)) {
    problems.push(`Level ${level.id} AI skill is out of range: ${level.ai.skill}.`);
  }
  if (!(level.ai.aggression >= 0 && level.ai.aggression <= 1)) {
    problems.push(`Level ${level.id} AI aggression is out of range: ${level.ai.aggression}.`);
  }

  const run = referenceRun(level);
  if (!Number.isFinite(run.parTracks) || run.parTracks >= 1e9) {
    problems.push(`Level ${level.id} cities cannot be connected around the blocked cells.`);
    return problems;
  }
  if (!run.targetMet) {
    problems.push(
      `Level ${level.id} target ${level.targetMoney} exceeds the optimal leftover ${run.parLeftover}.`,
    );
  } else if (!run.withinClaim) {
    problems.push(
      `Level ${level.id} target ${level.targetMoney} exceeds 75% of the optimal leftover ${run.parLeftover}.`,
    );
  }
  return problems;
}

/** "$1234" like the legacy chips (no grouping, dollar sign in front). */
export function formatMoney(value: number): string {
  return `$${Math.round(Number(value) || 0)}`;
}
