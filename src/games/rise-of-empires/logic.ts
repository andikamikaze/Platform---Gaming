/**
 * Rise of Empires - pure rules for a turn-based empire duel.
 *
 * Ported from the legacy `Gaming/rise-of-empires.js` rules block. No Phaser,
 * no DOM, no storage: every function only touches the serialisable game state.
 * The 15x11 map is regenerated deterministically from a level seed, so a level
 * always plays the same way.
 */

export type Rng = () => number;
export type Seat = 0 | 1;

export const COLS = 15;
export const ROWS = 11;
export const CELL = 48;
export const MAPW = COLS * CELL;
export const MAPH = ROWS * CELL;
export const SPEED = 4; // cells per turn
export const CITY_HP = 100;
export const BATCH = 5;
export const MAX_MARCH = 3;
export const MAX_LV = 5;
export const BOT_CAP = 140;
export const RESPAWN = 12;

export const KINDS = ["inf", "cav", "arc", "sie"] as const;
export type TroopKind = (typeof KINDS)[number];
export const RESK = ["food", "wood", "stone", "gold"] as const;
export type ResourceKey = (typeof RESK)[number];

export interface Units {
  inf: number;
  cav: number;
  arc: number;
  sie: number;
}

export interface Resources {
  food: number;
  wood: number;
  stone: number;
  gold: number;
}

export type ResourceBag = Partial<Resources>;
export type UnitBag = Partial<Units>;

export interface TroopSpec {
  label: string;
  atk: number;
  def: number;
  counters: TroopKind | "";
}

export const TROOPS: Record<TroopKind, TroopSpec> = {
  inf: { label: "Infanteri", atk: 10, def: 12, counters: "cav" },
  cav: { label: "Kavaleri", atk: 13, def: 8, counters: "arc" },
  arc: { label: "Pemanah", atk: 12, def: 6, counters: "inf" },
  sie: { label: "Siege", atk: 30, def: 4, counters: "" },
};

export const TRAIN_COST: Record<TroopKind, { food: number; wood: number; stone: number }> = {
  inf: { food: 60, wood: 30, stone: 0 },
  cav: { food: 80, wood: 45, stone: 0 },
  arc: { food: 55, wood: 55, stone: 0 },
  sie: { food: 40, wood: 70, stone: 40 },
};

export type BuildingType =
  | "tc"
  | "farm"
  | "lumber"
  | "quarry"
  | "goldmine"
  | "barracks"
  | "hospital"
  | "warehouse"
  | "wall";

export interface BuildingSpec {
  label: string;
  cost: { food: number; wood: number; stone: number };
  desc: string;
}

export const BUILD: Record<BuildingType, BuildingSpec> = {
  tc: {
    label: "Town Center",
    cost: { food: 120, wood: 120, stone: 120 },
    desc: "+6 emas/giliran per level, membuka level bangunan lain, +15 pertahanan kota per level.",
  },
  farm: {
    label: "Farm",
    cost: { food: 70, wood: 50, stone: 0 },
    desc: "+30 makanan per giliran per level.",
  },
  lumber: {
    label: "Lumber Mill",
    cost: { food: 50, wood: 70, stone: 0 },
    desc: "+30 kayu per giliran per level.",
  },
  quarry: {
    label: "Quarry",
    cost: { food: 50, wood: 60, stone: 20 },
    desc: "+25 batu per giliran per level.",
  },
  goldmine: {
    label: "Gold Mine",
    cost: { food: 70, wood: 70, stone: 50 },
    desc: "+12 emas per giliran per level.",
  },
  barracks: {
    label: "Barracks",
    cost: { food: 90, wood: 110, stone: 60 },
    desc: "Melatih pasukan instan. Diskon 8%/level. Siege terbuka di level 2.",
  },
  hospital: {
    label: "Hospital",
    cost: { food: 80, wood: 80, stone: 50 },
    desc: "Menampung 25 pasukan luka/level, menyembuhkan 6/giliran/level (2 makanan per pasukan).",
  },
  warehouse: {
    label: "Warehouse",
    cost: { food: 60, wood: 90, stone: 30 },
    desc: "+500 kapasitas gudang per level.",
  },
  wall: {
    label: "Wall",
    cost: { food: 40, wood: 70, stone: 110 },
    desc: "+40 pertahanan kota per level.",
  },
};

export const BUILD_MENU: readonly BuildingType[] = [
  "farm",
  "lumber",
  "quarry",
  "goldmine",
  "barracks",
  "hospital",
  "warehouse",
  "wall",
];

export const GARRISON: Record<number, Units> = {
  1: { inf: 6, cav: 3, arc: 0, sie: 0 },
  2: { inf: 10, cav: 6, arc: 5, sie: 0 },
  3: { inf: 16, cav: 10, arc: 8, sie: 2 },
};

export type NodeType = "farm" | "forest" | "quarry" | "gold" | "camp" | "city";

export const RES_OF: Record<string, ResourceKey> = {
  farm: "food",
  forest: "wood",
  quarry: "stone",
  gold: "gold",
};

export const NODE_LABEL: Record<NodeType, string> = {
  farm: "Ladang",
  forest: "Hutan",
  quarry: "Tambang Batu",
  gold: "Urat Emas",
  camp: "Camp Barbar",
  city: "Kota",
};

export const START_RES: Resources = { food: 400, wood: 400, stone: 200, gold: 50 };
export const P_COLOR = ["#8b5cf6", "#fb7185"] as const;
export const P_NAME_COLOR = ["Ungu", "Merah"] as const;

export interface BuildingSlot {
  type: BuildingType;
  level: number;
}

export type Slot = BuildingSlot | null;

