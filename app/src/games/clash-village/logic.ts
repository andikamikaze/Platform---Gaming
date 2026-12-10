/*
 * Clash Village rules - headless port of Gaming/clash-village-gbis.js and the
 * battle/build simulation from Gaming/clash-village.js.
 *
 * Everything here is pure data and functions: no Phaser, no DOM, no storage.
 * The 100 campaign missions live in levels.ts; campaign state in session.ts.
 */

/* ------------------------------- helpers -------------------------------- */

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export function hashStr(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const seeded = (seed: string | number): (() => number) => mulberry32(hashStr(String(seed)));

/* ------------------------------- catalog -------------------------------- */

export type VillageMode = "hv" | "bb" | "cc";
export type BuildingCat = "def" | "res" | "army" | "trap" | "wall" | "spec";
export type Hits = "g" | "a" | "b" | "A";

export interface BuildingDef {
  id: string;
  name: string;
  cat: BuildingCat;
  /** Minimum hall level that unlocks it. */
  th: number;
  w: number;
  h: number;
  icon: string;
  /** Maximum allowed count at a hall level (and capital district). */
  max: (level: number, district: string) => number;
  range?: number;
  hits?: Hits;
  dps?: number;
  res?: number;
  core?: number;
  flag?: number;
  stage2?: number;
  mode: VillageMode;
}

type RawDef = Omit<BuildingDef, "mode">;

export const CATS: Record<BuildingCat, { label: string; color: string }> = {
  def: { label: "Defense", color: "#ff6b4a" },
  res: { label: "Resource", color: "#ffc93c" },
  army: { label: "Army", color: "#4aa3ff" },
  trap: { label: "Trap", color: "#e05ce0" },
  wall: { label: "Wall", color: "#9aa3b2" },
  spec: { label: "Special", color: "#3ed6b5" },
};

const u =
  (from: number, per: number, max: number) =>
  (level: number): number =>
    level < from ? 0 : Math.min(max, Math.floor((level - from) / per) + 1);

function D(
  id: string,
  name: string,
  cat: BuildingCat,
  th: number,
  w: number,
  h: number,
  icon: string,
  max: (level: number, district: string) => number,
  extra: Omit<Partial<BuildingDef>, "mode"> = {},
): RawDef {
  return { id, name, cat, th, w, h, icon, max, ...extra };
}

/* Ported verbatim from Gaming/clash-village-gbis.js (HV catalog). */
const HV: RawDef[] = [
  D("townhall", "Town Hall", "spec", 1, 4, 4, "hall", () => 1, { core: 1 }),
  D("clan_castle", "Clan Castle", "spec", 3, 3, 3, "flag", (l) => (l >= 3 ? 1 : 0), { core: 1 }),
  D("bob_hut", "B.O.B's Hut", "spec", 9, 2, 2, "gear", (l) => (l >= 9 ? 1 : 0)),
  D("herohall", "Hero Hall", "spec", 17, 3, 3, "hall", (l) => (l >= 17 ? 1 : 0), { flag: 1 }),
  D("cannon", "Cannon", "def", 1, 3, 3, "turret", u(1, 2, 7), { range: 5.5, hits: "g", dps: 2 }),
  D("archer", "Archer Tower", "def", 2, 3, 3, "tower", u(2, 2, 8), { range: 6.5, hits: "a", dps: 2 }),
  D("mortar", "Mortar", "def", 3, 3, 3, "mortar", u(3, 3, 5), { range: 7, hits: "g", dps: 2.4 }),
  D("airdef", "Air Defense", "def", 4, 3, 3, "rocket", u(4, 2, 6), { range: 8, hits: "A", dps: 3 }),
  D("wizard", "Wizard Tower", "def", 5, 3, 3, "flame", u(5, 2, 6), { range: 5.5, hits: "b", dps: 2.6 }),
  D("sweeper", "Air Sweeper", "def", 6, 2, 2, "wind", u(6, 4, 2), { range: 7, hits: "A", dps: 1 }),
  D("tesla", "Hidden Tesla", "def", 7, 2, 2, "bolt", u(7, 2, 5), { range: 5, hits: "b", dps: 2.4 }),
  D("bombtower", "Bomb Tower", "def", 8, 3, 3, "bomb", u(8, 3, 3), { range: 5, hits: "g", dps: 2.6 }),
  D("xbow", "X-Bow", "def", 9, 3, 3, "cross", (l) => (l >= 9 ? Math.min(5, l - 7) : 0), { range: 9, hits: "b", dps: 3.4 }),
  D("inferno", "Inferno Tower", "def", 10, 2, 2, "flame", (l) => (l >= 10 ? Math.min(4, l - 8) : 0), { range: 7, hits: "b", dps: 3.6 }),
  D("eagle", "Eagle Artillery", "def", 11, 4, 4, "wings", (l) => (l >= 11 ? 1 : 0), { range: 12, hits: "b", dps: 4.5 }),
  D("scatter", "Scattershot", "def", 13, 3, 3, "dots", (l) => (l >= 13 ? Math.min(3, l - 11) : 0), { range: 8, hits: "b", dps: 4 }),
  D("buildhut", "Builder's Hut", "def", 14, 2, 2, "hammer", u(14, 1, 5), { range: 5, hits: "b", dps: 1.6 }),
  D("spelltower", "Spell Tower", "def", 15, 2, 2, "flask", (l) => (l >= 15 ? Math.min(3, l - 13) : 0), { range: 6, hits: "b", dps: 2.8 }),
  D("monolith", "Monolith", "def", 15, 3, 3, "mono", (l) => (l >= 15 ? 1 : 0), { range: 8, hits: "b", dps: 4.6 }),
  D("multiarcher", "Multi-Archer Tower", "def", 16, 3, 3, "tower", (l) => (l >= 16 ? Math.min(3, l - 14) : 0), { range: 7, hits: "b", dps: 3.4, flag: 1 }),
  D("ricochet", "Ricochet Cannon", "def", 16, 3, 3, "turret", (l) => (l >= 16 ? Math.min(3, l - 14) : 0), { range: 6, hits: "g", dps: 3.4, flag: 1 }),
  D("multigear", "Multi-Gear Tower", "def", 17, 3, 3, "gear", (l) => (l >= 17 ? 1 : 0), { range: 7, hits: "b", dps: 4, flag: 1 }),
  D("goldmine", "Gold Mine", "res", 1, 3, 3, "pick", u(1, 2, 7), { res: 1 }),
  D("collector", "Elixir Collector", "res", 1, 3, 3, "flask", u(1, 2, 7), { res: 1 }),
  D("drill", "Dark Elixir Drill", "res", 7, 3, 3, "drop", u(7, 2, 3), { res: 1 }),
  D("goldstorage", "Gold Storage", "res", 1, 3, 3, "coin", (l) => Math.min(4, 1 + Math.floor((l - 1) / 3)), { res: 2, core: 1 }),
  D("elixirstorage", "Elixir Storage", "res", 1, 3, 3, "flask", (l) => Math.min(4, 1 + Math.floor((l - 1) / 3)), { res: 2, core: 1 }),
  D("darkstorage", "Dark Elixir Storage", "res", 7, 2, 2, "drop", (l) => (l >= 7 ? 1 : 0), { res: 2, core: 1 }),
  D("camp", "Army Camp", "army", 1, 4, 4, "tent", (l) => Math.min(4, 1 + Math.floor(l / 3))),
  D("barracks", "Barracks", "army", 1, 3, 3, "sword", u(1, 4, 4)),
  D("lab", "Laboratory", "army", 3, 3, 3, "flask", (l) => (l >= 3 ? 1 : 0)),
  D("spellfactory", "Spell Factory", "army", 5, 3, 3, "flask", (l) => (l >= 5 ? 1 : 0)),
  D("darkbarracks", "Dark Barracks", "army", 7, 3, 3, "sword", u(7, 3, 2)),
  D("darkspell", "Dark Spell Factory", "army", 8, 3, 3, "flask", (l) => (l >= 8 ? 1 : 0)),
  D("workshop", "Workshop", "army", 12, 4, 4, "gear", (l) => (l >= 12 ? 1 : 0)),
  D("pethouse", "Pet House", "army", 14, 3, 3, "star", (l) => (l >= 14 ? 1 : 0)),
  D("blacksmith", "Blacksmith", "army", 16, 3, 3, "hammer", (l) => (l >= 16 ? 1 : 0), { flag: 1 }),
  D("king", "Barbarian King Altar", "army", 7, 3, 3, "star", (l) => (l >= 7 ? 1 : 0), { core: 1 }),
  D("queen", "Archer Queen Altar", "army", 9, 3, 3, "star", (l) => (l >= 9 ? 1 : 0), { core: 1 }),
  D("warden", "Grand Warden Altar", "army", 11, 3, 3, "star", (l) => (l >= 11 ? 1 : 0), { core: 1 }),
  D("champion", "Royal Champion Altar", "army", 13, 3, 3, "star", (l) => (l >= 13 ? 1 : 0), { core: 1 }),
  D("bomb", "Bomb", "trap", 3, 1, 1, "bomb", u(3, 1, 8), { hits: "g" }),
  D("spring", "Spring Trap", "trap", 4, 1, 1, "spring", u(4, 1, 8), { hits: "g" }),
  D("airbomb", "Air Bomb", "trap", 5, 1, 1, "bomb", u(5, 1, 6), { hits: "A" }),
  D("giantbomb", "Giant Bomb", "trap", 6, 1, 1, "bomb", u(6, 2, 6), { hits: "g" }),
  D("airmine", "Seeking Air Mine", "trap", 7, 1, 1, "rocket", u(7, 1, 6), { hits: "A" }),
  D("skeltrap", "Skeleton Trap", "trap", 8, 1, 1, "skull", u(8, 2, 4), { hits: "g" }),
  D("tornado", "Tornado Trap", "trap", 11, 1, 1, "wind", (l) => (l >= 11 ? 1 : 0), { hits: "b" }),
  D("wall", "Wall", "wall", 2, 1, 1, "wall", (l) => (l >= 2 ? Math.min(325, 25 * l) : 0)),
];

/* Ported verbatim from Gaming/clash-village-gbis.js (BB catalog). */
const BB: RawDef[] = [
  D("builderhall", "Builder Hall", "spec", 1, 4, 4, "hall", () => 1, { core: 1 }),
  D("otto", "O.T.T.O's Outpost", "spec", 6, 3, 3, "gear", (l) => (l >= 6 ? 1 : 0), { core: 1, stage2: 1 }),
  D("clocktower", "Clock Tower", "spec", 4, 3, 3, "clock", (l) => (l >= 4 ? 1 : 0)),
  D("cannon", "Cannon", "def", 1, 3, 3, "turret", u(1, 2, 4), { range: 5, hits: "g", dps: 2 }),
  D("doublecannon", "Double Cannon", "def", 2, 3, 2, "turret", u(2, 2, 4), { range: 4.5, hits: "g", dps: 3 }),
  D("archer", "Archer Tower", "def", 2, 3, 3, "tower", u(2, 2, 4), { range: 6, hits: "a", dps: 2 }),
  D("firecrackers", "Firecrackers", "def", 3, 2, 2, "rocket", u(3, 2, 4), { range: 7, hits: "A", dps: 2.6 }),
  D("crusher", "Crusher", "def", 3, 3, 3, "gear", u(3, 2, 3), { range: 3, hits: "g", dps: 3.4 }),
  D("guardpost", "Guard Post", "def", 4, 2, 2, "flag", u(4, 3, 2), { range: 5, hits: "b", dps: 1.8 }),
  D("airbombs", "Air Bombs", "def", 4, 2, 2, "bomb", u(4, 2, 3), { range: 6, hits: "A", dps: 2.6 }),
  D("multimortar", "Multi Mortar", "def", 5, 3, 3, "mortar", u(5, 2, 2), { range: 8, hits: "g", dps: 3.2 }),
  D("roaster", "Roaster", "def", 6, 3, 3, "flame", u(6, 2, 2), { range: 6, hits: "b", dps: 3.2 }),
  D("giantcannon", "Giant Cannon", "def", 7, 3, 3, "turret", u(7, 2, 2), { range: 7, hits: "g", dps: 3.6 }),
  D("megatelsa", "Mega Tesla", "def", 8, 3, 3, "bolt", u(8, 2, 2), { range: 7, hits: "b", dps: 3.8 }),
  D("lavalauncher", "Lava Launcher", "def", 9, 3, 3, "mortar", u(9, 2, 2), { range: 9, hits: "g", dps: 4 }),
  D("reinforcement", "Reinforcement Camp", "army", 4, 3, 3, "tent", u(4, 3, 2)),
  D("camp", "Army Camp", "army", 1, 4, 4, "tent", u(1, 2, 4)),
  D("barracks", "Builder Barracks", "army", 1, 3, 3, "sword", u(1, 3, 2)),
  D("battlemachine", "Battle Machine", "army", 5, 3, 3, "gear", (l) => (l >= 5 ? 1 : 0), { core: 1 }),
  D("battlecopter", "Battle Copter", "army", 8, 3, 3, "wind", (l) => (l >= 8 ? 1 : 0), { core: 1 }),
  D("gemmine", "Gem Mine", "res", 3, 3, 3, "gem", (l) => (l >= 3 ? 1 : 0), { res: 1 }),
  D("goldmine", "Gold Mine", "res", 1, 3, 3, "pick", u(1, 3, 3), { res: 1 }),
  D("collector", "Elixir Collector", "res", 1, 3, 3, "flask", u(1, 3, 3), { res: 1 }),
  D("goldstorage", "Gold Storage", "res", 2, 3, 3, "coin", (l) => (l >= 2 ? 1 : 0), { res: 2, core: 1 }),
  D("elixirstorage", "Elixir Storage", "res", 2, 3, 3, "flask", (l) => (l >= 2 ? 1 : 0), { res: 2, core: 1 }),
  D("pushtrap", "Push Trap", "trap", 3, 1, 1, "spring", u(3, 1, 6), { hits: "g" }),
  D("spring", "Spring Trap", "trap", 4, 1, 1, "spring", u(4, 1, 6), { hits: "g" }),
  D("mine", "Mine", "trap", 3, 1, 1, "bomb", u(3, 1, 6), { hits: "g" }),
  D("megamine", "Mega Mine", "trap", 5, 1, 1, "bomb", u(5, 2, 4), { hits: "g" }),
  D("wall", "Wall", "wall", 2, 1, 1, "wall", (l) => (l >= 2 ? Math.min(200, 20 * l) : 0)),
];

/* Ported verbatim from Gaming/clash-village-gbis.js (CC catalog). */
const CC: RawDef[] = [
  D("capitalhall", "Capital Hall", "spec", 1, 4, 4, "hall", (_l, d) => (d === "peak" ? 1 : 0), { core: 1 }),
  D("districthall", "District Hall", "spec", 1, 3, 3, "hall", (_l, d) => (d !== "peak" ? 1 : 0), { core: 1 }),
  D("forge", "Forge", "spec", 2, 2, 2, "hammer", (_l, d) => (d === "peak" && _l >= 2 ? 1 : 0)),
  D("cannon", "Cannon", "def", 1, 3, 3, "turret", u(1, 1, 4), { range: 5, hits: "g", dps: 2 }),
  D("spearhut", "Spear Goblin Hut", "def", 2, 3, 3, "tent", u(2, 2, 3), { range: 5, hits: "b", dps: 2 }),
  D("airdef", "Air Defense", "def", 3, 3, 3, "rocket", u(3, 2, 3), { range: 8, hits: "A", dps: 3 }),
  D("superwizard", "Super Wizard Tower", "def", 4, 3, 3, "flame", u(4, 2, 3), { range: 6, hits: "b", dps: 3 }),
  D("blastbow", "Blast Bow", "def", 5, 3, 3, "cross", u(5, 2, 2), { range: 7, hits: "b", dps: 3.6 }),
  D("rocketartillery", "Rocket Artillery", "def", 6, 3, 3, "rocket", u(6, 3, 2), { range: 9, hits: "g", dps: 3.8 }),
  D("cgoldstorage", "Capital Gold Storage", "res", 2, 3, 3, "coin", u(2, 2, 2), { res: 2, core: 1 }),
  D("sneakyarcher", "Sneaky Archer Barracks", "army", 2, 3, 3, "sword", (_l, d) => (d === "barb" ? 1 : 0)),
  D("supergiant", "Super Giant Barracks", "army", 5, 3, 3, "sword", (_l, d) => (d === "builder" ? 1 : 0)),
  D("rocketballoon", "Rocket Balloon Lagoon", "army", 4, 3, 3, "balloon", (_l, d) => (d === "balloon" ? 1 : 0)),
  D("superdragon", "Super Dragon Sanctum", "army", 6, 3, 3, "flame", (_l, d) => (d === "dragon" ? 1 : 0), { flag: 1 }),
  D("mountaingolem", "Mountain Golem Quarry", "army", 7, 3, 3, "mono", (_l, d) => (d === "golem" ? 1 : 0), { flag: 1 }),
  D("skelbarrel", "Skeleton Barrel Yard", "army", 8, 3, 3, "skull", (_l, d) => (d === "skel" ? 1 : 0), { flag: 1 }),
  D("hogglider", "Hog Glider Post", "army", 9, 3, 3, "wind", (_l, d) => (d === "goblin" ? 1 : 0), { flag: 1 }),
  D("mine", "Mine", "trap", 2, 1, 1, "bomb", u(2, 1, 6), { hits: "g" }),
  D("megamine", "Mega Mine", "trap", 3, 1, 1, "bomb", u(3, 2, 4), { hits: "g" }),
  D("wall", "Wall", "wall", 1, 1, 1, "wall", (l) => Math.min(150, 15 * l)),
];

export const DEF: Record<VillageMode, Record<string, BuildingDef>> = { hv: {}, bb: {}, cc: {} };
for (const [mode, list] of [
  ["hv", HV],
  ["bb", BB],
  ["cc", CC],
] as const) {
  for (const raw of list) {
    const def: BuildingDef = { ...raw, mode };
    DEF[mode][def.id] = def;
  }
}

export function getDef(mode: VillageMode, id: string): BuildingDef | null {
  return DEF[mode][id] ?? null;
}

export function maxAt(def: BuildingDef, level: number, district = "peak"): number {
  return def.max(level, district);
}

export const DISTRICTS = [
  { id: "peak", name: "Capital Peak", ch: 1 },
  { id: "barb", name: "Barbarian Camp", ch: 2 },
  { id: "wiz", name: "Wizard Valley", ch: 3 },
  { id: "balloon", name: "Balloon Lagoon", ch: 4 },
  { id: "builder", name: "Builder's Workshop", ch: 5 },
  { id: "dragon", name: "Dragon Cliffs", ch: 6 },
  { id: "golem", name: "Golem Quarry", ch: 7 },
  { id: "skel", name: "Skeleton Park", ch: 8 },
  { id: "goblin", name: "Goblin Mines", ch: 9 },
] as const;

export const ARCH = [
  { id: "ring", name: "Ring Konsentris" },
  { id: "comp", name: "Kompartemen" },
  { id: "island", name: "Pulau Inti" },
  { id: "funnel", name: "Anti-Funnel" },
  { id: "hybrid", name: "Hybrid Lab" },
] as const;

export type MetricKey = "ground" | "air" | "blind" | "paths" | "resource";

export interface Weights {
  ground: number;
  air: number;
  blind: number;
  paths: number;
  resource: number;
}

export const METRICS: readonly { k: MetricKey; label: string; color: string }[] = [
  { k: "ground", label: "Ground coverage", color: "#ff6b4a" },
  { k: "air", label: "Air coverage", color: "#38bdf8" },
  { k: "blind", label: "Blind spots", color: "#c840ff" },
  { k: "paths", label: "Attack paths", color: "#ffb020" },
  { k: "resource", label: "Resource risk", color: "#3ddc84" },
];

export type WeightKey = "hvWar" | "hvFarm" | "bb" | "cc";

export const DEFAULT_WEIGHTS: Record<WeightKey, Weights> = {
  hvWar: { ground: 25, air: 25, blind: 20, paths: 20, resource: 10 },
  hvFarm: { ground: 20, air: 15, blind: 15, paths: 15, resource: 35 },
  bb: { ground: 25, air: 20, blind: 20, paths: 20, resource: 15 },
  cc: { ground: 25, air: 20, blind: 20, paths: 20, resource: 15 },
};

export type Grade = readonly [string, string];

export const GRADE = (value: number): Grade =>
  value >= 88
    ? ["S", "#ffd66b"]
    : value >= 76
      ? ["A", "#3ddc84"]
      : value >= 62
        ? ["B", "#38bdf8"]
        : value >= 48
          ? ["C", "#ffb020"]
          : ["D", "#ff4d5e"];

export const GRID: Record<VillageMode, { w: number; h: number }> = {
  hv: { w: 44, h: 44 },
  bb: { w: 48, h: 24 },
  cc: { w: 28, h: 28 },
};

export const LVLMAX: Record<VillageMode, number> = { hv: 17, bb: 10, cc: 10 };
export const LVLNAME: Record<VillageMode, string> = { hv: "TH", bb: "BH", cc: "CH" };

export const modeKeyOf = (mode: VillageMode, profile: "war" | "farm"): WeightKey =>
  mode === "hv" ? (profile === "farm" ? "hvFarm" : "hvWar") : mode;

export const HALL_IDS: Record<VillageMode, string> = {
  hv: "townhall",
  bb: "builderhall",
  cc: "capitalhall",
};

export function hallIdForMode(mode: VillageMode, district: string): string {
  return mode === "cc" ? (district === "peak" ? "capitalhall" : "districthall") : HALL_IDS[mode];
}

export function isHallDef(id: string): boolean {
  return id === "townhall" || id === "builderhall" || id === "capitalhall" || id === "districthall";
}

/* ------------------------------ layout ops ------------------------------- */

export interface PlacedBuilding {
  id: string;
  def: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  lvl: number;
}

export interface LayoutState {
  buildings: PlacedBuilding[];
}

export const layoutKey = (mode: VillageMode, level: number, district = "peak"): string =>
  mode === "cc" ? `cc-${level}-${district}` : `${mode}-${level}`;

export const countOf = (list: readonly PlacedBuilding[], defId: string): number =>
  list.reduce((total, building) => (building.def === defId ? total + 1 : total), 0);

export function collides(
  list: readonly PlacedBuilding[],
  x: number,
  y: number,
  w: number,
  h: number,
  W: number,
  H: number,
  ignoreId: string | null = null,
  mode: VillageMode = "hv",
): boolean {
  if (x < 0 || y < 0 || x + w > W || y + h > H) return true;
  if (mode === "bb" && x < 24 && x + w > 24) return true;
  for (const building of list) {
    if (ignoreId && building.id === ignoreId) continue;
    if (x < building.x + building.w && x + w > building.x && y < building.y + building.h && y + h > building.y) {
      return true;
    }
  }
  return false;
}

export function findFree(
  list: readonly PlacedBuilding[],
  W: number,
  H: number,
  w: number,
  h: number,
  tx: number,
  ty: number,
  mode: VillageMode,
  maxR = 14,
): { x: number; y: number } | null {
  const cx = clamp(Math.round(tx), 0, W - w);
  const cy = clamp(Math.round(ty), 0, H - h);
  if (!collides(list, cx, cy, w, h, W, H, null, mode)) return { x: cx, y: cy };
  for (let r = 1; r <= maxR; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = clamp(cx + dx, 0, W - w);
        const y = clamp(cy + dy, 0, H - h);
        if (!collides(list, x, y, w, h, W, H, null, mode)) return { x, y };
      }
    }
  }
  return null;
}

export function normalizeLayout(
  raw: readonly Partial<PlacedBuilding>[] | undefined,
  mode: VillageMode,
  level: number,
  district = "peak",
): { buildings: PlacedBuilding[]; skipped: number } {
  const { w: W, h: H } = GRID[mode];
  const out: PlacedBuilding[] = [];
  let skipped = 0;
  let fallbackId = 0;
  for (const item of raw ?? []) {
    const def = getDef(mode, String(item.def ?? ""));
    if (!def) {
      skipped += 1;
      continue;
    }
    const rot = (((item.rot ?? 0) % 4) + 4) % 4;
    const w = rot % 2 ? def.h : def.w;
    const h = rot % 2 ? def.w : def.h;
    const x = Math.round(Number(item.x) || 0);
    const y = Math.round(Number(item.y) || 0);
    const lvl = clamp(Math.round(Number(item.lvl) || 1), 1, 20);
    if (collides(out, x, y, w, h, W, H, null, mode)) {
      skipped += 1;
      continue;
    }
    if (countOf(out, def.id) >= maxAt(def, level, district)) {
      skipped += 1;
      continue;
    }
    out.push({ id: item.id || `n${fallbackId++}`, def: def.id, x, y, w, h, rot, lvl });
  }
  return { buildings: out, skipped };
}