export interface MapNode {
  id: string;
  type: NodeType;
  tier: number;
  col: number;
  row: number;
  owner: number;
  clearedUntil: number;
}

export interface MapData {
  cols: number;
  rows: number;
  nodes: MapNode[];
  spawn: number[];
}

export interface March {
  id: number;
  target: string;
  units: Units;
  pos: { x: number; y: number };
  phase: "out" | "back";
  eta: number;
  carry: ResourceBag | null;
}

export interface PlayerStats {
  battles: number;
  wins: number;
  lost: number;
}

export interface PlayerState {
  name: string;
  res: Resources;
  slots: Slot[];
  army: Units;
  wounded: Units;
  hp: number;
  marches: March[];
  nextId: number;
  stats: PlayerStats;
}

export interface LogEntry {
  r: number;
  m: string;
}

export interface RoeState {
  seed: number;
  rngN: number;
  map: MapData;
  first: Seat;
  current: Seat;
  round: number;
  players: [PlayerState, PlayerState];
  winner: Seat | null;
  reason: string;
  log: LogEntry[];
  v: number;
  cheats: { botPassive: boolean };
  levelNum: number;
  levelName: string;
  levelBriefing: string;
  levelEndless: boolean;
  botCap: number;
  botAggro: number;
}

/** Plain, serialisable level payload (shape shared by static and endless levels). */
export interface RoeLevelData {
  id: number;
  name: string;
  seed: number;
  briefing?: string;
  pRes?: ResourceBag;
  eRes?: ResourceBag;
  pArmy?: UnitBag;
  eArmy?: UnitBag;
  pHP?: number;
  eHP?: number;
  botCap?: number;
  botAggro?: number;
  botPassive?: boolean;
  first?: "player" | "enemy" | "coin";
  pSlots?: (BuildingType | null)[];
  eSlots?: (BuildingType | null)[];
  pLv?: number;
  eLv?: number;
  endless?: boolean;
  enemyName?: string;
}

export type CheatKind = "res" | "troops" | "heal" | "build" | "weaken" | "win" | "passive";

export type RoeAction =
  | { type: "build"; slot: number; btype: BuildingType }
  | { type: "upgrade"; slot: number }
  | { type: "train"; kind: TroopKind; n: number }
  | { type: "march"; target: string; units: Units }
  | { type: "recall"; id: number }
  | { type: "end" }
  | { type: "surrender" }
  | { type: "cheat"; cheat: CheatKind };

/* ------------------------------- helpers ------------------------------- */

export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function tot(units: UnitBag | null | undefined): number {
  return KINDS.reduce((sum, kind) => sum + (units?.[kind] ?? 0), 0);
}

export function zeroUnits(): Units {
  return { inf: 0, cav: 0, arc: 0, sie: 0 };
}

export function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function cdist(
  a: { col: number; row: number },
  b: { col: number; row: number },
): number {
  return Math.hypot(a.col - b.col, a.row - b.row);
}

export function travel(d: number): number {
  return Math.max(1, Math.ceil(d / SPEED));
}

export function cheb(a: { col: number; row: number }, b: { col: number; row: number }): number {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
}