/* ------------------------------- analysis -------------------------------- */

export interface Analysis {
  ok: boolean;
  rating: number;
  grade: Grade;
  scores: Record<MetricKey, number>;
  counts: Record<BuildingCat, number>;
  ground: Float32Array;
  air: Float32Array;
  hull: { x0: number; y0: number; x1: number; y1: number } | null;
  maxRef: number;
  strengths: string[];
  weaknesses: string[];
  recs: string[];
  matrix: { name: string; val: number; label: string }[];
  blind: { pct: number; clusters: number; worst: { x: number; y: number; size: number } | null };
  detail: Record<string, number>;
}

const emptyScores = (): Record<MetricKey, number> => ({ ground: 0, air: 0, blind: 0, paths: 0, resource: 0 });

export function analyze(
  list: readonly PlacedBuilding[],
  mode: VillageMode,
  _level: number,
  _district: string,
  weights: Weights,
): Analysis {
  const { w: W, h: H } = GRID[mode];
  const N = W * H;
  const ground = new Float32Array(N);
  const air = new Float32Array(N);
  const nonWall = list.filter((b) => getDef(mode, b.def)?.cat !== "wall");
  const walls = list.filter((b) => getDef(mode, b.def)?.cat === "wall");
  const defs: { b: PlacedBuilding; d: BuildingDef; wgt: number }[] = [];
  let maxRef = 1;
  for (const b of list) {
    const d = getDef(mode, b.def);
    if (!d || !d.range) continue;
    const wgt = (d.dps || 2) * (1 + 0.05 * ((b.lvl || 1) - 1));
    defs.push({ b, d, wgt });
    maxRef = Math.max(maxRef, wgt * 2.2);
  }
  for (const { b, d, wgt } of defs) {
    const r = d.range ?? 0;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(H - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > r) continue;
        const f = 1 - (0.35 * distance) / r;
        const i = y * W + x;
        if (d.hits === "g" || d.hits === "b") ground[i] = (ground[i] ?? 0) + wgt * f;
        if (d.hits === "a" || d.hits === "b" || d.hits === "A") air[i] = (air[i] ?? 0) + wgt * f;
      }
    }
  }
  let hx0 = W;
  let hy0 = H;
  let hx1 = -1;
  let hy1 = -1;
  for (const b of nonWall) {
    hx0 = Math.min(hx0, b.x);
    hy0 = Math.min(hy0, b.y);
    hx1 = Math.max(hx1, b.x + b.w - 1);
    hy1 = Math.max(hy1, b.y + b.h - 1);
  }
  const counts: Record<BuildingCat, number> = {
    def: 0,
    res: 0,
    army: 0,
    trap: 0,
    wall: walls.length,
    spec: 0,
  };
  for (const b of list) {
    const cat = getDef(mode, b.def)?.cat;
    if (cat) counts[cat] += 1;
  }
  if (hx1 < 0 || !defs.length) {
    return {
      ok: false,
      rating: 0,
      grade: ["-", "#6f7da0"],
      scores: emptyScores(),
      counts,
      ground,
      air,
      hull: null,
      maxRef,
      recs: ["Tempatkan Town Hall dan defense untuk memulai analisis GBIS."],
      strengths: [],
      weaknesses: [],
      matrix: [],
      blind: { pct: 0, clusters: 0, worst: null },
      detail: {},
    };
  }
  hx0 = Math.max(0, hx0 - 2);
  hy0 = Math.max(0, hy0 - 2);
  hx1 = Math.min(W - 1, hx1 + 2);
  hy1 = Math.min(H - 1, hy1 + 2);
  let core = 0;
  let cg = 0;
  let ca = 0;
  const blindMask = new Uint8Array(N);
  for (let y = hy0; y <= hy1; y += 1) {
    for (let x = hx0; x <= hx1; x += 1) {
      const i = y * W + x;
      core += 1;
      if ((ground[i] ?? 0) > 0) cg += 1;
      else blindMask[i] = 1;
      if ((air[i] ?? 0) > 0) ca += 1;
    }
  }
  const gPct = (100 * cg) / core;
  const aPct = (100 * ca) / core;
  const bPct = (100 * (core - cg)) / core;
  const seen = new Uint8Array(N);
  let clusters = 0;
  let worst: { x: number; y: number; size: number } | null = null;
  let worstSize = 0;
  for (let y = hy0; y <= hy1; y += 1) {
    for (let x = hx0; x <= hx1; x += 1) {
      const i = y * W + x;
      if (!blindMask[i] || seen[i]) continue;
      clusters += 1;
      let size = 0;
      let sx = 0;
      let sy = 0;
      const st: number[] = [i];
      seen[i] = 1;
      while (st.length) {
        const c = st.pop();
        if (c === undefined) continue;
        const cx = c % W;
        const cy = (c / W) | 0;
        size += 1;
        sx += cx;
        sy += cy;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < hx0 || nx > hx1 || ny < hy0 || ny > hy1) continue;
          const ni = ny * W + nx;
          if (blindMask[ni] && !seen[ni]) {
            seen[ni] = 1;
            st.push(ni);
          }
        }
      }
      if (size > worstSize) {
        worstSize = size;
        worst = { x: Math.round(sx / size), y: Math.round(sy / size), size };
      }
    }
  }
  let lanes = 0;
  let open = 0;
  const depth = 6;
  const laneOk = (x: number, y: number, dx: number, dy: number): boolean => {
    for (let s = 0; s < depth; s += 1) {
      const nx = x + dx * s;
      const ny = y + dy * s;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) return true;
      if ((ground[ny * W + nx] ?? 0) > 0) return false;
    }
    return true;
  };
  for (let y = 1; y < H; y += 2) {
    lanes += 2;
    if (laneOk(0, y, 1, 0)) open += 1;
    if (laneOk(W - 1, y, -1, 0)) open += 1;
  }
  for (let x = 1; x < W; x += 2) {
    lanes += 2;
    if (laneOk(x, 0, 0, 1)) open += 1;
    if (laneOk(x, H - 1, 0, -1)) open += 1;
  }
  const openRatio = open / lanes;
  const resB = list.filter((b) => getDef(mode, b.def)?.res);
  let riskSum = 0;
  let rw = 0;
  const risky: { name: string; x: number; y: number }[] = [];
  for (const b of resB) {
    const d = getDef(mode, b.def);
    if (!d) continue;
    const wgt = d.res || 1;
    const cov = Math.min(1, (ground[(b.y | 0) * W + (b.x | 0)] ?? 0) / maxRef);
    const edge = Math.min(b.x, b.y, W - (b.x + b.w), H - (b.y + b.h));
    const prox = 1 - clamp(edge / (Math.min(W, H) / 2), 0, 1);
    const risk = (1 - cov) * (0.45 + 0.55 * prox);
    riskSum += risk * wgt;
    rw += wgt;
    if (risk > 0.55) risky.push({ name: d.name, x: b.x, y: b.y });
  }
  const risk = rw ? riskSum / rw : 0;
  const wallSet = new Set(walls.map((b) => b.y * W + b.x));
  const vis = new Uint8Array(N);
  let rooms = 0;
  for (let y = hy0; y <= hy1; y += 1) {
    for (let x = hx0; x <= hx1; x += 1) {
      const i = y * W + x;
      if (vis[i] || wallSet.has(i)) continue;
      let size = 0;
      let touchEdge = false;
      const st: number[] = [i];
      vis[i] = 1;
      while (st.length) {
        const c = st.pop();
        if (c === undefined) continue;
        const cx = c % W;
        const cy = (c / W) | 0;
        size += 1;
        if (cx === hx0 || cx === hx1 || cy === hy0 || cy === hy1) touchEdge = true;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < hx0 || nx > hx1 || ny < hy0 || ny > hy1) continue;
          const ni = ny * W + nx;
          if (!vis[ni] && !wallSet.has(ni)) {
            vis[ni] = 1;
            st.push(ni);
          }
        }
      }
      if (size >= 6 && !touchEdge) rooms += 1;
    }
  }
  const structure = Math.min(100, rooms * 16 + Math.min(30, walls.length / 4));
  const thB = list.find((b) => isHallDef(b.def));
  let thSafety = 0;
  if (thB) {
    const cov = Math.min(1, (ground[(thB.y | 0) * W + (thB.x | 0)] ?? 0) / maxRef);
    const edge = Math.min(thB.x, thB.y, W - (thB.x + thB.w), H - (thB.y + thB.h));
    thSafety = 100 * (0.6 * cov + 0.4 * clamp(edge / (Math.min(W, H) / 2.4), 0, 1));
  }
  const scores: Record<MetricKey, number> = {
    ground: Math.round(clamp(gPct, 0, 100)),
    air: Math.round(clamp(aPct, 0, 100)),
    blind: Math.round(clamp(100 - bPct * 1.5, 0, 100)),
    paths: Math.round(clamp(100 - openRatio * 130, 0, 100)),
    resource: Math.round(clamp(100 - risk * 115, 0, 100)),
  };
  let rating = 0;
  let wsum = 0;
  for (const metric of METRICS) {
    const w = weights[metric.k] || 0;
    rating += scores[metric.k] * w;
    wsum += w;
  }
  rating = wsum ? Math.round(rating / wsum) : 0;
  const grade = GRADE(rating);
  const sorted = METRICS.map((metric) => ({ ...metric, v: scores[metric.k] })).sort((a, b) => b.v - a.v);
  const S_TEXT: Record<MetricKey, string> = {
    ground: "Coverage darat merata - mayoritas inti terlindungi defense darat.",
    air: "Payung udara kuat - pertahanan udara saling tumpang tindih.",
    blind: "Hampir tidak ada kantong buta di area inti.",
    paths: "Jalur serang dari tepi cepat masuk zona tembak.",
    resource: "Resource berada dalam kompartemen terlindungi.",
  };
  const W_TEXT: Record<MetricKey, string> = {
    ground: "Banyak area inti tanpa perlindungan defense darat.",
    air: "Coverage udara tipis - celah lebar untuk serangan udara.",
    blind: "Terdapat kantong buta yang bisa dimanfaatkan.",
    paths: "Terlalu banyak lane terbuka dari tepi map.",
    resource: "Storage/mine rentan - dekat tepi atau tanpa coverage.",
  };
  const strengths = sorted.filter((s) => s.v >= 62).slice(0, 3).map((s) => S_TEXT[s.k]);
  const weaknesses = sorted.filter((s) => s.v < 62).slice(-3).reverse().map((s) => W_TEXT[s.k]);
  const recs: string[] = [];
  if (scores.air < 58) recs.push("Tambah/geser pertahanan udara agar menutup inti dari semua arah.");
  if (worst && worst.size >= 4) {
    recs.push(`Geser defense dekat ke (${worst.x}, ${worst.y}) - kantong buta terbesar (${worst.size} sel).`);
  }
  if (scores.resource < 60 && risky.length) {
    const first = risky[0];
    if (first) recs.push(`Pindahkan ${first.name} di (${first.x}, ${first.y}) ke kompartemen dalam.`);
  }
  if (scores.paths < 58) recs.push("Rapatkan dinding luar dan tambah trap di gerbang untuk mempersempit lane.");
  if (rooms < 2 && walls.length > 10) recs.push("Bentuk minimal 2-3 kompartemen tertutup.");
  if (thSafety < 55) recs.push("Perkuat zona Town Hall: coverage tinggi + jarak dari tepi.");
  if (!recs.length) recs.push("Layout solid. Uji variasi kecil via Optimizer dan validasi dengan battle nyata.");
  const matrix = [
    { name: "Ground rush", val: Math.round(0.5 * scores.ground + 0.3 * scores.paths + 0.2 * structure) },
    { name: "Air raid", val: Math.round(0.6 * scores.air + 0.25 * scores.paths + 0.15 * scores.blind) },
    { name: "Hybrid", val: Math.round(0.35 * scores.ground + 0.35 * scores.air + 0.3 * scores.blind) },
    { name: "Queen charge", val: Math.round(0.4 * scores.blind + 0.3 * structure + 0.3 * scores.resource) },
    { name: "Siege push", val: Math.round(0.4 * scores.ground + 0.3 * structure + 0.3 * thSafety) },
  ].map((entry) => ({
    ...entry,
    label: entry.val >= 78 ? "Kuat" : entry.val >= 60 ? "Baik" : entry.val >= 42 ? "Sedang" : "Rentan",
  }));
  return {
    ok: true,
    rating,
    grade,
    scores,
    counts,
    ground,
    air,
    hull: { x0: hx0, y0: hy0, x1: hx1, y1: hy1 },
    maxRef,
    strengths,
    weaknesses,
    recs,
    matrix,
    blind: { pct: Math.round(bPct), clusters, worst },
    detail: {
      gPct: Math.round(gPct),
      aPct: Math.round(aPct),
      open,
      lanes,
      risk: Math.round(risk * 100),
      rooms,
      thSafety: Math.round(thSafety),
    },
  };
}