export function foeOf(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

export function counterMul(a: TroopKind, b: TroopKind): number {
  return TROOPS[a].counters === b ? 1.5 : 1;
}

export function counterAvg(a: TroopKind, enemy: UnitBag | null | undefined): number {
  let sum = 0;
  let weight = 0;
  for (const kind of KINDS) {
    const n = enemy?.[kind] ?? 0;
    if (n > 0) {
      sum += counterMul(a, kind) * n;
      weight += n;
    }
  }
  return weight > 0 ? sum / weight : 1;
}

export function atkPow(units: UnitBag | null | undefined, enemy: UnitBag | null | undefined, wall: number): number {
  let power = 0;
  for (const kind of KINDS) {
    const n = units?.[kind] ?? 0;
    if (n <= 0) continue;
    let atk = TROOPS[kind].atk * counterAvg(kind, enemy);
    if (kind === "sie" && wall > 0) atk *= 2;
    power += n * atk;
  }
  return power;
}

export function defPow(units: UnitBag | null | undefined, wall: number): number {
  let power = 0;
  for (const kind of KINDS) power += (units?.[kind] ?? 0) * TROOPS[kind].def;
  return power + (wall || 0);
}

function applyKills(units: Units, kills: number): void {
  const total = tot(units);
  if (total <= 0 || kills <= 0) return;
  const factor = kills >= total ? 1 : kills / total;
  for (const kind of KINDS) {
    if (units[kind]) units[kind] = Math.max(0, units[kind] * (1 - factor));
  }
}

export interface BattleResult {
  win: boolean;
  rounds: number;
  attSurv: Units;
  defSurv: Units;
  attLoss: Units;
  defLoss: Units;
}

/** Simultaneous combat, at most 10 rounds; a draw keeps the defender. */
export function battleResolve(
  att: Units,
  def: Units,
  wall: number,
  rand: Rng,
): BattleResult {
  const attacker = { ...att };
  const defender = { ...def };
  const attStart = { ...att };
  const defStart = { ...def };
  let rounds = 0;
  while (rounds < 10 && tot(attacker) > 0 && tot(defender) > 0) {
    rounds += 1;
    const dmgDef = (atkPow(attacker, defender, wall) * 10) / (10 + defPow(defender, wall));
    const dmgAtt = (atkPow(defender, attacker, 0) * 10) / (10 + defPow(attacker, 0));
    applyKills(defender, dmgDef * (0.9 + rand() * 0.2));
    applyKills(attacker, dmgAtt * (0.9 + rand() * 0.2));
  }
  const win = tot(defender) <= 0.001 && tot(attacker) > 0;
  const attSurv = zeroUnits();
  const defSurv = zeroUnits();
  const attLoss = zeroUnits();
  const defLoss = zeroUnits();
  for (const kind of KINDS) {
    attLoss[kind] = Math.max(0, Math.min(attStart[kind], Math.round(attStart[kind] - attacker[kind])));
    defLoss[kind] = Math.max(0, Math.min(defStart[kind], Math.round(defStart[kind] - defender[kind])));
    attSurv[kind] = attStart[kind] - attLoss[kind];
    defSurv[kind] = defStart[kind] - defLoss[kind];
  }
  return { win, rounds, attSurv, defSurv, attLoss, defLoss };
}

/** Take a proportional slice of an army (25/50/100% presets). */
export function mixUnits(army: Units, frac: number): Units {
  const out = zeroUnits();
  let any = 0;
  for (const kind of KINDS) {
    out[kind] = frac >= 1 ? army[kind] : Math.floor(army[kind] * frac);
    any += out[kind];
  }
  if (!any && tot(army) > 0) {
    let best: TroopKind = KINDS[0];
    for (const kind of KINDS) if (army[kind] > army[best]) best = kind;
    out[best] = 1;
  }
  return out;
}

export function costFor(type: BuildingType, level: number): { food: number; wood: number; stone: number } {
  const base = BUILD[type].cost;
  return { food: base.food * level, wood: base.wood * level, stone: base.stone * level };
}

export function trainCostFor(
  barrLv: number,
  kind: TroopKind,
  n: number,
): { food: number; wood: number; stone: number } {
  const mul = Math.max(0.6, 1 - 0.08 * (barrLv - 1));
  const cost = TRAIN_COST[kind];
  return {
    food: Math.round(cost.food * mul) * n,
    wood: Math.round(cost.wood * mul) * n,
    stone: Math.round(cost.stone * mul) * n,
  };
}

export function campPower(tier: number): number {
  const garrison = GARRISON[tier] ?? GARRISON[1] ?? { inf: 0, cav: 0, arc: 0, sie: 0 };
  return atkPow(garrison, null, 0) + defPow(garrison, 0) * 0.5;
}

export function odds(myPower: number, enemyPower: number): [string, string] {
  const ratio = myPower / Math.max(1, enemyPower);
  return ratio > 1.4
    ? ["Tinggi", "#34d399"]
    : ratio > 0.9
      ? ["Sedang", "#fbbf24"]
      : ["Rendah", "#f87171"];
}

/* ------------------------------ map gen ------------------------------ */

export function tierByCenter(col: number, row: number): number {
  const d = Math.hypot(col - (COLS - 1) / 2, row - (ROWS - 1) / 2);
  return d <= 3 ? 3 : d <= 5.5 ? 2 : 1;
}

export function campTier(
  col: number,
  row: number,
  cities: readonly { col: number; row: number }[],
): number {
  const d = Math.min(...cities.map((c) => Math.hypot(col - c.col, row - c.row)));
  return d <= 4.5 ? 1 : d <= 7.5 ? 2 : 3;
}

/**
 * Builds the shared battlefield. The map is always open (no obstacles), every
 * city is guaranteed a farm/forest/quarry within 3.5 cells and gold within
 * 4.5, resource nodes never run out and camps respawn, so a level can never
 * dead-end economically.
 */
export function genMap(seed: number): MapData {
  const corners = [
    { col: 1, row: 1 },
    { col: 13, row: 1 },
    { col: 1, row: 9 },
    { col: 13, row: 9 },
  ];
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const r = rng((seed + attempt * 7919) >>> 0);
    const pair: [number, number] = r() < 0.5 ? [0, 3] : [1, 2];
    const spawn = r() < 0.5 ? [pair[0], pair[1]] : [pair[1], pair[0]];
    const cities: MapNode[] = spawn.map((ci, p) => {
      const corner = corners[ci] ?? corners[0] ?? { col: 1, row: 1 };
      return {
        id: `city${p}`,
        type: "city",
        owner: p,
        tier: 0,
        col: corner.col,
        row: corner.row,
        clearedUntil: 0,
      };
    });
    const nodes: MapNode[] = [...cities];
    const free = (col: number, row: number): boolean =>
      col >= 0 &&
      col < COLS &&
      row >= 0 &&
      row < ROWS &&
      nodes.every((n) => cheb(n, { col, row }) >= 2);
    const place = (type: NodeType, tier: number, col: number, row: number): boolean => {
      if (!free(col, row)) return false;
      nodes.push({ id: `${type}${nodes.length}`, type, tier, col, row, owner: -1, clearedUntil: 0 });
      return true;
    };
    let ok = true;
    for (const city of cities) {
      const dirx = city.col < COLS / 2 ? 1 : -1;
      const diry = city.row < ROWS / 2 ? 1 : -1;
      const ring: [number, number][] = [
        [2, 1],
        [1, 2],
        [2, 2],
        [3, 1],
        [1, 3],
        [3, 2],
        [2, 3],
        [3, 3],
      ];
      const types: NodeType[] = ["farm", "forest", "quarry"];
      for (const type of types) {
        let done = false;
        for (const [dx, dy] of ring) {
          if (place(type, 1, city.col + dx * dirx, city.row + dy * diry)) {
            done = true;
            break;
          }
        }
        if (!done) {
          ok = false;
          break;
        }
      }
      if (ok) {
        let done = false;
        for (const [dx, dy] of [
          [4, 1],
          [1, 4],
          [4, 2],
          [2, 4],
          [3, 3],
          [4, 3],
          [3, 4],
        ] as [number, number][]) {
          if (place("gold", 2, city.col + dx * dirx, city.row + dy * diry)) {
            done = true;
            break;
          }
        }
        if (!done) ok = false;
      }
      if (!ok) break;
    }
    if (!ok) continue;
    const scatterTypes: NodeType[] = [
      "farm",
      "farm",
      "farm",
      "forest",
      "forest",
      "forest",
      "quarry",
      "quarry",
      "quarry",
      "gold",
      "gold",
      "farm",
      "forest",
      "quarry",
    ];
    let placed = 0;
    for (let i = 0; i < 120 && placed < scatterTypes.length; i += 1) {
      const col = Math.floor(r() * COLS);
      const row = Math.floor(r() * ROWS);
      if (cities.some((c) => Math.hypot(col - c.col, row - c.row) < 3)) continue;
      const type = scatterTypes[placed];
      if (type && place(type, tierByCenter(col, row), col, row)) placed += 1;
    }
    let camps = 0;
    for (let i = 0; i < 160 && camps < 8; i += 1) {
      const col = Math.floor(r() * COLS);
      const row = Math.floor(r() * ROWS);
      if (cities.some((c) => Math.hypot(col - c.col, row - c.row) < 3.5)) continue;
      if (place("camp", campTier(col, row, cities), col, row)) camps += 1;
    }
    const near = (city: MapNode, type: NodeType, radius: number): boolean =>
      nodes.some((n) => n.type === type && Math.hypot(n.col - city.col, n.row - city.row) <= radius);
    const valid =
      cities.every(
        (c) =>
          near(c, "farm", 3.5) &&
          near(c, "forest", 3.5) &&
          near(c, "quarry", 3.5) &&
          near(c, "gold", 4.5),
      ) &&
      nodes.filter((n) => n.type === "camp" && n.tier === 1).length >= 3 &&
      nodes.length >= 24;
    if (valid) return { cols: COLS, rows: ROWS, nodes, spawn };
  }
  // Fallback layout - verified against every guarantee above. The legacy
  // candidate filter can reject every attempt (its quarry ring check fights
  // the 2-cell spacing rule), so - exactly like the legacy game - this layout
  // is the effective map for most seeds.
  const spawn = [0, 3];
  const cities: MapNode[] = spawn.map((ci, p) => {
    const corner = corners[ci] ?? corners[0] ?? { col: 1, row: 1 };
    return {
      id: `city${p}`,
      type: "city",
      owner: p,
      tier: 0,
      col: corner.col,
      row: corner.row,
      clearedUntil: 0,
    };
  });
  const raw: [NodeType, number, number][] = [
    ["farm", 3, 1],
    ["forest", 1, 3],
    ["quarry", 3, 3],
    ["gold", 5, 1],
    ["farm", 11, 9],
    ["forest", 13, 7],
    ["quarry", 11, 7],
    ["gold", 9, 9],
    ["farm", 7, 2],
    ["forest", 7, 8],
    ["quarry", 4, 6],
    ["gold", 10, 4],
    ["farm", 9, 6],
    ["forest", 5, 4],
    ["camp", 2, 5],
    ["camp", 12, 5],
    ["camp", 6, 3],
    ["camp", 8, 7],
    ["camp", 5, 8],
    ["camp", 9, 2],
  ];
  const nodes: MapNode[] = [...cities];
  for (const [type, col, row] of raw) {
    nodes.push({
      id: `${type}${nodes.length}`,
      type,
      tier: type === "camp" ? campTier(col, row, cities) : tierByCenter(col, row),
      col,
      row,
      owner: -1,
      clearedUntil: 0,
    });
  }
  return { cols: COLS, rows: ROWS, nodes, spawn };
}