/* ------------------------------- generator ------------------------------- */

export function planFor(
  mode: VillageMode,
  level: number,
  district: string,
): { d: BuildingDef; n: number }[] {
  const out: { d: BuildingDef; n: number }[] = [];
  for (const d of Object.values(DEF[mode])) {
    const n = maxAt(d, level, district);
    if (n > 0) out.push({ d, n: Math.min(n, d.cat === "wall" ? 200 : n) });
  }
  return out;
}

type Point = { x: number; y: number };

export function generateLayout(
  mode: VillageMode,
  level: number,
  district: string,
  arch: string,
  seed: string,
): PlacedBuilding[] {
  const rng = mulberry32(hashStr(String(seed)));
  const { w: W, h: H } = GRID[mode];
  const list: PlacedBuilding[] = [];
  let idc = 0;
  const add = (d: BuildingDef, x: number, y: number): boolean => {
    list.push({
      id: `g${idc++}_${((rng() * 1e6) | 0).toString(36)}`,
      def: d.id,
      x,
      y,
      w: d.w,
      h: d.h,
      rot: 0,
      lvl: 1,
    });
    return true;
  };
  const tryAt = (d: BuildingDef, tx: number, ty: number): boolean => {
    const p = findFree(list, W, H, d.w, d.h, Math.round(tx), Math.round(ty), mode, 16);
    if (p) return add(d, p.x, p.y);
    return false;
  };
  const plan = planFor(mode, level, district);
  const groups: Record<"hall" | "spec" | "core" | "def" | "army" | "res" | "trap" | "wall", BuildingDef[]> =
    { hall: [], spec: [], core: [], def: [], army: [], res: [], trap: [], wall: [] };
  for (const { d, n } of plan) {
    for (let i = 0; i < n; i += 1) {
      if (isHallDef(d.id)) groups.hall.push(d);
      else if (d.cat === "wall") groups.wall.push(d);
      else if (d.cat === "trap") groups.trap.push(d);
      else if (d.cat === "def") groups.def.push(d);
      else if (d.core || d.cat === "spec") groups.core.push(d);
      else if (d.cat === "army") groups.army.push(d);
      else groups.res.push(d);
    }
  }
  groups.def.sort((a, b) => (a.range ?? 0) - (b.range ?? 0));
  const centers: Point[] =
    mode === "bb"
      ? level >= 6
        ? [
            { x: 12, y: 12 },
            { x: 36, y: 12 },
          ]
        : [{ x: 12, y: 12 }]
      : [{ x: W / 2, y: H / 2 }];
  const GA = 2.399963;
  const ringPos = (c: Point, r: number, i: number, jit = 1.5): Point => {
    const a = i * GA + rng() * jit * 0.3;
    return { x: c.x + Math.cos(a) * r - 1.5, y: c.y + Math.sin(a) * r - 1.5 };
  };
  const compRooms = (c: Point): Point[] => {
    const s = mode === "cc" ? 7 : 9;
    const rooms: Point[] = [];
    for (let gy = -1; gy <= 1; gy += 1) for (let gx = -1; gx <= 1; gx += 1) rooms.push({ x: c.x + gx * s, y: c.y + gy * s });
    return rooms;
  };
  const quad = (c: Point, i: number): Point => {
    const q = (
      [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ] as const
    )[i % 4] ?? [1, 1];
    const m = mode === "bb" ? 6 : 9;
    return { x: c.x + q[0] * m, y: c.y + q[1] * m };
  };
  const place = (arr: BuildingDef[], targetFn: (c: Point, i: number, li: number) => Point): void => {
    arr.forEach((d, i) => {
      const c = centers[i % centers.length] ?? { x: W / 2, y: H / 2 };
      const t = targetFn(c, i, Math.floor(i / centers.length));
      tryAt(d, t.x, t.y);
    });
  };
  for (const d of groups.hall) {
    const c = mode === "bb" && d.stage2 ? (centers[centers.length - 1] ?? centers[0]) : centers[0];
    if (c) tryAt(d, c.x - d.w / 2, c.y - d.h / 2);
  }
  const archOf = arch === "mix" ? (ARCH[(rng() * ARCH.length) | 0]?.id ?? "ring") : arch;
  const coreT = (c: Point, _i: number, li: number): Point =>
    archOf === "funnel"
      ? quad(c, li)
      : archOf === "comp"
        ? (compRooms(c)[1 + (li % 8)] ?? c)
        : ringPos(c, 3.2, li, 0.8);
  const defT = (c: Point, _i: number, li: number): Point => {
    switch (archOf) {
      case "ring":
        return ringPos(c, 5.5 + Math.floor(li / 5) * 3.4, li);
      case "comp": {
        const rooms = compRooms(c);
        const r = rooms[li % rooms.length] ?? c;
        return { x: r.x - 1.5 + (rng() * 3 - 1.5), y: r.y - 1.5 + (rng() * 3 - 1.5) };
      }
      case "island":
        return ringPos(c, 8.5 + Math.floor(li / 7) * 3, li);
      case "funnel": {
        const q = quad(c, li);
        return { x: q.x + (rng() * 5 - 2.5), y: q.y + (rng() * 5 - 2.5) };
      }
      default:
        return li % 2 ? ringPos(c, 6 + Math.floor(li / 6) * 3.2, li) : (compRooms(c)[li % 9] ?? c);
    }
  };
  const resT = (c: Point, _i: number, li: number): Point =>
    archOf === "funnel" ? quad(c, li + 2) : ringPos(c, mode === "bb" ? 9 : 14 + Math.floor(li / 6) * 3, li, 2.5);
  const armyT = (_c: Point, _i: number, li: number): Point => {
    const corners: Point[] = [
      { x: 2, y: 2 },
      { x: W - 6, y: 2 },
      { x: 2, y: H - 6 },
      { x: W - 6, y: H - 6 },
    ];
    const k = corners[li % 4] ?? { x: 2, y: 2 };
    return { x: k.x + (rng() * 2 - 1), y: k.y + (rng() * 2 - 1) };
  };
  place(groups.core, coreT);
  place(groups.def, defT);
  place(groups.res, resT);
  place(groups.army, armyT);
  const defB = list.filter((b) => getDef(mode, b.def)?.range);
  for (const d of groups.trap) {
    const t = defB[(rng() * defB.length) | 0];
    if (!t) {
      tryAt(d, rng() * (W - 2), rng() * (H - 2));
      continue;
    }
    tryAt(d, t.x + (rng() * 6 - 3), t.y + (rng() * 6 - 3));
  }
  const wallD = getDef(mode, "wall");
  const wallCells: [number, number][] = [];
  const ringCells = (c: Point, r: number, gm: number): void => {
    for (let y = Math.max(0, (c.y - r) | 0); y <= Math.min(H - 1, (c.y + r) | 0); y += 1) {
      for (let x = Math.max(0, (c.x - r) | 0); x <= Math.min(W - 1, (c.x + r) | 0); x += 1) {
        if (Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) !== r) continue;
        if ((x + y) % gm < 2) continue;
        wallCells.push([x, y]);
      }
    }
  };
  const compCells = (c: Point): void => {
    const s = mode === "cc" ? 7 : 9;
    for (let k = -1; k <= 2; k += 1) {
      const lx = Math.round(c.x + k * s - s / 2);
      const ly = Math.round(c.y + k * s - s / 2);
      for (let y = Math.max(0, (c.y - 1.5 * s) | 0); y <= Math.min(H - 1, (c.y + 1.5 * s) | 0); y += 1) {
        if (y % 9 < 7) wallCells.push([lx, y]);
      }
      for (let x = Math.max(0, (c.x - 1.5 * s) | 0); x <= Math.min(W - 1, (c.x + 1.5 * s) | 0); x += 1) {
        if (x % 9 < 7) wallCells.push([x, ly]);
      }
    }
  };
  for (const c of centers) {
    switch (archOf) {
      case "ring":
        ringCells(c, mode === "bb" ? 5 : 6, 7);
        ringCells(c, mode === "bb" ? 9 : 11, 9);
        break;
      case "comp":
        compCells(c);
        break;
      case "island":
        ringCells(c, mode === "bb" ? 5 : 7, 9);
        ringCells(c, mode === "bb" ? 9 : 13, 6);
        break;
      case "funnel":
        for (let q = 0; q < 4; q += 1) {
          const t = quad(c, q);
          ringCells({ x: t.x + 1, y: t.y + 1 }, 3, 5);
        }
        break;
      default:
        compCells(c);
        ringCells(c, mode === "bb" ? 9 : 12, 8);
    }
  }
  let wn = 0;
  const wmax = groups.wall.length;
  for (const [x, y] of wallCells) {
    if (wn >= wmax) break;
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    if (!collides(list, x, y, 1, 1, W, H, null, mode) && wallD) {
      add(wallD, x, y);
      wn += 1;
    }
  }
  return list;
}