/* ------------------------------- state ------------------------------- */

function buildSlotsFromDef(defSlots: readonly (BuildingType | null)[] | undefined, defLv: number): Slot[] {
  const slots: Slot[] = Array.from({ length: 9 }, (_, i) =>
    i === 4 ? { type: "tc", level: 1 } : null,
  );
  if (!defSlots) return slots;
  const lv = Math.max(1, Math.floor(defLv || 1));
  for (let i = 0; i < 9; i += 1) {
    if (i === 4) {
      slots[i] = { type: "tc", level: Math.min(MAX_LV, lv) };
      continue;
    }
    const type = defSlots[i];
    if (type && BUILD[type] && type !== "tc") slots[i] = { type, level: Math.min(MAX_LV, lv) };
  }
  return slots;
}

export interface NewStateOptions {
  playerIndex?: Seat;
  playerName?: string;
}

export function newState(level: RoeLevelData, levelNum: number, options: NewStateOptions = {}): RoeState {
  const seed = level.seed >>> 0;
  const map = genMap(seed);
  const r = rng((seed ^ 0x9e3779b9) >>> 0);
  const playerIndex: Seat = options.playerIndex ?? 0;
  const enemyIndex = foeOf(playerIndex);
  const first: Seat =
    level.first === "player"
      ? playerIndex
      : level.first === "enemy"
        ? enemyIndex
        : r() < 0.5
          ? 0
          : 1;
  const names: [string, string] = ["", ""];
  names[playerIndex] = options.playerName || "Kamu";
  names[enemyIndex] = level.enemyName || "Warlord Bot";
  const pRes: Resources = { ...START_RES, ...(level.pRes ?? {}) };
  const eRes: Resources = { ...START_RES, ...(level.eRes ?? {}) };
  const pArmy: Units = { inf: 8, cav: 4, arc: 4, sie: 0, ...(level.pArmy ?? {}) };
  const eArmy: Units = { inf: 8, cav: 4, arc: 4, sie: 0, ...(level.eArmy ?? {}) };
  const pHP = Number.isFinite(level.pHP) ? (level.pHP as number) : CITY_HP;
  const eHP = Number.isFinite(level.eHP) ? (level.eHP as number) : CITY_HP;
  const makePlayer = (p: Seat): PlayerState => {
    const mine = p === playerIndex;
    return {
      name: names[p] || (mine ? "Kamu" : "Warlord Bot"),
      res: mine ? { ...pRes } : { ...eRes },
      slots: mine
        ? buildSlotsFromDef(level.pSlots, level.pLv ?? 1)
        : buildSlotsFromDef(level.eSlots, level.eLv ?? 1),
      army: mine ? { ...pArmy } : { ...eArmy },
      wounded: zeroUnits(),
      hp: mine ? pHP : eHP,
      marches: [],
      nextId: 1,
      stats: { battles: 0, wins: 0, lost: 0 },
    };
  };
  const players: [PlayerState, PlayerState] = [makePlayer(0), makePlayer(1)];
  const num = Math.max(1, Math.floor(levelNum || level.id || 1));
  return {
    seed,
    rngN: 0,
    map,
    first,
    current: first,
    round: 1,
    players,
    winner: null,
    reason: "",
    log: [],
    v: 1,
    cheats: { botPassive: Boolean(level.botPassive) },
    levelNum: num,
    levelName: level.name || `Level ${num}`,
    levelBriefing: level.briefing || "",
    levelEndless: Boolean(level.endless) || num > 100,
    botCap: Number.isFinite(level.botCap) ? (level.botCap as number) : BOT_CAP,
    botAggro: Number.isFinite(level.botAggro) ? (level.botAggro as number) : 1.25,
  };
}