/* ------------------------------- optimizer ------------------------------- */

export function mutateOnce(
  list: readonly PlacedBuilding[],
  mode: VillageMode,
  rng: () => number,
): PlacedBuilding[] | null {
  const { w: W, h: H } = GRID[mode];
  const movable = list.filter((b) => {
    const d = getDef(mode, b.def);
    return d !== null && d.cat !== "wall" && !isHallDef(b.def);
  });
  if (movable.length < 2) return null;
  const b = movable[(rng() * movable.length) | 0];
  if (!b) return null;
  const roll = rng();
  const copy = list.map((x) => ({ ...x }));
  const me = copy.find((x) => x.id === b.id);
  if (!me) return null;
  if (roll < 0.6) {
    const p = findFree(
      copy.filter((x) => x.id !== b.id),
      W,
      H,
      b.w,
      b.h,
      b.x + Math.round(rng() * 12 - 6),
      b.y + Math.round(rng() * 12 - 6),
      mode,
      10,
    );
    if (!p || (p.x === b.x && p.y === b.y)) return null;
    me.x = p.x;
    me.y = p.y;
  } else if (roll < 0.85) {
    const o = movable[(rng() * movable.length) | 0];
    if (!o || o.id === b.id) return null;
    const other = copy.find((x) => x.id === o.id);
    if (!other) return null;
    const ax = b.x;
    const ay = b.y;
    me.x = other.x;
    me.y = other.y;
    other.x = ax;
    other.y = ay;
    for (const t of [me, other]) {
      if (collides(copy.filter((x) => x.id !== t.id), t.x, t.y, t.w, t.h, W, H, null, mode)) return null;
    }
  } else {
    if (b.w === b.h) return null;
    const nw = b.h;
    const nh = b.w;
    if (collides(copy.filter((x) => x.id !== b.id), b.x, b.y, nw, nh, W, H, null, mode)) return null;
    me.w = nw;
    me.h = nh;
    me.rot = ((b.rot || 0) + 1) % 4;
  }
  return copy;
}