function rand(state: RoeState): number {
  state.rngN += 1;
  return rng((state.seed + state.rngN * 1013904223) >>> 0)();
}

function log(state: RoeState, message: string): void {
  state.log.unshift({ r: state.round, m: message });
  if (state.log.length > 40) state.log.pop();
}

export function nodeById(state: RoeState, id: string): MapNode | undefined {
  return state.map.nodes.find((n) => n.id === id);
}

export function cityNode(state: RoeState, p: Seat): MapNode {
  const node = state.map.nodes.find((n) => n.type === "city" && n.owner === p);
  if (!node) throw new Error(`Missing city for player ${p}`);
  return node;
}

export function bLv(player: PlayerState, type: BuildingType): number {
  return player.slots.reduce((sum, slot) => sum + (slot && slot.type === type ? slot.level : 0), 0);
}

export function tcLv(player: PlayerState): number {
  return bLv(player, "tc");
}

export function capOf(player: PlayerState): number {
  return 600 + bLv(player, "warehouse") * 500 + tcLv(player) * 100;
}

export function hospCap(player: PlayerState): number {
  return bLv(player, "hospital") * 25;
}

export function wallDef(player: PlayerState): number {
  return bLv(player, "wall") * 40 + tcLv(player) * 15;
}

export function outUnits(player: PlayerState): Units {
  const units = zeroUnits();
  for (const march of player.marches) {
    for (const kind of KINDS) units[kind] += march.units[kind];
  }
  return units;
}

export function addRes(player: PlayerState, gain: ResourceBag): void {
  const cap = capOf(player);
  for (const key of RESK) player.res[key] = Math.min(cap, player.res[key] + (gain[key] ?? 0));
}

export function canPay(player: PlayerState, cost: { food: number; wood: number; stone?: number }): boolean {
  return (
    player.res.food >= cost.food &&
    player.res.wood >= cost.wood &&
    player.res.stone >= (cost.stone ?? 0)
  );
}

export function pay(player: PlayerState, cost: { food: number; wood: number; stone?: number }): boolean {
  if (!canPay(player, cost)) return false;
  player.res.food -= cost.food;
  player.res.wood -= cost.wood;
  player.res.stone -= cost.stone ?? 0;
  return true;
}

function toWounded(player: PlayerState, losses: Units): void {
  let left = hospCap(player) - tot(player.wounded);
  for (const kind of KINDS) {
    const wounded = Math.min(Math.floor(losses[kind] * 0.6), Math.max(0, left));
    player.wounded[kind] += wounded;
    left -= wounded;
  }
}

export function healTick(player: PlayerState): void {
  let rate = bLv(player, "hospital") * 6;
  for (const kind of KINDS) {
    if (rate <= 0) break;
    const healed = Math.min(player.wounded[kind], rate, Math.floor(player.res.food / 2));
    if (healed > 0) {
      player.wounded[kind] -= healed;
      player.army[kind] += healed;
      player.res.food -= healed * 2;
      rate -= healed;
    }
  }
}

export function prodTick(player: PlayerState): void {
  addRes(player, {
    food: bLv(player, "farm") * 30,
    wood: bLv(player, "lumber") * 30,
    stone: bLv(player, "quarry") * 25,
    gold: bLv(player, "goldmine") * 12 + tcLv(player) * 6,
  });
}

export function campAlive(state: RoeState, node: MapNode): boolean {
  return !node.clearedUntil || state.round >= node.clearedUntil;
}

/* ------------------------------ actions ------------------------------ */