export interface OptimizeOptions {
  buildings: readonly PlacedBuilding[];
  mode: VillageMode;
  level: number;
  district?: string;
  weights?: Weights;
  focus?: MetricKey | "overall";
  seed?: string;
  steps?: number;
}

export interface OptimizeResult {
  buildings: PlacedBuilding[];
  rating: number;
  startScore: number;
  accepted: number;
  steps: number;
}

export function optimizeLayout(options: OptimizeOptions): OptimizeResult {
  const district = options.district ?? "peak";
  const weights = options.weights ?? DEFAULT_WEIGHTS[modeKeyOf(options.mode, "war")];
  const temp: Weights = { ...weights };
  if (options.focus && options.focus !== "overall") temp[options.focus] *= 1.6;
  let current = options.buildings.map((b) => ({ ...b }));
  let currentScore = analyze(current, options.mode, options.level, district, temp).rating;
  const startScore = currentScore;
  const rng = mulberry32(hashStr(`${options.seed ?? "opt"}-opt`));
  const steps = options.steps ?? 90;
  let step = 0;
  let accepted = 0;
  while (step < steps) {
    step += 1;
    const next = mutateOnce(current, options.mode, rng);
    if (!next) continue;
    const score = analyze(next, options.mode, options.level, district, temp).rating;
    if (score >= currentScore) {
      current = next;
      currentScore = score;
      accepted += 1;
    }
  }
  return {
    buildings: current,
    rating: analyze(current, options.mode, options.level, district, weights).rating,
    startScore,
    accepted,
    steps,
  };
}

/* -------------------------------- battle --------------------------------- */

export type TroopKind = "barb" | "arch" | "giant" | "hero";
export type TrainableTroop = "barb" | "arch" | "giant";