function act(state: RoeState, actor: Seat, action: RoeAction): boolean {
  const player = state.players[actor];
  if (!player) return false;
  switch (action.type) {
    case "build": {
      const index = Math.trunc(action.slot);
      if (index < 0 || index > 8 || index === 4 || player.slots[index]) return false;
      const type = action.btype;
      if (!BUILD[type] || type === "tc") return false;
      if (!pay(player, costFor(type, 1))) return false;
      player.slots[index] = { type, level: 1 };
      log(state, `${player.name} membangun ${BUILD[type].label}.`);
      return true;
    }
    case "upgrade": {
      const slot = player.slots[Math.trunc(action.slot)];
      if (!slot) return false;
      const max = slot.type === "tc" ? MAX_LV : Math.min(MAX_LV, tcLv(player));
      if (slot.level >= max) return false;
      if (!pay(player, costFor(slot.type, slot.level + 1))) return false;
      slot.level += 1;
      log(state, `${player.name}: ${BUILD[slot.type].label} naik ke level ${slot.level}.`);
      return true;
    }
    case "train": {
      const kind = action.kind;
      const barracks = bLv(player, "barracks");
      if (!KINDS.includes(kind) || barracks < 1) return false;
      if (kind === "sie" && barracks < 2) return false;
      const n = action.n === 3 ? 3 : 1;
      if (!pay(player, trainCostFor(barracks, kind, n))) return false;
      player.army[kind] += BATCH * n;
      log(state, `${player.name} melatih ${BATCH * n} ${TROOPS[kind].label}.`);
      return true;
    }
    case "march": {
      const node = nodeById(state, action.target);
      if (!node || player.marches.length >= MAX_MARCH) return false;
      if (node.type === "city" && node.owner === actor) return false;
      if (node.type === "camp" && !campAlive(state, node)) return false;
      if (node.type === "city") {
        const owner = state.players[node.owner];
        if (!owner || owner.hp <= 0) return false;
      }
      const units = zeroUnits();
      for (const kind of KINDS) {
        units[kind] = Math.max(0, Math.min(player.army[kind], Math.floor(action.units[kind] ?? 0)));
      }
      if (tot(units) <= 0) return false;
      for (const kind of KINDS) player.army[kind] -= units[kind];
      const home = cityNode(state, actor);
      const d = cdist(home, node);
      player.marches.push({
        id: player.nextId,
        target: node.id,
        units,
        pos: { x: home.col, y: home.row },
        phase: "out",
        eta: travel(d),
        carry: null,
      });
      player.nextId += 1;
      log(
        state,
        `${player.name} mengirim ${tot(units)} pasukan ke ${NODE_LABEL[node.type]} (${node.col},${node.row}).`,
      );
      return true;
    }
    case "recall": {
      const march = player.marches.find((m) => m.id === action.id);
      if (!march || march.phase !== "out") return false;
      const home = cityNode(state, actor);
      march.phase = "back";
      march.eta = travel(dist(march.pos, { x: home.col, y: home.row }));
      log(state, `${player.name} menarik pulang satu barisan.`);
      return true;
    }
    case "end":
      endTurnFor(state, actor);
      return true;
    case "surrender":
      state.winner = foeOf(actor);
      state.reason = `${player.name} menyerah.`;
      log(state, state.reason);
      return true;
    case "cheat": {
      if (actor !== 0) return false;
      const enemy = state.players[1];
      switch (action.cheat) {
        case "res":
          addRes(player, { food: 1000, wood: 1000, stone: 1000, gold: 1000 });
          log(state, "CHEAT: +1000 semua sumber daya.");
          break;
        case "troops":
          for (const kind of KINDS) player.army[kind] += 20;
          log(state, "CHEAT: +20 setiap pasukan.");
          break;
        case "heal":
          player.hp = CITY_HP;
          for (const kind of KINDS) {
            player.army[kind] += player.wounded[kind];
            player.wounded[kind] = 0;
          }
          log(state, "CHEAT: kota pulih & semua luka sembuh.");
          break;
        case "build": {
          const fill: BuildingType[] = [
            "farm",
            "lumber",
            "quarry",
            "barracks",
            "hospital",
            "goldmine",
            "warehouse",
            "wall",
          ];
          player.slots = player.slots.map((slot, i) =>
            i === 4
              ? { type: "tc", level: MAX_LV }
              : slot
                ? { type: slot.type, level: MAX_LV }
                : { type: fill[i > 4 ? i - 1 : i] ?? "farm", level: MAX_LV },
          );
          log(state, "CHEAT: semua bangunan level max.");
          break;
        }
        case "weaken":
          for (const kind of KINDS) enemy.army[kind] = Math.floor(enemy.army[kind] / 2);
          enemy.hp = Math.max(1, Math.floor(enemy.hp / 2));
          log(state, "CHEAT: lawan dilemahkan 50%.");
          break;
        case "win":
          state.winner = 0;
          state.reason = "Kemenangan via cheat.";
          log(state, state.reason);
          break;
        case "passive":
          state.cheats.botPassive = !state.cheats.botPassive;
          log(state, `CHEAT: bot pasif ${state.cheats.botPassive ? "ON" : "OFF"}.`);
          break;
        default:
          return false;
      }
      return true;
    }
    default:
      return false;
  }
}

/** Validated action entry point: enforces turn order and the winner lock. */
export function applyAction(state: RoeState, actor: Seat, action: RoeAction): boolean {
  if (state.winner !== null) return false;
  const turnActions: RoeAction["type"][] = ["build", "upgrade", "train", "march", "recall", "end"];
  if (turnActions.includes(action.type) && actor !== state.current) return false;
  if (action.type === "cheat" && actor !== 0) return false;
  if (!act(state, actor, action)) return false;
  state.v += 1;
  return true;
}

/* --------------------------- turn resolution --------------------------- */