export interface Army {
  barb: number;
  arch: number;
  giant: number;
}

export interface BattleArmy extends Army {
  hero: number;
}

export interface TroopSpec {
  label: string;
  hp: number;
  dps: number;
  spd: number;
  cost: number;
  range: number;
  rate: number;
  pref?: string;
}

export const TROOPS: Record<TroopKind, TroopSpec> = {
  barb: { label: "Barbarian", hp: 70, dps: 14, spd: 2.2, cost: 25, range: 0.8, rate: 0.8 },
  arch: { label: "Archer", hp: 45, dps: 12, spd: 2.0, cost: 40, range: 3.2, rate: 0.9 },
  giant: { label: "Giant", hp: 330, dps: 18, spd: 1.3, cost: 120, range: 0.9, rate: 1.0, pref: "def" },
  hero: { label: "Hero", hp: 650, dps: 26, spd: 2.0, cost: 0, range: 1.0, rate: 0.8 },
};

export const KINDS: readonly TrainableTroop[] = ["barb", "arch", "giant"];

export const armyTotal = (army: Partial<Army>): number =>
  KINDS.reduce((total, kind) => total + (army[kind] ?? 0), 0);

export interface BattleBuilding {
  id: number;
  def: string;
  cat: BuildingCat;
  l: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  dps: number;
  range: number;
  dead: boolean;
  cd: number;
  hits: Hits;
}

export interface BattleTroop {
  id: number;
  k: TroopKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dps: number;
  spd: number;
  range: number;
  rate: number;
  cd: number;
  tgt: number;
}

export type FxType = "dep" | "boom" | "shot" | "ring" | "splash" | "rage" | "slash";

export interface BattleFx {
  id: number;
  born: number;
  ttl: number;
  type: FxType;
  x?: number;
  y?: number;
  r?: number;
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  kind?: string;
  ang?: number;
}

export interface Battle {
  buildings: BattleBuilding[];
  troops: BattleTroop[];
  fx: BattleFx[];
  nid: number;
  clock: number;
  time: number;
  army: BattleArmy;
  totalW: number;
  deadW: number;
  thDown: boolean;
  rage: number;
  rageUsed: boolean;
  auto: boolean;
  nextDeploy: number;
  done: boolean;
  pct: number;
  stars: number;
  meta: Record<string, unknown>;
  w: number;
  h: number;
  rng: () => number;
}

export interface CheatFlags {
  god: boolean;
  onehit: boolean;
  freeze: boolean;
}

export const bCenter = (b: { x: number; y: number; w: number; h: number }): { x: number; y: number } => ({
  x: b.x + b.w / 2,
  y: b.y + b.h / 2,
});

export const ringCell = (x: number, y: number, W: number, H: number): boolean =>
  x === 0 || y === 0 || x === W - 1 || y === H - 1;

export function battleFromLayout(
  buildings: readonly PlacedBuilding[],
  mode: VillageMode,
  rng: () => number,
): BattleBuilding[] {
  const list: BattleBuilding[] = [];
  let nid = 1;
  for (const b of buildings) {
    const d = getDef(mode, b.def);
    if (!d) continue;
    const hp = buildingHp(d, b.lvl || 1);
    list.push({
      id: nid++,
      def: b.def,
      cat: d.cat,
      l: b.lvl || 1,
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      hp,
      maxHp: hp,
      dps: buildingDps(d, b.lvl || 1),
      range: buildingRange(d),
      dead: false,
      cd: rng() * 0.6,
      hits: d.hits ?? "g",
    });
  }
  return list;
}

export function makeBattle(
  buildings: BattleBuilding[],
  army: Partial<BattleArmy>,
  auto: boolean,
  time: number,
  meta: Record<string, unknown>,
  rng: () => number,
  mode: VillageMode,
): Battle {
  const { w, h } = GRID[mode];
  return {
    buildings: buildings.map((b) => ({ ...b })),
    troops: [],
    fx: [],
    nid: 1000,
    clock: 0,
    time,
    army: { barb: army.barb ?? 0, arch: army.arch ?? 0, giant: army.giant ?? 0, hero: army.hero ?? 0 },
    totalW: buildings.reduce((total, b) => total + b.w * b.h, 0),
    deadW: 0,
    thDown: false,
    rage: 0,
    rageUsed: false,
    auto,
    nextDeploy: 1.2,
    done: false,
    pct: 0,
    stars: 0,
    meta,
    w,
    h,
    rng,
  };
}

export const addFx = (b: Battle, f: Omit<BattleFx, "id" | "born">): void => {
  b.fx.push({ id: b.nid++, born: b.clock, ...f });
  if (b.fx.length > 80) b.fx.shift();
};

export function freeRing(b: Battle): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < b.h; y += 1) {
    for (let x = 0; x < b.w; x += 1) {
      if (!ringCell(x, y, b.w, b.h)) continue;
      if (b.buildings.some((d) => !d.dead && x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h)) continue;
      out.push({ x, y });
    }
  }
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = (b.rng() * (i + 1)) | 0;
    const a = out[i];
    const c = out[j];
    if (a && c) {
      out[i] = c;
      out[j] = a;
    }
  }
  return out;
}

export function deploy(b: Battle, k: TroopKind, x: number, y: number): boolean {
  if (b.done || !ringCell(x, y, b.w, b.h) || (b.army[k] ?? 0) <= 0) return false;
  if (b.buildings.some((d) => !d.dead && x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h)) return false;
  const s = TROOPS[k];
  b.troops.push({
    id: b.nid++,
    k,
    x,
    y,
    hp: s.hp,
    maxHp: s.hp,
    dps: s.dps,
    spd: s.spd,
    range: s.range,
    rate: s.rate,
    cd: 0.3,
    tgt: 0,
  });
  b.army[k] = (b.army[k] ?? 0) - 1;
  addFx(b, { type: "dep", x, y, ttl: 0.5 });
  return true;
}

export function deployAll(b: Battle): void {
  const cells = freeRing(b);
  if (!cells.length) return;
  const order: TroopKind[] = ["hero", "giant", "arch", "barb"];
  let i = 0;
  for (const k of order) {
    while ((b.army[k] ?? 0) > 0 && i < 120) {
      const c = cells[i % cells.length];
      if (c) deploy(b, k, c.x, c.y);
      i += 1;
    }
  }
}

function killB(b: Battle, d: BattleBuilding): void {
  d.hp = 0;
  d.dead = true;
  b.deadW += d.w * d.h;
  if (isHallDef(d.def)) b.thDown = true;
  const c = bCenter(d);
  addFx(b, { type: "boom", x: c.x, y: c.y, r: Math.max(10, 8), ttl: 0.45 });
}

export const starsFor = (pct: number, hallDown: boolean): number =>
  (pct >= 50 ? 1 : 0) + (hallDown ? 1 : 0) + (pct >= 100 ? 1 : 0);

export const heroOf = (b: Battle): BattleTroop | undefined => b.troops.find((t) => t.k === "hero");

const rageOn = (b: Battle, t: BattleTroop): boolean => {
  if (b.rage <= b.clock) return false;
  const hero = heroOf(b);
  if (!hero) return false;
  return Math.hypot(hero.x - t.x, hero.y - t.y) <= 3.5;
};