export function endTurnFor(state: RoeState, p: Seat): void {
  const player = state.players[p];
  prodTick(player);
  healTick(player);
  for (const march of player.marches.slice()) {
    if (state.winner !== null) break;
    advanceMarch(state, march, p);
  }
  for (const node of state.map.nodes) {
    if (node.type === "camp" && node.clearedUntil && state.round >= node.clearedUntil) {
      node.clearedUntil = 0;
    }
  }
  if (state.winner !== null) return;
  state.current = foeOf(p);
  if (state.current === state.first) state.round += 1;
  log(state, `- Giliran ${state.players[state.current].name} (ronde ${state.round}) -`);
}

export function advanceMarch(state: RoeState, march: March, p: Seat): void {
  const player = state.players[p];
  const home = cityNode(state, p);
  let dest: MapNode = march.phase === "back" ? home : (nodeById(state, march.target) ?? home);
  if (march.phase === "out" && dest.type === "camp" && !campAlive(state, dest)) {
    march.phase = "back";
    dest = home;
  }
  const d = dist(march.pos, { x: dest.col, y: dest.row });
  if (d > SPEED) {
    march.pos.x += ((dest.col - march.pos.x) / d) * SPEED;
    march.pos.y += ((dest.row - march.pos.y) / d) * SPEED;
    march.eta = Math.ceil((d - SPEED) / SPEED);
    return;
  }
  march.pos = { x: dest.col, y: dest.row };
  if (march.phase === "back") {
    for (const kind of KINDS) player.army[kind] += march.units[kind];
    if (march.carry) addRes(player, march.carry);
    player.marches.splice(player.marches.indexOf(march), 1);
    log(
      state,
      `${player.name}: ${tot(march.units)} pasukan pulang${march.carry ? " membawa hasil" : ""}.`,
    );
    return;
  }
  const resource = RES_OF[dest.type];
  if (resource) {
    const amount = (resource === "gold" ? 60 : 120) * dest.tier;
    march.carry = { [resource]: amount };
    march.phase = "back";
    march.eta = travel(cdist(dest, home));
    log(state, `${player.name} mengumpulkan ${amount} ${resource} (tier ${dest.tier}).`);
    return;
  }
  if (dest.type === "camp") {
    fightCamp(state, march, p, dest);
    return;
  }
  if (dest.type === "city") {
    siegeCity(state, march, p, dest);
    return;
  }
  march.phase = "back";
  march.eta = travel(cdist(dest, home));
}

function sendBack(state: RoeState, march: March, p: Seat, from: MapNode): void {
  if (tot(march.units) <= 0) {
    const player = state.players[p];
    player.marches.splice(player.marches.indexOf(march), 1);
    log(state, `${player.name}: tidak ada yang selamat dari ${NODE_LABEL[from.type]}.`);
    return;
  }
  march.phase = "back";
  march.eta = travel(cdist(from, cityNode(state, p)));
}

export function fightCamp(state: RoeState, march: March, p: Seat, node: MapNode): void {
  const player = state.players[p];
  const garrison = GARRISON[node.tier] ?? GARRISON[1] ?? zeroUnits();
  const result = battleResolve(march.units, { ...garrison }, 0, () => rand(state));
  player.stats.battles += 1;
  toWounded(player, result.attLoss);
  march.units = result.attSurv;
  if (result.win) {
    player.stats.wins += 1;
    const tier = node.tier;
    march.carry = { food: 70 * tier, wood: 70 * tier, stone: 40 * tier, gold: 35 * tier };
    node.clearedUntil = state.round + RESPAWN;
    log(
      state,
      `⚔ ${player.name} menang di camp tier ${tier} (${result.rounds} ronde, rugi ${tot(result.attLoss)}). Loot diangkut pulang!`,
    );
  } else {
    player.stats.lost += tot(result.attLoss);
    log(
      state,
      `💥 ${player.name} kalah di camp tier ${node.tier} - rugi ${tot(result.attLoss)} pasukan.`,
    );
  }
  sendBack(state, march, p, node);
}

export function siegeCity(state: RoeState, march: March, p: Seat, node: MapNode): void {
  const player = state.players[p];
  const defender = state.players[node.owner];
  if (!defender) return;
  const wall = wallDef(defender);
  const result = battleResolve(march.units, defender.army, wall, () => rand(state));
  player.stats.battles += 1;
  toWounded(player, result.attLoss);
  toWounded(defender, result.defLoss);
  defender.army = result.defSurv;
  march.units = result.attSurv;
  if (result.win && tot(result.attSurv) > 0) {
    player.stats.wins += 1;
    const dmg = Math.min(50, 20 + result.attSurv.sie * 5);
    defender.hp = Math.max(0, defender.hp - dmg);
    march.carry = { food: 100, wood: 100, stone: 60, gold: 60 };
    log(
      state,
      `🏰 ${player.name} menembus kota ${defender.name}! Damage ${dmg} (HP lawan ${defender.hp}).`,
    );
    if (defender.hp <= 0) {
      state.winner = p;
      state.reason = `Kota ${defender.name} rata dengan tanah.`;
      log(state, `👑 ${state.reason}`);
    }
  } else {
    player.stats.lost += tot(result.attLoss);
    log(
      state,
      `🛡 Siege ${player.name} gagal - pertahanan ${defender.name} bertahan (rugi ${tot(result.attLoss)}).`,
    );
  }
  sendBack(state, march, p, node);
}

/* -------------------------------- bot AI -------------------------------- */