export function tickBattle(b: Battle, dt: number, flags: CheatFlags): void {
  b.clock += dt;
  if (!flags.freeze) b.time -= dt;
  if (b.auto && b.clock >= b.nextDeploy) {
    b.nextDeploy = b.clock + 0.9;
    const cells = freeRing(b);
    if (cells.length) {
      const kind: TroopKind | undefined = b.army.hero > 0 ? "hero" : KINDS.find((k) => b.army[k] > 0);
      const cell = cells[0];
      if (kind && cell) deploy(b, kind, cell.x, cell.y);
    }
    const hero = heroOf(b);
    if (hero && !b.rageUsed && (hero.hp < hero.maxHp * 0.6 || b.clock > 15)) {
      b.rage = b.clock + 6;
      b.rageUsed = true;
      addFx(b, { type: "rage", x: hero.x, y: hero.y, ttl: 0.8 });
    }
  }
  for (const t of b.troops) {
    let target = b.buildings.find((d) => d.id === t.tgt && !d.dead);
    if (!target) {
      let pool = b.buildings.filter((d) => !d.dead);
      if (t.k === "giant") {
        const defenses = pool.filter((d) => d.cat === "def" || isHallDef(d.def));
        if (defenses.length) pool = defenses;
      }
      let bestDist = Infinity;
      for (const d of pool) {
        const dd = Math.hypot(t.x - (d.x + d.w / 2), t.y - (d.y + d.h / 2));
        if (dd < bestDist) {
          bestDist = dd;
          target = d;
        }
      }
      t.tgt = target ? target.id : 0;
    }
    if (!target) continue;
    const tc = bCenter(target);
    const distance = Math.hypot(t.x - tc.x, t.y - tc.y);
    const reach = t.range + Math.max(target.w, target.h) * 0.35;
    const boost = rageOn(b, t);
    if (distance <= reach) {
      t.cd -= dt;
      if (t.cd <= 0) {
        t.cd = t.rate;
        let dmg = t.dps * t.rate * (boost ? 2 : 1);
        if (!b.auto && flags.onehit) dmg = 99999;
        if (!(b.auto && flags.god)) target.hp -= dmg;
        if (t.k === "arch") {
          addFx(b, {
            type: "shot",
            kind: "arrow",
            x0: t.x,
            y0: t.y,
            x1: tc.x,
            y1: tc.y,
            ttl: Math.max(0.12, (distance * 10) / 500),
          });
        } else {
          addFx(b, {
            type: "slash",
            x: tc.x,
            y: tc.y,
            ang: (Math.atan2(tc.y - t.y, tc.x - t.x) * 180) / Math.PI,
            ttl: 0.3,
          });
        }
        if (target.hp <= 0) killB(b, target);
      }
    } else if (distance > 0) {
      const mv = Math.min(t.spd * (boost ? 1.3 : 1) * dt, distance - reach * 0.9);
      t.x += ((tc.x - t.x) / distance) * mv;
      t.y += ((tc.y - t.y) / distance) * mv;
    }
  }
  for (const d of b.buildings) {
    if (d.dead || !d.dps || !d.range) continue;
    d.cd -= dt;
    if (d.cd > 0) continue;
    let bestT: BattleTroop | null = null;
    let bestDist = d.range;
    const dc = bCenter(d);
    for (const t of b.troops) {
      const dd = Math.hypot(dc.x - t.x, dc.y - t.y);
      if (dd <= bestDist) {
        bestDist = dd;
        bestT = t;
      }
    }
    if (bestT) {
      d.cd = 1.0;
      if (!(flags.god && !b.auto)) bestT.hp -= d.dps;
      addFx(b, {
        type: "shot",
        kind: d.def === "cannon" || d.def === "ricochet" ? "ball" : "bolt",
        x0: dc.x,
        y0: dc.y,
        x1: bestT.x,
        y1: bestT.y,
        ttl: Math.max(0.12, (bestDist * 10) / 400),
      });
      addFx(b, { type: "ring", x: dc.x, y: dc.y, r: d.range, ttl: 0.4 });
      if (d.def === "cannon" || d.def === "mortar" || d.def === "bombtower") {
        addFx(b, { type: "splash", x: bestT.x, y: bestT.y, ttl: 0.35 });
      }
    }
  }
  for (let i = b.troops.length - 1; i >= 0; i -= 1) {
    const t = b.troops[i];
    if (t && t.hp <= 0) {
      addFx(b, { type: "boom", x: t.x, y: t.y, r: 8, ttl: 0.35 });
      b.troops.splice(i, 1);
    }
  }
  b.fx = b.fx.filter((f) => f.born + f.ttl > b.clock);
  const left = armyTotal(b.army) + b.army.hero;
  if (b.buildings.every((d) => d.dead) || b.time <= 0 || (b.troops.length === 0 && left === 0)) finishBattle(b);
}

export function finishBattle(b: Battle): void {
  if (b.done) return;
  b.done = true;
  b.pct = b.totalW ? Math.round((100 * b.deadW) / b.totalW) : 0;
  b.stars = starsFor(b.pct, b.thDown);
}

/* ----------------------------- build rules ------------------------------- */

export function buildingHp(d: BuildingDef, lvl: number): number {
  const base =
    d.cat === "def"
      ? 220
      : d.cat === "res"
        ? 120
        : d.cat === "army"
          ? 140
          : d.cat === "trap"
            ? 60
            : d.cat === "wall"
              ? 80
              : 260;
  return Math.round(base + base * 0.22 * (lvl - 1) + d.w * d.h * 18);
}

export function buildingDps(d: BuildingDef, lvl: number): number {
  if (!d.range || d.cat === "trap") return 0;
  const base = d.dps ? d.dps * 8 : 12;
  return Math.round(base + base * 0.18 * (lvl - 1));
}

export function buildingRange(d: BuildingDef): number {
  return d.range || 0;
}

export function isDefense(d: BuildingDef): boolean {
  return d.cat === "def" || isHallDef(d.id);
}

export interface Cost {
  gold: number;
  elixir: number;
}

export function buildCost(d: BuildingDef): Cost {
  const base =
    d.cat === "wall"
      ? 25
      : d.cat === "trap"
        ? 120
        : d.cat === "def"
          ? 180
          : d.cat === "res"
            ? 120
            : d.cat === "army"
              ? 160
              : 220;
  const size = d.w * d.h;
  const gold = d.cat === "res" && d.id.includes("collector") ? 0 : Math.round(base * size * 0.6);
  const elixir =
    d.cat === "res" && d.id.includes("collector")
      ? Math.round(base * size * 0.6)
      : d.cat === "res"
        ? 0
        : Math.round(base * size * 0.4);
  return {
    gold: d.cat === "wall" ? 0 : gold,
    elixir: d.cat === "wall" ? elixir || Math.round(base * 0.4) : elixir,
  };
}

export function upCost(d: BuildingDef, lvl: number): Cost {
  const c = buildCost(d);
  const m = Math.pow(lvl + 1, 1.35);
  return {
    gold: Math.round(c.gold * m * 0.8 + 50 * lvl),
    elixir: Math.round(c.elixir * m * 0.8 + 40 * lvl),
  };
}

export function armyCapOf(list: readonly PlacedBuilding[]): number {
  const barracks = list.filter((x) => x.def === "barracks").length;
  const camps = list.filter((x) => x.def === "camp").length;
  return 8 + 6 * barracks + 4 * camps;
}

export function resourceCapOf(halls: { hv: number; bb: number; cc: number }): number {
  return 4000 + 3000 * halls.hv + 2000 * halls.bb + 2000 * halls.cc;
}

export function hallLevelOf(layouts: Record<string, LayoutState>, mode: VillageMode): number {
  const hallId = HALL_IDS[mode];
  let best = 0;
  for (const key of Object.keys(layouts)) {
    if (!key.startsWith(mode === "cc" ? "cc-" : `${mode}-`)) continue;
    for (const b of layouts[key]?.buildings ?? []) {
      if (b.def === hallId) best = Math.max(best, b.lvl || 1);
    }
  }
  return best;
}

/* ------------------------------ confidence ------------------------------- */

export interface BattleLogEntry {
  key: string;
  result: "win" | "loss";
  defenseWin: boolean;
  dest: number;
  stars?: number;
}

export function battleConfidence(battles: readonly BattleLogEntry[], key: string): number {
  const bt = battles.filter((b) => b.key === key);
  if (!bt.length) return 0;
  const wins = bt.filter((b) => b.result === "win" || b.defenseWin === true).length;
  const avgD = bt.reduce((sum, b) => sum + (Number(b.dest) || 0), 0) / bt.length;
  return clamp(Math.round(bt.length * 10 + (wins / bt.length) * 45 + (100 - avgD) * 0.35), 0, 100);
}

export function battleStatus(battles: readonly BattleLogEntry[], key: string): "verified" | "predicted" {
  const n = battles.filter((b) => b.key === key).length;
  return n >= 3 && battleConfidence(battles, key) >= 70 ? "verified" : "predicted";
}

/* ------------------------------- hinting --------------------------------- */

export function weakestRingCell(
  buildings: readonly PlacedBuilding[],
  mode: VillageMode,
): { x: number; y: number } | null {
  const { w: W, h: H } = GRID[mode];
  const analysis = analyze(buildings, mode, 1, "peak", DEFAULT_WEIGHTS.hvWar);
  let best: { x: number; y: number; score: number } | null = null;
  const occupied = (x: number, y: number): boolean =>
    buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (!ringCell(x, y, W, H) || occupied(x, y)) continue;
      const score = (analysis.ground[y * W + x] ?? 0) + (analysis.air[y * W + x] ?? 0);
      if (!best || score < best.score) best = { x, y, score };
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}