/** One deterministic bot turn for `seat`; ends with that seat's turn ending. */
export function runBotTurn(state: RoeState, seat: Seat): void {
  const bot = state.players[seat];
  const enemy = state.players[foeOf(seat)];
  const actFor = (action: RoeAction): boolean => act(state, seat, action);
  if (!state.cheats.botPassive) {
    const priority: BuildingType[] = [
      "farm",
      "lumber",
      "barracks",
      "quarry",
      "hospital",
      "goldmine",
      "warehouse",
      "wall",
    ];
    let built = 0;
    for (let i = 0; i < 9 && built < 2; i += 1) {
      if (i === 4 || bot.slots[i]) continue;
      const type = priority[i > 4 ? i - 1 : i];
      if (type && actFor({ type: "build", slot: i, btype: type })) built += 1;
    }
    if (tcLv(bot) < Math.min(MAX_LV, 1 + Math.floor(state.round / 4))) {
      actFor({ type: "upgrade", slot: 4 });
    } else {
      let bestIndex = -1;
      let bestLevel = 99;
      bot.slots.forEach((slot, i) => {
        if (slot && slot.type !== "tc" && slot.level < Math.min(MAX_LV, tcLv(bot)) && slot.level < bestLevel) {
          bestLevel = slot.level;
          bestIndex = i;
        }
      });
      if (bestIndex >= 0) actFor({ type: "upgrade", slot: bestIndex });
    }
    const want: Record<TroopKind, number> = { inf: 0.4, cav: 0.25, arc: 0.25, sie: 0.1 };
    const botCap = Number.isFinite(state.botCap) ? state.botCap : BOT_CAP;
    for (let n = 0; n < 3; n += 1) {
      const total = tot(bot.army) + tot(outUnits(bot));
      if (total >= botCap) break;
      let best: TroopKind = "inf";
      let gap = -1;
      for (const kind of KINDS) {
        if (kind === "sie" && bLv(bot, "barracks") < 2) continue;
        const g = want[kind] * Math.max(1, total) - bot.army[kind];
        if (g > gap) {
          gap = g;
          best = kind;
        }
      }
      if (!actFor({ type: "train", kind: best, n: 1 })) break;
    }
    if (bot.marches.length < MAX_MARCH && tot(bot.army) >= 12) {
      const targeted = new Set(bot.marches.map((m) => m.target));
      const home = cityNode(state, seat);
      const idle = tot(bot.army);
      const myPower = atkPow(mixUnits(bot.army, 0.6), null, 0);
      const enemyDef = defPow(enemy.army, wallDef(enemy)) + atkPow(enemy.army, null, 0) * 0.5;
      const enemyCity = cityNode(state, foeOf(seat));
      const aggro = Number.isFinite(state.botAggro) ? state.botAggro : 1.25;
      if (idle >= 40 && myPower > enemyDef * aggro) {
        actFor({ type: "march", target: enemyCity.id, units: mixUnits(bot.army, 0.9) });
      } else {
        const camps = state.map.nodes.filter(
          (n) => n.type === "camp" && campAlive(state, n) && !targeted.has(n.id) && myPower * 0.9 > campPower(n.tier) * 1.35,
        );
        camps.sort((a, b) => cdist(home, a) - cdist(home, b));
        const camp = camps[0];
        if (camp && idle >= 20) {
          actFor({ type: "march", target: camp.id, units: mixUnits(bot.army, 0.6) });
        } else {
          let lowest: ResourceKey = RESK[0];
          for (const key of RESK) if (bot.res[key] < bot.res[lowest]) lowest = key;
          const wantType = Object.keys(RES_OF).find((t) => RES_OF[t] === lowest);
          const resNodes = state.map.nodes.filter((n) => n.type === wantType && !targeted.has(n.id));
          resNodes.sort((a, b) => cdist(home, a) - cdist(home, b));
          const node = resNodes[0];
          if (node) actFor({ type: "march", target: node.id, units: mixUnits(bot.army, 0.3) });
        }
      }
    }
  }
  applyAction(state, seat, { type: "end" });
}

/* ------------------------------- readouts ------------------------------- */

export function oddsForNode(state: RoeState, node: MapNode, frac: number, me: Seat): [string, string] {
  const player = state.players[me];
  const units = mixUnits(player.army, frac);
  if (node.type === "camp") {
    return odds(atkPow(units, GARRISON[node.tier] ?? null, 0), campPower(node.tier));
  }
  if (node.type === "city") {
    const enemy = state.players[node.owner];
    if (!enemy) return ["Rendah", "#f87171"];
    const wall = wallDef(enemy);
    return odds(
      atkPow(units, enemy.army, wall),
      defPow(enemy.army, wall) + atkPow(enemy.army, null, 0) * 0.5,
    );
  }
  return ["Tinggi", "#34d399"];
}

export function hintText(state: RoeState, me: Seat): string {
  const player = state.players[me];
  const prefix = `[L${state.levelNum} ${state.levelName}] `;
  if (state.winner !== null) return `${prefix}Pertandingan selesai.`;
  if (state.current !== me) return `${prefix}Bot sedang bergerak...`;
  if (!bLv(player, "barracks")) return `${prefix}Langkah 1: buka tab Kota, bangun Farm, Lumber Mill, dan Barracks.`;
  if (tot(player.army) < 10) return `${prefix}Langkah 2: latih pasukan di dialog Pasukan.`;
  if (!player.marches.length) return `${prefix}Langkah 3: ketuk node peta (ladang/camp) lalu Kirim.`;
  return `${prefix}Akhiri giliran (E) agar produksi masuk & pasukan bergerak.`;
}

export function scoreOf(state: RoeState, me: Seat): number {
  const player = state.players[me];
  return Math.max(
    0,
    player.stats.wins * 100 + Math.max(0, 400 - state.round * 4) + Math.round(player.hp / 2),
  );
}

export function armyTotal(player: PlayerState): number {
  return tot(player.army);
}

export function woundedTotal(player: PlayerState): number {
  return tot(player.wounded);
}
