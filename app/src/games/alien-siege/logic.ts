/*
 * Pure Alien Siege rules: definitions, map generation, pathfinding, economy,
 * combat simulation, waves and missions, ported from Gaming/alien-siege.js.
 * No Phaser, no DOM: shared by the play session, the Phaser scene, the
 * campaign validator and unit tests.
 *
 * The legacy game is an RTS + tower-defense hybrid on a 64 x 44 tile map.
 * This port keeps the legacy tuning tables and simulation order; only the
 * cosmetic canvas/particle layer and the network snapshot layer were dropped.
 */

/* ------------------------------- primitives ------------------------------ */

export type RandomFn = () => number;

export interface Vec {
  x: number;
  y: number;
}

export type Domain = "l" | "s" | "a";
export type Faction = "h" | "a";
export type EntityKind = "u" | "b";
export type ResourceKey = "e" | "m" | "c" | "f" | "b" | "d";
export type Resources = Record<ResourceKey, number>;
export type Cost = Partial<Record<ResourceKey, number>>;
export type DifficultyKey = "easy" | "normal" | "hard" | "nightmare";
export type MissionKey = "survive" | "hive" | "queen" | "boss" | "capture" | "naval" | "airbase";
export type WaveKind = "ground" | "naval" | "air" | "multi" | "swarm" | "elite" | "random" | "boss";
export type FirstTurn = "player" | "alien";
export type BaseMode = "shared" | "separate";

export const TS = 32;
export const MW = 64;
export const MH = 44;
export const N = MW * MH;
export const STEP = 1 / 30;
export const BR = 11;

export const RESOURCE_KEYS: readonly ResourceKey[] = ["e", "m", "c", "f", "b", "d"];
export const RESOURCE_LABEL: Record<ResourceKey, string> = {
  e: "Energy",
  m: "Metal",
  c: "Credits",
  f: "Fuel",
  b: "Bio",
  d: "Data",
};
export const RESOURCE_COLOR: Record<ResourceKey, string> = {
  e: "#facc15",
  m: "#94a3b8",
  c: "#4ade80",
  f: "#fb923c",
  b: "#c084fc",
  d: "#38bdf8",
};

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export function mulberry(seed: number): RandomFn {
  let a = seed | 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pickR = <T>(rng: RandomFn, list: readonly T[]): T => list[(rng() * list.length) | 0]!;
const shuffleR = <T>(rng: RandomFn, list: readonly T[]): T[] => {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = (rng() * (i + 1)) | 0;
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
};

export const cellAt = (x: number, y: number): number =>
  clamp((y / TS) | 0, 0, MH - 1) * MW + clamp((x / TS) | 0, 0, MW - 1);
export const cxOf = (i: number): number => ((i % MW) + 0.5) * TS;
export const cyOf = (i: number): number => (((i / MW) | 0) + 0.5) * TS;

/* ------------------------------ definitions ------------------------------ */

export interface EntityDef {
  id: string;
  k: EntityKind;
  tm: Faction;
  n: string;
  d: Domain;
  cl: string;
  hp: number;
  /** Speed for units; splash radius when set on weapons (legacy shares the name). */
  sp: number;
  r: number;
  dmg: number;
  cd: number;
  c: Cost;
  t: number;
  tg: string;
  z: number;
  g?: string;
  sz?: number;
  pr?: string[];
  inc?: Cost;
  up?: number;
  coast?: number;
  chain?: number;
  en?: number;
  vh?: number;
  cap?: number;
  heal?: number;
  rep?: number;
  rep2?: number;
  ar?: number;
  st?: number;
  ab?: string;
  rq?: [string, number];
  th?: number;
  tr?: number;
  slow?: [number, number];
  poi?: [number, number];
  sw?: number;
  aura?: [number, number];
  boss?: number;
  spw?: [string, number, number];
  slam?: [number, number];
  scout?: number;
}

export const DEFS: Record<string, EntityDef> = {};

type UnitRow = readonly [
  string,
  Domain,
  string,
  number,
  number,
  number,
  number,
  number,
  Cost,
  number,
  Partial<EntityDef>?,
];

function defU(tm: Faction, rows: Record<string, UnitRow>): void {
  for (const id in rows) {
    const [n, d, cl, hp, sp, r, dmg, cd, c, t, x] = rows[id]!;
    DEFS[id] = {
      id,
      k: "u",
      tm,
      n,
      d,
      cl,
      hp,
      sp,
      r,
      dmg,
      cd,
      c,
      t,
      tg: "ls",
      z: clamp(5 + Math.sqrt(hp) * 0.5, 6, 40),
      ...(x ?? {}),
    };
  }
}

function defB(id: string, n: string, g: string, sz: number, hp: number, c: Cost, t: number, x: Partial<EntityDef> = {}): void {
  DEFS[id] = {
    id,
    k: "b",
    tm: "h",
    n,
    g,
    sz,
    hp,
    c,
    t,
    d: "l",
    z: (sz * TS) / 2,
    r: 0,
    dmg: 0,
    cd: 1,
    tg: "ls",
    cl: "",
    sp: 0,
    ...x,
  };
}

// [name, domain(l/s/a), research class, hp, speed, range, dmg, cooldown, cost, build time, extras]
defU("h", {
  inf: ["Infantry", "l", "inf", 60, 70, 120, 6, 0.5, { c: 50 }, 5, { tg: "lsa" }],
  hv: ["Heavy Soldier", "l", "inf", 150, 55, 130, 14, 0.7, { m: 30, c: 90 }, 8, { tg: "lsa" }],
  sn: ["Sniper", "l", "inf", 50, 60, 270, 38, 1.6, { m: 20, c: 110 }, 9, { tg: "lsa", rq: ["inf", 1] }],
  md: ["Medic", "l", "inf", 55, 75, 0, 0, 1, { c: 70 }, 6, { heal: 14 }],
  en: ["Engineer", "l", "inf", 60, 70, 0, 0, 1, { c: 60 }, 6, { rep: 22 }],
  tk: ["Tank", "l", "veh", 320, 62, 190, 30, 1.1, { m: 120, c: 100, f: 20 }, 12, { sp: 26, ar: 1 }],
  apc: ["APC", "l", "veh", 260, 90, 110, 7, 0.3, { m: 90, c: 80, f: 15 }, 9, { cap: 4 }],
  art: ["Artillery", "l", "veh", 120, 36, 390, 55, 3, { m: 140, c: 140, f: 30 }, 14, { sp: 50, tg: "l", rq: ["veh", 1] }],
  pb: ["Patrol Boat", "s", "nav", 140, 125, 150, 8, 0.4, { m: 50, c: 60, f: 15 }, 8, { tg: "lsa" }],
  fr: ["Frigate", "s", "nav", 300, 95, 230, 18, 0.9, { m: 100, c: 120, f: 25 }, 12, { tg: "lsa" }],
  ds: ["Destroyer", "s", "nav", 520, 80, 290, 40, 1.3, { m: 180, c: 200, f: 40 }, 16, { sp: 30, rq: ["nav", 1] }],
  sm: ["Submarine", "s", "nav", 240, 100, 210, 45, 1.6, { m: 150, c: 160, f: 30 }, 14, { st: 1, rq: ["nav", 1] }],
  cv: ["Aircraft Carrier", "s", "nav", 1100, 50, 330, 30, 1.2, { m: 400, c: 500, f: 100 }, 30, { tg: "lsa", sp: 30, rq: ["nav", 2], ab: "launch" }],
  fj: ["Fighter Jet", "a", "air", 150, 230, 190, 14, 0.3, { m: 80, c: 120, f: 30 }, 10, { tg: "lsa" }],
  bm: ["Bomber", "a", "air", 220, 165, 30, 95, 2.5, { m: 140, c: 180, f: 50 }, 14, { sp: 75, tg: "l", rq: ["air", 1] }],
  ah: ["Attack Helicopter", "a", "air", 200, 140, 170, 20, 0.6, { m: 110, c: 140, f: 35 }, 12, { tg: "lsa" }],
  th: ["Transport Helicopter", "a", "air", 160, 150, 0, 0, 1, { m: 90, c: 110, f: 30 }, 10, { cap: 6 }],
  gs: ["Gunship", "a", "air", 480, 100, 210, 28, 0.35, { m: 220, c: 260, f: 60 }, 20, { tg: "lsa", sp: 28, rq: ["air", 2] }],
  cr: ["Combat Robot", "l", "rob", 220, 78, 150, 16, 0.45, { m: 90, c: 100, b: 1 }, 10, { tg: "lsa", rq: ["rob", 1] }],
  mc: ["Mech", "l", "rob", 640, 56, 210, 38, 0.9, { m: 220, c: 240, f: 30, b: 3 }, 18, { tg: "lsa", sp: 24, rq: ["rob", 2], ab: "stomp" }],
  at: ["Autonomous Tank", "l", "rob", 380, 72, 200, 30, 1, { m: 160, c: 150, f: 20, b: 2 }, 14, { ar: 1, sp: 20, rq: ["ai", 1] }],
  rr: ["Repair Robot", "l", "rob", 140, 85, 0, 0, 1, { m: 60, c: 80 }, 8, { rep2: 22, rq: ["rob", 1] }],
  adu: ["AI Defense Unit", "l", "rob", 320, 30, 250, 22, 0.35, { m: 180, c: 200, e: 40, b: 2 }, 16, { tg: "lsa", rq: ["ai", 1], ab: "deploy" }],
  ucv: ["Unmanned Combat Vessel", "s", "rob", 380, 112, 260, 24, 0.7, { m: 150, c: 160, f: 30, b: 2 }, 14, { tg: "lsa", rq: ["ai", 1] }],
  asm: ["Autonomous Submarine", "s", "rob", 300, 110, 230, 50, 1.4, { m: 180, c: 190, f: 30, b: 2 }, 16, { st: 1, rq: ["ai", 1] }],
  cd: ["Combat Drone", "a", "rob", 90, 200, 150, 10, 0.3, { m: 50, c: 70, f: 10, b: 1 }, 7, { tg: "lsa", rq: ["rob", 1] }],
  rd: ["Recon Drone", "a", "rob", 60, 260, 0, 0, 1, { m: 30, c: 50, f: 10 }, 6, { scout: 1, rq: ["rob", 1] }],
  afd: ["AI Fighter Drone", "a", "rob", 130, 245, 200, 16, 0.25, { m: 100, c: 130, f: 25, b: 2 }, 10, { tg: "lsa", rq: ["ai", 1] }],
  bd: ["Bomber Drone", "a", "rob", 180, 170, 30, 75, 2.2, { m: 130, c: 150, f: 30, b: 2 }, 12, { sp: 65, tg: "l", rq: ["ai", 1] }],
});

// Alien rows: th = threat budget, tr = first wave it may appear in.
defU("a", {
  wa: ["Worker Ant", "l", "", 30, 72, 18, 4, 0.8, {}, 0, { th: 1, tr: 1, tg: "l" }],
  wr: ["Warrior Ant", "l", "", 75, 82, 20, 8, 0.6, {}, 0, { th: 2, tr: 1, tg: "l" }],
  sk: ["Spider Stalker", "l", "", 110, 112, 140, 10, 0.8, {}, 0, { th: 3, tr: 2, tg: "lsa", slow: [0.45, 3] }],
  cp: ["Centipede", "l", "", 200, 92, 24, 14, 0.4, {}, 0, { th: 4, tr: 3, tg: "l" }],
  bt: ["Beetle Tank", "l", "", 420, 46, 120, 18, 1.4, {}, 0, { th: 7, tr: 3, ar: 1, sp: 22 }],
  sb: ["Scorpion Brute", "l", "", 290, 66, 42, 32, 1, {}, 0, { th: 6, tr: 4, sp: 26, tg: "l", poi: [6, 4] }],
  aq: ["Aquatic Insectoid", "s", "", 90, 86, 100, 9, 0.8, {}, 0, { th: 3, tr: 3 }],
  sc: ["Sea Crawler", "s", "", 230, 70, 150, 16, 0.9, {}, 0, { th: 5, tr: 4 }],
  lv: ["Leviathan", "s", "", 1300, 50, 330, 55, 2, {}, 0, { th: 22, tr: 7, sp: 50 }],
  ws: ["Wasp Swarm", "a", "", 25, 170, 18, 3, 0.4, {}, 0, { th: 1, tr: 2, tg: "lsa", sw: 4 }],
  fm: ["Flying Mantis", "a", "", 90, 150, 22, 14, 0.6, {}, 0, { th: 3, tr: 3, tg: "lsa" }],
  hn: ["Hornet", "a", "", 150, 190, 125, 10, 0.5, {}, 0, { th: 4, tr: 4, tg: "lsa", poi: [3, 4] }],
  gm: ["Giant Moth", "a", "", 330, 90, 160, 9, 1, {}, 0, { th: 8, tr: 6, tg: "lsa", sp: 42, aura: [8, 130] }],
  qa: ["Queen Alien", "l", "", 3500, 34, 170, 30, 1, {}, 0, { boss: 1, tg: "lsa", spw: ["wr", 7, 6], aura: [6, 170] }],
  cb: ["Colossal Beetle", "l", "", 6500, 30, 100, 80, 1.8, {}, 0, { boss: 1, ar: 1, sp: 60, tg: "l", slam: [110, 6] }],
  ho: ["Hive Overlord", "a", "", 4800, 44, 230, 40, 1.2, {}, 0, { boss: 1, tg: "lsa", sp: 50, spw: ["ws", 6, 8] }],
});

defB("hq", "HQ", "HQ", 3, 2400, {}, 0, { pr: ["en", "inf"], inc: { c: 4, e: 2, d: 0.1 } });
defB("pg", "Power Generator", "PG", 2, 420, { m: 80, c: 60 }, 10, { inc: { e: 6 } });
defB("rf", "Resource Factory", "RF", 3, 650, { m: 60, c: 150 }, 14, { inc: { m: 2.5, c: 3.5, f: 0.8 } });
defB("bk", "Barracks", "BK", 3, 700, { m: 80, c: 120 }, 12, { pr: ["inf", "hv", "sn", "md", "en"] });
defB("vf", "Vehicle Factory", "VF", 3, 900, { m: 200, c: 200 }, 18, {
  up: 0.5,
  pr: ["tk", "apc", "art", "cr", "mc", "at", "rr", "adu"],
});
defB("ab", "Airbase", "AB", 4, 850, { m: 300, c: 300, f: 40 }, 22, {
  up: 0.8,
  pr: ["fj", "bm", "ah", "th", "gs", "cd", "rd", "afd", "bd"],
});
defB("ns", "Naval Shipyard", "NS", 3, 950, { m: 300, c: 300 }, 22, {
  up: 0.8,
  pr: ["pb", "fr", "ds", "sm", "cv", "ucv", "asm"],
  coast: 2,
});
defB("rs", "Radar Station", "RD", 2, 360, { m: 120, c: 150, e: 30 }, 12, { up: 0.4, inc: { d: 0.15 } });
defB("rl", "Research Lab", "RL", 3, 620, { m: 150, c: 250, e: 40 }, 16, { up: 0.6, inc: { d: 0.8 } });
defB("mg", "Machine Gun Turret", "MG", 1, 230, { m: 60, c: 40 }, 6, { r: 160, dmg: 5, cd: 0.15, tg: "lsa" });
defB("lt", "Laser Turret", "LT", 1, 260, { m: 100, c: 120, e: 30 }, 8, { r: 210, dmg: 13, cd: 0.3, tg: "lsa", en: 0.5 });
defB("ms", "Missile Turret", "MT", 1, 240, { m: 140, c: 140 }, 9, { r: 300, dmg: 46, cd: 1.4, sp: 34, tg: "lsa" });
defB("ts", "Tesla Tower", "TT", 1, 260, { m: 120, c: 200, e: 40 }, 10, { r: 155, dmg: 28, cd: 1, chain: 3, tg: "lsa", en: 0.8 });
defB("aat", "Anti-Air Turret", "AA", 1, 200, { m: 100, c: 100 }, 8, { r: 290, dmg: 22, cd: 0.35, tg: "a" });
defB("att", "Anti-Tank Turret", "AT", 1, 300, { m: 120, c: 140 }, 9, { r: 250, dmg: 80, cd: 1.8, tg: "l", vh: 2.2 });
defB("nd", "Naval Defense Turret", "ND", 1, 280, { m: 130, c: 150 }, 9, { r: 310, dmg: 36, cd: 0.9, tg: "s", coast: 4 });
defB("cc", "Coastal Defense Cannon", "CC", 2, 400, { m: 220, c: 260 }, 14, { r: 430, dmg: 95, cd: 2.4, sp: 44, tg: "ls", coast: 4 });
defB("bu", "Bunker", "BU", 2, 650, { m: 90, c: 70 }, 9, { r: 150, dmg: 9, cd: 0.25, tg: "lsa", cap: 4 });
defB("wl", "Wall", "", 1, 450, { m: 12 }, 2, {});

DEFS.hive = {
  id: "hive",
  k: "b",
  tm: "a",
  n: "Alien Hive",
  g: "",
  sz: 3,
  hp: 3200,
  z: 48,
  d: "l",
  r: 0,
  dmg: 0,
  cd: 1,
  tg: "",
  c: {},
  t: 0,
  cl: "",
  sp: 0,
  spw: ["wr", 12, 8],
};

export const BUILD_IDS: readonly string[] = ["pg", "rf", "bk", "vf", "ab", "ns", "rs", "rl"];
export const DEFENSE_IDS: readonly string[] = ["mg", "lt", "ms", "ts", "aat", "att", "nd", "cc", "bu", "wl"];
export const UNIT_IDS: readonly string[] = Object.keys(DEFS).filter((id) => DEFS[id]!.k === "u" && DEFS[id]!.tm === "h");

export interface ResearchDef {
  name: string;
  desc: string;
}

export const RESEARCH: Record<string, ResearchDef> = {
  inf: { name: "Infantry Research", desc: "Infantry +12% HP & damage per level. Lv1: Sniper." },
  veh: { name: "Vehicle Technology", desc: "Vehicles +12% per level. Lv1: Artillery." },
  nav: { name: "Naval Technology", desc: "Ships +12% per level. Lv1: Destroyer, Submarine. Lv2: Carrier." },
  air: { name: "Aircraft Technology", desc: "Aircraft +12% per level. Lv1: Bomber. Lv2: Gunship." },
  rob: { name: "Robot Upgrade", desc: "Robots +12% per level. Lv1: Combat Robot, Repair Robot, Combat/Recon Drone. Lv2: Mech." },
  wpn: { name: "Weapon Research", desc: "All weapons & turrets +10% damage per level." },
  arm: { name: "Armor Upgrade", desc: "All units & buildings take 8% less damage per level." },
  ai: { name: "AI Technology", desc: "Lv1: unit AI + AI Command (auto-defend). Lv2: turrets fire faster." },
  bio: { name: "Alien Biology Research", desc: "+10% damage to aliens per level. Lv3: more Bio drops." },
};

export const RESEARCH_KEYS: readonly string[] = Object.keys(RESEARCH);

const RESEARCH_PREREQ: Record<string, Record<number, [string, number]>> = {
  nav: { 2: ["veh", 1] },
  air: { 2: ["wpn", 1] },
  rob: { 2: ["veh", 1] },
  ai: { 2: ["rob", 1], 3: ["rob", 2] },
  bio: { 3: ["wpn", 2] },
};

export const FUEL: Record<string, number> = { veh: 0.015, nav: 0.015, air: 0.025, rob: 0.01 };

export interface PowerDef {
  name: string;
  cd: number;
  cost: Cost;
  target?: boolean;
  desc: string;
}

export const POWERS: Record<string, PowerDef> = {
  air: { name: "Airstrike", cd: 90, cost: { c: 300, e: 40 }, target: true, desc: "Bomb run over the target area (ground & sea)." },
  orb: { name: "Orbital Laser", cd: 120, cost: { c: 250, e: 80, d: 20 }, target: true, desc: "5 seconds of orbital beam hitting every alien, air included." },
  stasis: { name: "Stasis Field", cd: 100, cost: { e: 60, d: 15 }, target: true, desc: "Slows aliens in the area for 8 seconds." },
  drop: { name: "Supply Drop", cd: 150, cost: {}, desc: "Delivers Metal, Credits, Fuel & Energy." },
  rep: { name: "Repair Wave", cd: 80, cost: { e: 30 }, desc: "Restores 35% HP to every unit and building." },
};

export const POWER_KEYS: readonly string[] = Object.keys(POWERS);

export const CHAT_LINES: readonly string[] = [
  "Hold this position!",
  "Need air defense!",
  "Attack now!",
  "Need resources!",
  "Fall back to base!",
];

export const PRIORITIES: readonly string[] = ["Nearest", "Strongest", "Weakest", "Air first"];

export const upgradable = (d: EntityDef): boolean =>
  d.k === "b" && d.tm === "h" && d.id !== "wl" && Boolean(d.dmg || d.inc || d.pr);

export const upCost = (d: EntityDef, lv: number): Cost => {
  const m = lv + 1;
  const b = d.id === "hq" ? { m: 150, c: 200 } : d.c;
  const out: Cost = {};
  for (const key of ["m", "c"] as const) {
    out[key] = Math.round(((b[key] ?? 0) * 0.8 + (key === "c" ? 50 : 0)) * m);
  }
  return out;
};

export const rankOf = (e: Entity): number =>
  e.rk !== undefined ? e.rk : (e.vk ?? 0) >= 15 ? 3 : (e.vk ?? 0) >= 8 ? 2 : (e.vk ?? 0) >= 3 ? 1 : 0;

export const researchCost = (c: string, level: number): Cost => ({
  c: 120 + 130 * level,
  d: 8 + 10 * level,
  ...(["rob", "ai", "bio"].includes(c) ? { b: level } : {}),
});

export const researchTime = (level: number): number => 18 + 14 * level;

export interface DifficultyDef {
  name: string;
  w: number;
  h: number;
  d: number;
  s: number;
  i: number;
  tot: number;
  bw: number;
  hv: number;
}

export const DIFFICULTY: Record<DifficultyKey, DifficultyDef> = {
  easy: { name: "Easy", w: 0.7, h: 0.8, d: 0.75, s: 1.5, i: 1.2, tot: 8, bw: 6, hv: 1 },
  normal: { name: "Normal", w: 1, h: 1, d: 1, s: 1, i: 1, tot: 10, bw: 7, hv: 1 },
  hard: { name: "Hard", w: 1.35, h: 1.2, d: 1.2, s: 0.8, i: 0.9, tot: 12, bw: 8, hv: 2 },
  nightmare: { name: "Nightmare", w: 1.8, h: 1.45, d: 1.4, s: 0.6, i: 0.8, tot: 15, bw: 9, hv: 2 },
};

export const MISSIONS: Record<MissionKey, string> = {
  survive: "Defend HQ - Survive Waves",
  hive: "Destroy Alien Hive",
  queen: "Destroy Alien Queen",
  boss: "Eliminate Alien Boss",
  capture: "Capture Strategic Locations",
  naval: "Protect Naval Base",
  airbase: "Protect Airbase",
};

export const WAVE_KINDS: Record<WaveKind, string> = {
  ground: "Ground Wave",
  naval: "Naval Invasion",
  air: "Air Assault",
  multi: "Multi-Directional Attack",
  random: "Random Attack",
  elite: "Elite Wave",
  swarm: "Swarm Wave",
  boss: "Boss Wave",
};

const DIRS = ["East", "Southeast", "South", "Southwest", "West", "Northwest", "North", "Northeast"];
export const dirName = (dx: number, dy: number): string =>
  DIRS[(((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8)]!;

/* -------------------------------- campaign ------------------------------- */

/** One campaign tuning entry (handcrafted or generated endless). */
export interface AlienSiegeLevel {
  id: number;
  name: string;
  mission: MissionKey;
  diff: DifficultyKey;
  first: FirstTurn;
  seed: number;
  tot: number;
  bw: number;
  hv: number;
  resMul: number;
  waveMul: number;
  hpMul: number;
  dmgMul: number;
  intervalMul: number;
  boss: string;
  waves: WaveKind[];
  endless?: boolean;
}

export function clampLevel(n: number): number {
  return Math.max(1, Math.floor(Number(n) || 1));
}

/**
 * Deterministic endless generator for 101+, ported from the legacy
 * `generateCampaignLevel`. The legacy formula is fully seed-stable.
 */
export function generateCampaignLevel(num: number): AlienSiegeLevel {
  const n = clampLevel(num);
  const i = n - 100;
  const missionSet: readonly MissionKey[] = ["survive", "hive", "queen", "boss", "capture", "naval", "airbase"];
  const mission = missionSet[(i + ((i / 7) | 0)) % 7]!;
  const diff: DifficultyKey = i < 30 ? "hard" : "nightmare";
  const first: FirstTurn = i % 4 === 0 ? "alien" : "player";
  const tot = Math.min(24, 14 + ((i / 5) | 0) + (i % 3));
  const hv = mission === "hive" ? 2 : mission === "queen" ? 1 : 0;
  const boss = ["qa", "ho", "cb"][i % 3]!;
  const resMul = Math.max(0.45, Number((0.72 - i * 0.003).toFixed(2)));
  const waveMul = Math.min(3.2, Number((1.75 + i * 0.012).toFixed(2)));
  const hpMul = Math.min(2.8, Number((1.5 + i * 0.01).toFixed(2)));
  const dmgMul = Math.min(2.4, Number((1.4 + i * 0.008).toFixed(2)));
  const intervalMul = Math.max(0.55, Number((0.76 - i * 0.002).toFixed(2)));
  const pool: readonly WaveKind[] = ["elite", "swarm", "multi", "air", "naval", "random", "ground", "elite", "swarm", "boss"];
  const waves: WaveKind[] = [];
  for (let k = 0; k < tot; k += 1) {
    if (mission === "boss" && k === tot - 1) waves.push("boss");
    else waves.push(pool[(k * 3 + i * 7) % pool.length]!);
  }
  const seed = (n * 1103515245 + 12345) >>> 0;
  return {
    id: n,
    name: `Endless Siege ${i}`,
    mission,
    diff,
    first,
    seed,
    tot,
    bw: mission === "boss" ? tot : 0,
    hv,
    resMul,
    waveMul,
    hpMul,
    dmgMul,
    intervalMul,
    boss,
    waves,
    endless: true,
  };
}

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: AlienSiegeLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!(level.mission in MISSIONS)) problems.push(`Unknown mission "${level.mission}".`);
  if (!(level.diff in DIFFICULTY)) problems.push(`Unknown difficulty "${level.diff}".`);
  if (level.first !== "player" && level.first !== "alien") problems.push(`First turn must be player or alien.`);
  if (!Number.isFinite(level.seed) || level.seed < 0 || level.seed > 0xffffffff) problems.push(`Seed ${level.seed} is out of range.`);
  if (!Number.isInteger(level.tot) || level.tot < 1 || level.tot > 40) problems.push(`Wave count ${level.tot} must be 1-40.`);
  if (!Number.isInteger(level.bw) || level.bw < 0 || level.bw > level.tot) problems.push(`Boss wave ${level.bw} must be 0-total.`);
  if (!Number.isInteger(level.hv) || level.hv < 0 || level.hv > 3) problems.push(`Hive count ${level.hv} must be 0-3.`);
  for (const [key, value, min, max] of [
    ["resource", level.resMul, 0.3, 3],
    ["wave", level.waveMul, 0.3, 5],
    ["hp", level.hpMul, 0.3, 5],
    ["damage", level.dmgMul, 0.3, 5],
    ["interval", level.intervalMul, 0.3, 3],
  ] as const) {
    if (!Number.isFinite(value) || value < min || value > max) problems.push(`${key} multiplier ${value} is out of range.`);
  }
  const boss = DEFS[level.boss];
  if (!boss || boss.k !== "u" || boss.tm !== "a") problems.push(`Boss "${level.boss}" is not an alien unit.`);
  if (!Array.isArray(level.waves) || level.waves.length !== level.tot) {
    problems.push(`Level has ${level.waves?.length ?? 0} wave entries for ${level.tot} waves.`);
  } else if (level.waves.some((kind) => !(kind in WAVE_KINDS))) {
    problems.push("Level waves contain an unknown wave kind.");
  }
  return problems;
}

/**
 * A level is solvable when it is valid and its seeded map satisfies the
 * legacy generator's own guarantees: reachable base, land, coast, hive and
 * capture points, plus the naval/air spots the mission needs.
 */
export function isLevelSolvable(level: AlienSiegeLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  const map = generateMap(level.seed);
  if (!map) return false;
  if (!map.hq.length || !map.land.length || !map.sea.length) return false;
  if (level.mission === "naval" && !map.spotNs) return false;
  if (level.mission === "airbase" && !map.spotAb) return false;
  if (level.mission === "capture" && map.cap.length === 0) return false;
  if (level.mission === "hive" || level.mission === "queen") {
    if (map.hive.length === 0) return false;
  }
  return true;
}

/* ----------------------------------- map --------------------------------- */

export interface ResourceNode extends Vec {
  k: "m" | "f";
}

export interface AlienMap {
  t: Uint8Array;
  hq: Vec[];
  land: Vec[];
  sea: Vec[];
  hive: Vec[];
  cap: Vec[];
  node: ResourceNode[];
  flip: [boolean, boolean];
  tries: number;
  spotNs: Vec | null;
  spotAb: Vec | null;
}

const bfsLand = (t: Uint8Array, start: Vec): Uint8Array => {
  const seen = new Uint8Array(N);
  const queue: number[] = [start.y * MW + start.x];
  seen[queue[0]!] = 1;
  const ok = (i: number): boolean => t[i] === 0;
  for (let head = 0; head < queue.length; head += 1) {
    const c = queue[head]!;
    const x = c % MW;
    const y = (c / MW) | 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const ni = ny * MW + nx;
        if (seen[ni] || !ok(ni)) continue;
        if (dx && dy && (!ok(y * MW + nx) || !ok(ny * MW + x))) continue;
        seen[ni] = 1;
        queue.push(ni);
      }
    }
  }
  return seen;
};

/** Multi-source BFS distance (in tiles) to the nearest water cell. */
export function coastMap(t: Uint8Array): Int16Array {
  const dist = new Int16Array(N).fill(999);
  const queue: number[] = [];
  for (let i = 0; i < N; i += 1) {
    if (t[i] === 1) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const c = queue[head]!;
    const x = c % MW;
    const y = (c / MW) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const ni = ny * MW + nx;
      if (dist[ni]! > dist[c]! + 1) {
        dist[ni] = dist[c]! + 1;
        queue.push(ni);
      }
    }
  }
  return dist;
}

/**
 * Generates the seeded battlefield exactly like the legacy `genMap`: retry
 * with derived seeds until a map passes the reachability guarantees.
 */
export function generateMap(seed: number): AlienMap | null {
  for (let tr = 1; tr <= 40; tr += 1) {
    const map = tryMap(mulberry(((seed >>> 0) + tr * 7919) >>> 0), tr === 40, tr);
    if (map) return map;
  }
  return null;
}

function tryMap(R: RandomFn, plain: boolean, tries: number): AlienMap | null {
  const ri = (a: number, b: number): number => a + Math.floor(R() * (b - a + 1));
  const t = new Uint8Array(N);
  const shore = 33 + R() * 3;
  const amp = 1.2 + R() * 2.2;
  const ph = R() * 6.3;
  const fq = 0.12 + R() * 0.16;
  for (let x = 0; x < MW; x += 1) {
    const sy = Math.ceil(shore + amp * Math.sin(x * fq + ph) + (R() - 0.5) * 0.7);
    for (let y = sy; y < MH; y += 1) t[y * MW + x] = 1;
  }
  const hq: Vec[] = [{ x: ri(10, 18), y: ri(21, 25) }];
  hq.push({ x: hq[0]!.x + ri(13, 16), y: hq[0]!.y + ri(-3, 3) });
  const pts = {
    land: [{ x: ri(16, 48), y: 1 }, { x: MW - 2, y: ri(4, 24) }, { x: 1, y: ri(2, 9) }],
    sea: [{ x: ri(46, 60), y: MH - 3 }, { x: ri(3, 16), y: MH - 3 }],
    hive: [{ x: ri(47, 56), y: ri(5, 12) }, { x: ri(30, 40), y: ri(3, 7) }],
    cap: [{ x: ri(22, 32), y: ri(8, 15) }, { x: ri(36, 46), y: ri(18, 26) }, { x: ri(25, 34), y: ri(26, 29) }],
    node: [] as ResourceNode[],
  };
  for (const c of hq.slice(0, 2)) {
    const nm = c === hq[0] ? 4 : 2;
    const nf = c === hq[0] ? 2 : 1;
    for (let i = 0; i < nm + nf; i += 1) {
      for (let k = 0; k < 30; k += 1) {
        const a = R() * 6.283;
        const distance = i < nm ? 5 + R() * 4 : 7 + R() * 5;
        const x = Math.round(c.x + Math.cos(a) * distance);
        const y = Math.round(c.y + Math.sin(a) * distance);
        if (x > 2 && x < MW - 3 && y > 2 && y < 30 && t[y * MW + x] === 0) {
          pts.node.push({ k: i < nm ? "m" : "f", x, y });
          break;
        }
      }
    }
  }
  if (!plain) {
    const keys: Vec[] = [...hq, ...pts.land, ...pts.hive, ...pts.cap, ...pts.node];
    const rockCount = ri(14, 22);
    for (let i = 0; i < rockCount; i += 1) {
      const cx = ri(2, MW - 3);
      const cy = ri(2, 29);
      const radius = 1 + R() * 1.6;
      if (
        hq.some((p) => Math.hypot(p.x - cx, p.y - cy) < 8) ||
        keys.some((p) => Math.hypot(p.x - cx, p.y - cy) < 4)
      ) {
        continue;
      }
      for (let y = Math.floor(cy - radius); y <= cy + radius; y += 1) {
        for (let x = Math.floor(cx - radius); x <= cx + radius; x += 1) {
          if (x >= 0 && y >= 0 && x < MW && y < MH && Math.hypot(x - cx, y - cy) <= radius && t[y * MW + x] === 0) {
            t[y * MW + x] = 2;
          }
        }
      }
    }
  }
  const flipX = R() < 0.5;
  const flipY = R() < 0.5;
  const F = (p: Vec): Vec => ({ x: flipX ? MW - 1 - p.x : p.x, y: flipY ? MH - 1 - p.y : p.y });
  const t2 = new Uint8Array(N);
  for (let y = 0; y < MH; y += 1) {
    for (let x = 0; x < MW; x += 1) {
      t2[(flipY ? MH - 1 - y : y) * MW + (flipX ? MW - 1 - x : x)] = t[y * MW + x]!;
    }
  }
  const map: AlienMap = {
    t: t2,
    hq: hq.map(F),
    land: pts.land.map(F),
    sea: pts.sea.map(F),
    hive: pts.hive.map(F),
    cap: pts.cap.map(F),
    node: pts.node.map((p) => ({ ...F(p), k: p.k })),
    flip: [flipX, flipY],
    tries,
    spotNs: null,
    spotAb: null,
  };
  const reach = bfsLand(t2, map.hq[0]!);
  const rc = (p: Vec): boolean => reach[p.y * MW + p.x] === 1;
  map.land = map.land.filter(rc);
  map.sea = map.sea.filter((p) => t2[p.y * MW + p.x] === 1);
  if (
    !map.land.length ||
    !map.sea.length ||
    !map.hive.every(rc) ||
    !map.cap.every(rc) ||
    !map.hq.every(rc) ||
    map.node.filter(rc).length < 3
  ) {
    return null;
  }
  map.node = map.node.filter(rc);
  const near = (ox: number, oy: number, sz: number, coast: number): boolean => {
    for (let y = oy; y < oy + sz; y += 1) {
      for (let x = ox; x < ox + sz; x += 1) {
        if (x < 0 || y < 0 || x >= MW || y >= MH || t2[y * MW + x] !== 0) return false;
      }
    }
    if (!coast) return true;
    for (let y = oy - coast; y < oy + sz + coast; y += 1) {
      for (let x = ox - coast; x < ox + sz + coast; x += 1) {
        if (x >= 0 && y >= 0 && x < MW && y < MH && t2[y * MW + x] === 1) return true;
      }
    }
    return false;
  };
  const spot = (sz: number, coast: number): Vec | null => {
    let best: Vec | null = null;
    let bestDist = 1e9;
    const h = map.hq[0]!;
    for (let oy = h.y - 10; oy <= h.y + 10; oy += 1) {
      for (let ox = h.x - 10; ox <= h.x + 10; ox += 1) {
        if (ox <= h.x + 3 && ox + sz - 1 >= h.x - 3 && oy <= h.y + 3 && oy + sz - 1 >= h.y - 3) continue;
        const dist = Math.hypot(ox + sz / 2 - h.x, oy + sz / 2 - h.y);
        if (dist < bestDist && dist < 10 && near(ox, oy, sz, coast)) {
          bestDist = dist;
          best = { x: ox, y: oy };
        }
      }
    }
    return best;
  };
  map.spotNs = spot(3, 2);
  map.spotAb = spot(4, 0);
  if (!map.spotNs || !map.spotAb) return null;
  return map;
}

/* ------------------------------- pathfinding ------------------------------ */

const pathGS = new Float32Array(N);
const pathPrev = new Int32Array(N);
const pathSeen = new Uint32Array(N);
const pathClosed = new Uint32Array(N);
let pathGen = 0;
const heapF: number[] = [];
const heapI: number[] = [];

const heapPush = (f: number, i: number): void => {
  let k = heapF.length;
  heapF.push(f);
  heapI.push(i);
  while (k > 0) {
    const p = (k - 1) >> 1;
    if (heapF[p]! <= f) break;
    heapF[k] = heapF[p]!;
    heapI[k] = heapI[p]!;
    k = p;
  }
  heapF[k] = f;
  heapI[k] = i;
};

const heapPop = (): number => {
  const top = heapI[0]!;
  const lastF = heapF.pop()!;
  const lastI = heapI.pop()!;
  const n = heapF.length;
  if (n) {
    let k = 0;
    for (;;) {
      let child = 2 * k + 1;
      if (child >= n) break;
      if (child + 1 < n && heapF[child + 1]! < heapF[child]!) child += 1;
      if (heapF[child]! >= lastF) break;
      heapF[k] = heapF[child]!;
      heapI[k] = heapI[child]!;
      k = child;
    }
    heapF[k] = lastF;
    heapI[k] = lastI;
  }
  return top;
};

const walk = (S: GameState, dom: Domain, i: number, ign: boolean): boolean =>
  dom === "a" ? true : dom === "s" ? S.map.t[i] === 1 : S.map.t[i] === 0 && (ign || !S.occ[i]);

function nearestCell(S: GameState, dom: Domain, c: number, ign: boolean, maxRadius = 16): number {
  if (walk(S, dom, c, ign)) return c;
  const x0 = c % MW;
  const y0 = (c / MW) | 0;
  for (let radius = 1; radius <= maxRadius; radius += 1) {
    let best = -1;
    let bestDist = 1e9;
    for (let y = y0 - radius; y <= y0 + radius; y += 1) {
      for (let x = x0 - radius; x <= x0 + radius; x += 1) {
        if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) !== radius || x < 0 || y < 0 || x >= MW || y >= MH) continue;
        const i = y * MW + x;
        if (walk(S, dom, i, ign)) {
          const dd = (x - x0) ** 2 + (y - y0) ** 2;
          if (dd < bestDist) {
            bestDist = dd;
            best = i;
          }
        }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

export function findPath(S: GameState, dom: Domain, sx: number, sy: number, tx: number, ty: number, ign: boolean): Vec[] | null {
  const start = cellAt(sx, sy);
  const goal = nearestCell(S, dom, cellAt(tx, ty), ign);
  if (goal < 0) return null;
  if (start === goal) {
    return [walk(S, dom, cellAt(tx, ty), ign) ? { x: tx, y: ty } : { x: cxOf(goal), y: cyOf(goal) }];
  }
  pathGen += 1;
  heapF.length = 0;
  heapI.length = 0;
  pathGS[start] = 0;
  pathSeen[start] = pathGen;
  pathPrev[start] = -1;
  heapPush(0, start);
  const gx = goal % MW;
  const gy = (goal / MW) | 0;
  let guard = 0;
  while (heapF.length && guard++ < 5000) {
    const cur = heapPop();
    if (pathClosed[cur] === pathGen) continue;
    pathClosed[cur] = pathGen;
    if (cur === goal) break;
    const x = cur % MW;
    const y = (cur / MW) | 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const ni = ny * MW + nx;
        if (!walk(S, dom, ni, ign)) continue;
        if (dx && dy && (!walk(S, dom, y * MW + nx, ign) || !walk(S, dom, ny * MW + x, ign))) continue;
        const ng = pathGS[cur]! + (dx && dy ? 1.414 : 1);
        if (pathSeen[ni] !== pathGen || ng < pathGS[ni]!) {
          pathSeen[ni] = pathGen;
          pathGS[ni] = ng;
          pathPrev[ni] = cur;
          heapPush(ng + Math.hypot(gx - nx, gy - ny), ni);
        }
      }
    }
  }
  if (pathClosed[goal] !== pathGen) return null;
  const out: Vec[] = [];
  for (let c = goal; c !== -1 && c !== start; c = pathPrev[c]!) out.push({ x: cxOf(c), y: cyOf(c) });
  out.reverse();
  if (goal === cellAt(tx, ty) && out.length) out[out.length - 1] = { x: tx, y: ty };
  return out;
}

function los(S: GameState, dom: Domain, x0: number, y0: number, x1: number, y1: number, ign: boolean): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10);
  for (let i = 1; i <= n; i += 1) {
    if (!walk(S, dom, cellAt(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n), ign)) return false;
  }
  return true;
}

/* --------------------------------- entities ------------------------------- */

export interface Order {
  k: string;
  x?: number;
  y?: number;
  id?: number;
  ax?: number;
  ay?: number;
}

export interface QueueItem {
  t: string;
  left: number;
  total: number;
  pct?: number;
  lvl?: number;
}

export interface Entity {
  id: number;
  t: string;
  tm: Faction;
  k: EntityKind;
  o: number;
  x: number;
  y: number;
  hp: number;
  mh: number;
  a: number;
  cd: number;
  tt: number;
  rp: number;
  tg: number;
  ord: Order | null;
  path: Vec[] | null;
  prog: number;
  q: QueueItem[];
  lv: number;
  cargo: number[];
  gx?: number;
  gy?: number;
  inside?: number;
  dead?: boolean;
  el?: number;
  dm?: number;
  gt?: number;
  gl?: number;
  idl?: number;
  pur?: number;
  pt?: number;
  sg?: number;
  sp?: number;
  au?: number;
  sl2?: number;
  ac?: number;
  dep?: number;
  sc?: number;
  ra?: Vec | null;
  vk?: number;
  po?: { d: number; u: number };
  sl?: number;
  sf?: number;
  sm?: number;
  life?: number;
  tmp?: number;
  par?: number;
  qq?: number;
  nb?: Cost | null;
  rk?: number;
  pri?: number;
  cargoN?: number;
}

export interface FxEvent {
  k: "line" | "ring" | "boom" | "spark" | "text";
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  r?: number;
  c: string;
  ttl: number;
  text?: string;
}

export interface WavePlan {
  l: Vec[];
  s: Vec[];
  a: Vec[];
  dm: Domain | "";
  bt: string;
  u: string;
  m: Vec[];
}

export interface WaveState {
  n: number;
  timer: number;
  kind: WaveKind;
  lt: number;
  w: number;
  plan: WavePlan | null;
}

export interface MissionState {
  k: MissionKey;
  tot: number;
  fin: boolean;
  bw: number;
  boss: string;
  prot: string;
  bs: number;
}

export interface CapturePoint extends Vec {
  p: number;
  done: number;
}

export interface CheatFlags {
  inf?: boolean;
  inst?: boolean;
  god?: boolean;
  reveal?: boolean;
}

export interface AiCommands {
  def: number;
  rep: number;
  reb: number;
  foc: number;
}

export interface AlienSiegeConfig {
  seed: number;
  diff: DifficultyKey;
  mission: MissionKey;
  first: FirstTurn;
  coop: boolean;
  base: BaseMode;
  slots: [number, number];
  levelNum: number;
  levelDef: AlienSiegeLevel | null;
}

export interface GameState {
  cfg: AlienSiegeConfig;
  shared: boolean;
  t: number;
  tick: number;
  id: number;
  ents: Entity[];
  res: Resources[];
  rs: Record<string, number>[];
  rq: (QueueItem | null)[];
  wave: WaveState;
  ms: MissionState;
  over: "win" | "lose" | null;
  omsg: string;
  kills: number;
  cheats: CheatFlags;
  aic: AiCommands;
  caps: CapturePoint[];
  msg: { id: number; text: string };
  ua: number;
  score: number;
  cheated: number;
  pw: Record<string, number>[];
  ev: Array<{ k: "bomb" | "orb"; u: number; x: number; y: number; n?: number }>;
  pings: Array<Vec & { o: number; u: number }>;
  rb: Array<{ t: string; ox: number; oy: number; o: number }>;
  lostU: number;
  lostB: number;
  stars: number;
  early: number;
  levelNum: number;
  levelDef: AlienSiegeLevel | null;
  map: AlienMap;
  cdist: Int16Array;
  occ: Uint8Array;
  rng: RandomFn;
  pathBudget: number;
  fx: FxEvent[];
  byid: Map<number, Entity>;
  hum: Entity[];
  ali: Entity[];
  kids: Map<number, number>;
}

/* --------------------------------- state ---------------------------------- */

const RES_BASE: Resources = { e: 80, m: 400, c: 650, f: 80, b: 2, d: 0 };

const makeResources = (mul: number): Resources => {
  const out = {} as Resources;
  for (const key of RESOURCE_KEYS) out[key] = Math.round(RES_BASE[key] * mul);
  return out;
};

const lvl = (S: GameState, owner: number, c: string): number =>
  c ? (S.rs[S.shared ? 0 : owner] ?? {})[c] ?? 0 : 0;

const resIdx = (S: GameState, owner: number): number => (S.shared ? 0 : owner);

const afford = (S: GameState, R: Resources, cost: Cost): boolean => {
  if (S.cheats.inf) return true;
  for (const k in cost) {
    const key = k as ResourceKey;
    if (R[key] < (cost[key] ?? 0)) return false;
  }
  return true;
};

const spend = (S: GameState, R: Resources, cost: Cost): void => {
  if (!S.cheats.inf) for (const k in cost) R[k as ResourceKey] -= cost[k as ResourceKey] ?? 0;
};

const pushFx = (S: GameState, fx: FxEvent): void => {
  if (S.fx.length < 260) S.fx.push(fx);
};

const ringFx = (S: GameState, x: number, y: number, r: number, c: string, ttl = 0.35): void =>
  pushFx(S, { k: "ring", x, y, r, c, ttl });

const lineFx = (S: GameState, x: number, y: number, x2: number, y2: number, c: string, ttl = 0.1): void =>
  pushFx(S, { k: "line", x, y, x2, y2, c, ttl });

const numFx = (S: GameState, x: number, y: number, text: string, c: string): void => {
  if (S.fx.length < 260) S.fx.push({ k: "text", x, y, c, ttl: 0.9, text });
};

export function createGame(cfg: AlienSiegeConfig): GameState {
  const map = generateMap(cfg.seed);
  if (!map) throw new Error(`Alien Siege could not generate a playable map for seed ${cfg.seed}.`);
  const difficulty = DIFFICULTY[cfg.diff];
  const shared = !cfg.coop || cfg.base !== "separate";
  const level = cfg.levelDef;
  const resMul = level?.resMul ?? 1;
  const rng = mulberry((cfg.seed ^ 0x9e3779b9) >>> 0);
  const firstKind: WaveKind = (level?.waves?.[0] as WaveKind | undefined) ?? (cfg.first === "alien" ? "random" : "ground");
  const S: GameState = {
    cfg,
    shared,
    t: 0,
    tick: 0,
    id: 1,
    ents: [],
    res: [
      makeResources(difficulty.s * resMul * (cfg.coop && shared ? 1.5 : 1)),
      makeResources(difficulty.s * resMul),
    ],
    rs: [{}, {}],
    rq: [null, null],
    wave: { n: 0, timer: cfg.first === "alien" ? 14 : 75, kind: firstKind, lt: 0, w: -1, plan: null },
    ms: {
      k: cfg.mission,
      tot: level?.tot ?? difficulty.tot,
      fin: cfg.mission === "survive" || cfg.mission === "naval" || cfg.mission === "airbase",
      bw: level?.bw ?? (level ? 0 : difficulty.bw),
      boss: level?.boss ?? (rng() < 0.5 ? "cb" : "ho"),
      prot: cfg.mission === "naval" ? "ns" : cfg.mission === "airbase" ? "ab" : "",
      bs: 0,
    },
    over: null,
    omsg: "",
    kills: 0,
    cheats: {},
    aic: { def: 1, rep: 1, reb: 1, foc: 1 },
    caps: [],
    msg: { id: 0, text: "" },
    ua: -99,
    score: 0,
    cheated: 0,
    pw: [{}, {}],
    ev: [],
    pings: [],
    rb: [],
    lostU: 0,
    lostB: 0,
    stars: 0,
    early: -99,
    levelNum: cfg.levelNum || 1,
    levelDef: level,
    map,
    cdist: coastMap(map.t),
    occ: new Uint8Array(N),
    rng,
    pathBudget: 0,
    fx: [],
    byid: new Map(),
    hum: [],
    ali: [],
    kids: new Map(),
  };

  const owners = cfg.coop ? [0, 1] : [0];
  for (const o of shared ? [0] : owners) {
    const h = map.hq[shared ? 0 : o]!;
    placeB(S, "hq", h.x - 1, h.y - 1, o);
  }
  if (cfg.mission === "naval" && map.spotNs) placeB(S, "ns", map.spotNs.x, map.spotNs.y, 0);
  if (cfg.mission === "airbase" && map.spotAb) placeB(S, "ab", map.spotAb.x, map.spotAb.y, 0);
  owners.forEach((o) => {
    const h = map.hq[shared ? 0 : o]!;
    const list = cfg.coop ? ["inf", "inf", "en"] : ["inf", "inf", "inf", "inf", "en", "tk"];
    list.forEach((u, i) => {
      const c = nearestCell(
        S,
        "l",
        cellAt((h.x + 0.5) * TS + ((i % 3) - 1) * 30 + (o ? 24 : 0), (h.y + 3.3) * TS + ((i / 3) | 0) * 30),
        false,
        8,
      );
      if (c >= 0) mk(S, u, cxOf(c), cyOf(c), o);
    });
  });
  if (cfg.mission === "hive" || cfg.mission === "queen") {
    map.hive.slice(0, cfg.mission === "queen" ? 1 : difficulty.hv).forEach((p, i) => {
      const h = placeB(S, "hive", p.x - 1, p.y - 1, 0);
      for (let g = 0; g < 4; g += 1) {
        mkAlien(S, g < 2 ? "wa" : "wr", h.x + (g - 1.5) * 34, h.y + 70, 1, false, {
          ord: { k: "guard", x: h.x, y: h.y },
          par: h.id,
        });
      }
      if (cfg.mission === "queen" && i === 0) {
        mkAlien(S, "qa", h.x + 80, h.y + 20, 1, false, { ord: { k: "guard", x: h.x, y: h.y }, qq: 1 });
      }
    });
  }
  if (cfg.mission === "capture") {
    S.caps = map.cap.map((p) => ({ x: (p.x + 0.5) * TS, y: (p.y + 0.5) * TS, p: 0, done: 0 }));
    for (const c of S.caps) {
      for (let g = 0; g < 3; g += 1) {
        mkAlien(S, g ? "wr" : "sk", c.x + (g - 1) * 40, c.y - 50, 1, false, { ord: { k: "guard", x: c.x, y: c.y } });
      }
    }
  }
  rebuildOcc(S);
  say(S, "Mission: " + MISSIONS[cfg.mission]);
  return S;
}

const say = (S: GameState, text: string): void => {
  S.msg = { id: S.msg.id + 1, text };
};

function mk(S: GameState, t: string, x: number, y: number, o = 0, ex: Partial<Entity> = {}): Entity {
  const d = DEFS[t]!;
  const e: Entity = {
    id: S.id++,
    t,
    tm: d.tm,
    k: d.k,
    o,
    x,
    y,
    hp: d.hp,
    mh: d.hp,
    a: 0,
    cd: S.rng() * 0.3,
    tt: 0,
    rp: 0,
    tg: 0,
    ord: null,
    path: null,
    prog: 1,
    q: [],
    lv: 0,
    cargo: [],
    ...ex,
  };
  if (d.cap) e.cargo = [];
  S.ents.push(e);
  S.byid.set(e.id, e);
  (d.tm === "h" ? S.hum : S.ali).push(e);
  return e;
}

function mkAlien(
  S: GameState,
  t: string,
  x: number,
  y: number,
  n: number,
  elite: boolean,
  ex: Partial<Entity> = {},
): Entity {
  const difficulty = DIFFICULTY[S.cfg.diff];
  const d = DEFS[t]!;
  const level = S.levelDef;
  const hpMul = level?.hpMul ?? 1;
  const dmgMul = level?.dmgMul ?? 1;
  const hm = (1 + (d.boss ? 0.04 : 0.06) * (n - 1)) * difficulty.h * hpMul * (elite ? 1.8 : 1);
  return mk(S, t, x, y, 0, {
    hp: d.hp * hm,
    mh: d.hp * hm,
    dm: (1 + 0.03 * (n - 1)) * difficulty.d * dmgMul * (elite ? 1.3 : 1),
    el: elite ? 1 : 0,
    ord: { k: "assault" },
    gt: 0,
    ...ex,
  });
}

function rebuildOcc(S: GameState): void {
  S.occ.fill(0);
  for (const e of S.ents) {
    if (e.k !== "b" || e.dead) continue;
    const d = DEFS[e.t]!;
    const ox = Math.round(e.x / TS - (d.sz ?? 0) / 2);
    const oy = Math.round(e.y / TS - (d.sz ?? 0) / 2);
    for (let y = oy; y < oy + (d.sz ?? 0); y += 1) {
      for (let x = ox; x < ox + (d.sz ?? 0); x += 1) {
        if (x >= 0 && y >= 0 && x < MW && y < MH) S.occ[y * MW + x] = 1;
      }
    }
  }
}

function placeB(S: GameState, t: string, ox: number, oy: number, o: number, prog = 1): Entity {
  const d = DEFS[t]!;
  const b = mk(S, t, (ox + (d.sz ?? 0) / 2) * TS, (oy + (d.sz ?? 0) / 2) * TS, o, {
    prog,
    hp: prog >= 1 ? d.hp : d.hp * 0.1,
  });
  if (t === "rf") {
    const nb: Cost = { m: 0, f: 0 };
    for (const node of S.map.node) {
      if (Math.hypot((node.x + 0.5) * TS - b.x, (node.y + 0.5) * TS - b.y) < 4.5 * TS) {
        const key = node.k;
        nb[key] = Math.min((nb[key] ?? 0) + (key === "m" ? 2.5 : 1.2), key === "m" ? 5 : 2.4);
      }
    }
    b.nb = nb;
  }
  rebuildOcc(S);
  for (const u of S.ents) {
    if (u.k === "u" && !u.dead && !u.inside && DEFS[u.t]!.d === "l" && S.occ[cellAt(u.x, u.y)]) {
      const c = nearestCell(S, "l", cellAt(u.x, u.y), false, 8);
      if (c >= 0) {
        u.x = cxOf(c);
        u.y = cyOf(c);
        u.path = null;
      }
    }
  }
  return b;
}

function canPlace(S: GameState, d: EntityDef, ox: number, oy: number, own: number): boolean {
  const sz = d.sz ?? 0;
  if (ox < 0 || oy < 0 || ox + sz > MW || oy + sz > MH) return false;
  for (let y = oy; y < oy + sz; y += 1) {
    for (let x = ox; x < ox + sz; x += 1) {
      const i = y * MW + x;
      if (S.map.t[i] !== 0 || S.occ[i]) return false;
    }
  }
  if (d.coast) {
    let ok = false;
    for (let y = oy - d.coast; y < oy + sz + d.coast && !ok; y += 1) {
      for (let x = ox - d.coast; x < ox + sz + d.coast; x += 1) {
        if (x >= 0 && y >= 0 && x < MW && y < MH && S.map.t[y * MW + x] === 1) {
          ok = true;
          break;
        }
      }
    }
    if (!ok) return false;
  }
  const px = (ox + sz / 2) * TS;
  const py = (oy + sz / 2) * TS;
  for (const e of S.ents) {
    if (e.k === "b" && e.tm === "h" && e.t !== "wl" && (S.shared || e.o === own) && Math.hypot(e.x - px, e.y - py) <= BR * TS) {
      return true;
    }
  }
  return false;
}

export { canPlace as canPlaceBuilding, nearestCell as nearestWalkableCell };

/* --------------------------------- actions -------------------------------- */

export interface PlayerAction {
  t: string;
  k?: string;
  x?: number;
  y?: number;
  b?: number;
  u?: string;
  i?: number;
  id?: number;
  ids?: number[];
  o?: Order;
  c?: string;
  p?: string;
  v?: number;
  m?: number;
  n?: number;
}

const formOff = (i: number, n: number): [number, number] => {
  const c = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / c);
  return [((i % c) - (c - 1) / 2) * 26, (((i / c) | 0) - (rows - 1) / 2) * 26];
};

export function applyAction(S: GameState, a: PlayerAction, actor = 0): void {
  if (S.over) return;
  const own = S.cfg.slots[actor] ?? 0;
  const ri = S.shared ? 0 : own;
  const R = S.res[ri]!;
  const cheats = S.cheats;
  const can = (e: Entity | undefined): e is Entity => Boolean(e) && !e!.dead && e!.tm === "h" && (S.shared || e!.o === own);
  const rng = S.rng;

  switch (a.t) {
    case "build": {
      const d = DEFS[a.k ?? ""];
      if (!d || d.k !== "b" || d.tm !== "h" || a.k === "hq" || !canPlace(S, d, a.x ?? 0, a.y ?? 0, own) || !afford(S, R, d.c)) return;
      spend(S, R, d.c);
      placeB(S, a.k!, a.x ?? 0, a.y ?? 0, own, cheats.inst ? 1 : 0);
      break;
    }
    case "prod": {
      const b = S.byid.get(a.b ?? -1);
      const ud = DEFS[a.u ?? ""];
      if (
        !can(b) ||
        b.k !== "b" ||
        b.prog < 1 ||
        !DEFS[b.t]!.pr ||
        !DEFS[b.t]!.pr!.includes(a.u ?? "") ||
        !ud ||
        (ud.rq && lvl(S, own, ud.rq[0]) < ud.rq[1]) ||
        b.q.length >= 6 ||
        !afford(S, R, ud.c)
      ) {
        return;
      }
      spend(S, R, ud.c);
      b.q.push({ t: a.u!, left: ud.t, total: ud.t });
      break;
    }
    case "cq": {
      const b = S.byid.get(a.b ?? -1);
      const item = b?.q[a.i ?? 0];
      if (!can(b) || !item) return;
      if (!cheats.inf) {
        const cost = DEFS[item.t]!.c;
        for (const k in cost) R[k as ResourceKey] += cost[k as ResourceKey] ?? 0;
      }
      b.q.splice(a.i ?? 0, 1);
      break;
    }
    case "order": {
      const ids = a.ids ?? [];
      const units = ids
        .map((id) => S.byid.get(id))
        .filter((e): e is Entity => can(e) && e!.k === "u" && !e!.inside);
      const order = a.o;
      if (!order) return;
      const target = order.id ? S.byid.get(order.id) : null;
      units.forEach((e, i) => {
        let next: Order | null = null;
        if (order.k === "move" || order.k === "amove" || order.k === "patrol") {
          const [ox, oy] = formOff(i, units.length);
          next = {
            k: order.k,
            x: clamp((order.x ?? 0) + ox, 6, MW * TS - 6),
            y: clamp((order.y ?? 0) + oy, 6, MH * TS - 6),
          };
          if (order.k === "patrol") {
            next.ax = e.x;
            next.ay = e.y;
          }
        } else if (order.k === "atk") {
          if (target && !target.dead && DEFS[e.t]!.dmg > 0 && DEFS[e.t]!.tg.includes(DEFS[target.t]!.d)) {
            next = { k: "atk", id: target.id };
          } else if (target) {
            next = { k: "move", x: target.x, y: target.y };
          }
        } else if (order.k === "board") {
          if (target && target.cargo && DEFS[e.t]!.cl === "inf") next = { k: "board", id: target.id };
          else if (target) next = { k: "move", x: target.x, y: target.y };
        } else if (order.k === "hold") {
          next = { k: "hold" };
        }
        if (next && next.k !== "hold") e.dep = 0;
        e.ord = next;
        e.path = null;
        e.tg = 0;
        e.pur = 0;
      });
      break;
    }
    case "unload":
      for (const id of a.ids ?? []) {
        const tr = S.byid.get(id);
        if (!can(tr) || !tr.cargo || !tr.cargo.length) continue;
        const c0 = cellAt(tr.x, tr.y);
        if (tr.k === "u" && (S.map.t[c0] !== 0 || S.occ[c0])) {
          say(S, "Cannot unload here.");
          continue;
        }
        for (const cid of tr.cargo) {
          const c = S.byid.get(cid);
          if (!c) continue;
          c.inside = 0;
          c.ord = null;
          c.path = null;
          if (tr.k === "b") {
            const cc = nearestCell(S, "l", cellAt(tr.x, tr.y + DEFS[tr.t]!.z + 10), false, 8);
            c.x = cc >= 0 ? cxOf(cc) : tr.x;
            c.y = cc >= 0 ? cyOf(cc) : tr.y;
          } else {
            c.x = tr.x + (rng() - 0.5) * 36;
            c.y = tr.y + (rng() - 0.5) * 36;
          }
        }
        tr.cargo = [];
      }
      break;
    case "rsch": {
      const level = (S.rs[ri]![a.c ?? ""] ?? 0) + 1;
      const prereq = RESEARCH_PREREQ[a.c ?? ""]?.[level];
      if (
        !RESEARCH[a.c ?? ""] ||
        level > 3 ||
        (prereq && lvl(S, own, prereq[0]) < prereq[1]) ||
        S.rq[ri] ||
        !S.hum.some((e) => e.t === "rl" && e.prog >= 1 && (S.shared || e.o === own)) ||
        !afford(S, R, researchCost(a.c!, level))
      ) {
        return;
      }
      spend(S, R, researchCost(a.c!, level));
      S.rq[ri] = { t: a.c!, left: researchTime(level), total: researchTime(level), lvl: level };
      break;
    }
    case "sell": {
      const b = S.byid.get(a.id ?? -1);
      if (!can(b) || b.k !== "b" || b.t === "hq" || b.t === S.ms.prot) return;
      const cost = DEFS[b.t]!.c;
      for (const k in cost) R[k as ResourceKey] += Math.floor((cost[k as ResourceKey] ?? 0) * 0.5);
      b.dead = true;
      rebuildOcc(S);
      break;
    }
    case "ai": {
      const aiLevel = lvl(S, own, "ai");
      const key = a.k as keyof AiCommands;
      if (
        aiLevel >= 1 &&
        S.aic[key] !== undefined &&
        (key !== "reb" || aiLevel >= 2) &&
        (key !== "foc" || aiLevel >= 3)
      ) {
        S.aic[key] = S.aic[key] ? 0 : 1;
      }
      break;
    }
    case "upg": {
      const b = S.byid.get(a.id ?? -1);
      if (!can(b) || b.k !== "b" || b.prog < 1 || !upgradable(DEFS[b.t]!) || b.lv >= 2) return;
      const d = DEFS[b.t]!;
      const cost = upCost(d, b.lv);
      if (!afford(S, R, cost)) return;
      spend(S, R, cost);
      b.lv += 1;
      const nm = Math.round(d.hp * (1 + 0.3 * b.lv));
      b.hp += nm - b.mh;
      b.mh = nm;
      ringFx(S, b.x, b.y, d.z * 1.4, "#facc15", 0.5);
      break;
    }
    case "rally": {
      const b = S.byid.get(a.b ?? -1);
      if (!can(b) || b.k !== "b" || !DEFS[b.t]!.pr) return;
      b.ra = { x: clamp(a.x ?? 0, 6, MW * TS - 6), y: clamp(a.y ?? 0, 6, MH * TS - 6) };
      break;
    }
    case "pri": {
      const b = S.byid.get(a.id ?? -1);
      if (can(b) && b.k === "b") b.pri = (a.v ?? 0) % 4;
      break;
    }
    case "abil":
      for (const id of a.ids ?? []) {
        const e = S.byid.get(id);
        if (can(e) && e.k === "u" && !e.inside) useAbility(S, e);
      }
      break;
    case "power":
      usePower(S, a, own, ri, R);
      break;
    case "ping":
      S.pings.push({ x: a.x ?? 0, y: a.y ?? 0, o: own, u: S.t + 8 });
      if (S.pings.length > 8) S.pings.shift();
      break;
    case "chat":
      if (CHAT_LINES[a.m ?? 0]) say(S, "P" + (own + 1) + ": " + CHAT_LINES[a.m ?? 0]);
      break;
    case "give": {
      if (S.shared || !["m", "c", "f", "e"].includes(a.k ?? "")) return;
      const key = a.k as ResourceKey;
      const n = Math.min(a.n ?? 0, Math.floor(R[key]));
      if (n <= 0) return;
      R[key] -= n;
      S.res[1 - ri]![key] += n;
      say(S, "P" + (own + 1) + " sent " + n + " " + RESOURCE_LABEL[key]);
      break;
    }
    case "early": {
      const W = S.wave;
      if (S.t - S.early < 6 || (S.ms.fin && W.n >= S.ms.tot) || W.timer < 6) return;
      const bonus = Math.round(W.timer * 3);
      S.early = S.t;
      R.c += bonus;
      W.timer = 0.5;
      say(S, "Wave called early: +" + bonus + " Credits");
      break;
    }
    case "cheat":
      applyCheat(S, a.c ?? "", own, ri, R);
      break;
  }
}

function applyCheat(S: GameState, cheat: string, own: number, ri: number, R: Resources): void {
  S.cheated = 1;
  const cheats = S.cheats;
  const rng = S.rng;
  if (cheat === "res") {
    for (const k of RESOURCE_KEYS) R[k] += k === "b" ? 50 : k === "d" ? 300 : 5000;
  } else if (cheat === "inf") cheats.inf = !cheats.inf;
  else if (cheat === "inst") cheats.inst = !cheats.inst;
  else if (cheat === "god") cheats.god = !cheats.god;
  else if (cheat === "reveal") cheats.reveal = !cheats.reveal;
  else if (cheat === "tech") for (const k in RESEARCH) S.rs[ri]![k] = 3;
  else if (cheat === "army") {
    const h = S.hum.find((e) => e.t === "hq" && (S.shared || e.o === own));
    if (!h) return;
    for (const u of ["inf", "inf", "hv", "hv", "sn", "md", "tk", "tk", "art", "fj", "fj", "ah"]) {
      const d = DEFS[u]!;
      let x = h.x + (rng() - 0.5) * 120;
      let y = h.y + 80 + rng() * 40;
      if (d.d === "l") {
        const cc = nearestCell(S, "l", cellAt(x, y), false, 8);
        if (cc < 0) continue;
        x = cxOf(cc);
        y = cyOf(cc);
      }
      mk(S, u, x, y, own);
    }
  } else if (cheat === "heal") {
    for (const e of S.hum) e.hp = e.mh;
  } else if (cheat === "wipe") {
    for (const e of S.ali.slice()) if (e.t !== "hive") kill(S, e, null);
  } else if (cheat === "wave") {
    S.wave.timer = 0;
  } else if (cheat === "win") {
    endGame(S, "win", "Victory (cheat).");
  }
}

function usePower(S: GameState, a: PlayerAction, own: number, ri: number, R: Resources): void {
  const p = POWERS[a.p ?? ""];
  if (!p) return;
  if (!S.hum.some((e) => e.t === "rs" && e.prog >= 1 && (S.shared || e.o === own))) {
    say(S, "Radar Station required for Command Uplink.");
    return;
  }
  if (S.t < (S.pw[ri]![a.p ?? ""] ?? 0) || !afford(S, R, p.cost) || (p.target && typeof a.x !== "number")) return;
  spend(S, R, p.cost);
  S.pw[ri]![a.p!] = S.t + p.cd * (S.cheats.inst ? 0.1 : 1);
  const x = a.x ?? 0;
  const y = a.y ?? 0;
  if (a.p === "air") {
    const angle = S.rng() * 3.14;
    for (let i = 0; i < 8; i += 1) {
      S.ev.push({ k: "bomb", u: S.t + 0.35 * i + 0.8, x: x + Math.cos(angle) * (i - 3.5) * 34, y: y + Math.sin(angle) * (i - 3.5) * 34 });
    }
    say(S, "Airstrike incoming!");
  } else if (a.p === "orb") {
    S.ev.push({ k: "orb", u: S.t + 0.8, x, y, n: 10 });
  } else if (a.p === "stasis") {
    ringFx(S, x, y, 150, "#a5f3fc", 0.8);
    for (const e of S.ali) {
      if (Math.hypot(e.x - x, e.y - y) < 150) {
        e.sl = S.t + 8;
        e.sf = 0.3;
      }
    }
  } else if (a.p === "drop") {
    R.m += 500;
    R.c += 500;
    R.f += 100;
    R.e += 100;
    say(S, "Supply drop received!");
  } else if (a.p === "rep") {
    for (const e of S.hum) if (!e.dead) e.hp = Math.min(e.mh, e.hp + e.mh * 0.35);
    const h = S.hum.find((e) => e.t === "hq");
    if (h) ringFx(S, h.x, h.y, 220, "#4ade80", 0.7);
  }
}

function processEvents(S: GameState): void {
  for (let i = S.ev.length - 1; i >= 0; i -= 1) {
    const v = S.ev[i]!;
    if (S.t < v.u) continue;
    if (v.k === "bomb") {
      ringFx(S, v.x, v.y, 70, "#fde68a", 0.4);
      for (const e of S.ali.slice()) {
        if (!e.dead && DEFS[e.t]!.d !== "a" && Math.hypot(e.x - v.x, e.y - v.y) < 70 + DEFS[e.t]!.z) hurt(S, e, 110, null);
      }
      S.ev.splice(i, 1);
    } else if (v.k === "orb") {
      ringFx(S, v.x, v.y, 95, "#c4b5fd", 0.5);
      lineFx(S, v.x, v.y - 900, v.x, v.y, "#ddd6fe", 0.3);
      for (const e of S.ali.slice()) {
        if (!e.dead && Math.hypot(e.x - v.x, e.y - v.y) < 95 + DEFS[e.t]!.z) hurt(S, e, 55, null);
      }
      v.n = (v.n ?? 1) - 1;
      v.u = S.t + 0.5;
      if (v.n <= 0) S.ev.splice(i, 1);
    }
  }
}

function useAbility(S: GameState, e: Entity): void {
  const d = DEFS[e.t]!;
  if (!d.ab) return;
  if (d.ab === "deploy") {
    e.dep = e.dep ? 0 : 1;
    e.ord = null;
    e.path = null;
    return;
  }
  if ((e.ac ?? 0) > S.t) return;
  if (d.ab === "launch") {
    e.ac = S.t + 70;
    for (let i = 0; i < 3; i += 1) {
      const u = mk(S, "fj", e.x + (i - 1) * 24, e.y - 20, e.o, {
        life: 35,
        tmp: 1,
        ord: { k: "amove", x: e.x + Math.cos(e.a) * 260, y: e.y + Math.sin(e.a) * 260 },
      });
      u.hp = u.mh = 110;
    }
    ringFx(S, e.x, e.y, 60, "#7dd3fc", 0.4);
  } else if (d.ab === "stomp") {
    e.ac = S.t + 18;
    ringFx(S, e.x, e.y, 110, "#fbbf24", 0.5);
    for (const a of S.ali.slice()) {
      if (!a.dead && DEFS[a.t]!.d === "l" && Math.hypot(a.x - e.x, a.y - e.y) < 110 + DEFS[a.t]!.z) {
        hurt(S, a, 70, e);
        a.sl = S.t + 3;
        a.sf = 0.4;
      }
    }
  }
}

function autoRebuild(S: GameState): void {
  if (!S.rb.length || S.tick % 60) return;
  for (let i = 0; i < S.rb.length; i += 1) {
    const entry = S.rb[i]!;
    const d = DEFS[entry.t]!;
    const R = S.res[S.shared ? 0 : entry.o]!;
    if (afford(S, R, d.c) && canPlace(S, d, entry.ox, entry.oy, entry.o)) {
      spend(S, R, d.c);
      placeB(S, entry.t, entry.ox, entry.oy, entry.o, S.cheats.inst ? 1 : 0);
      S.rb.splice(i, 1);
      say(S, "Auto-rebuild: " + d.n);
      return;
    }
  }
}

/* -------------------------------- simulation ------------------------------ */

export function stepGame(S: GameState, dt: number): void {
  S.t += dt;
  S.tick += 1;
  if (S.ents.some((e) => e.dead)) S.ents = S.ents.filter((e) => !e.dead);
  S.byid.clear();
  S.hum.length = 0;
  S.ali.length = 0;
  S.kids.clear();
  for (const e of S.ents) {
    S.byid.set(e.id, e);
    if (e.inside) continue;
    if (e.tm === "h") S.hum.push(e);
    else {
      S.ali.push(e);
      if (e.par) S.kids.set(e.par, (S.kids.get(e.par) ?? 0) + 1);
    }
  }
  S.pathBudget = 14;
  for (const R of S.res) {
    for (const k of RESOURCE_KEYS) {
      if (S.cheats.inf) R[k] = Math.max(R[k], 9999);
      else if (R[k] < 0) R[k] = 0;
    }
  }
  for (let i = 0; i < S.ents.length; i += 1) {
    const e = S.ents[i]!;
    if (e.dead || e.inside) continue;
    const d = DEFS[e.t]!;
    if (e.k === "b") runBuilding(S, e, d, dt);
    else runUnit(S, e, d, dt);
  }
  if (!(S.tick & 1)) separate(S);
  runResearch(S, dt);
  waves(S, dt);
  missions(S, dt);
  processEvents(S);
  autoRebuild(S);
  if (!(S.tick % 30)) S.pings = S.pings.filter((q) => q.u > S.t);
  for (let i = S.fx.length - 1; i >= 0; i -= 1) {
    const f = S.fx[i]!;
    f.ttl -= dt;
    if (f.ttl <= 0) S.fx.splice(i, 1);
  }
}

function runBuilding(S: GameState, b: Entity, d: EntityDef, dt: number): void {
  if (b.tm === "a") {
    if (d.spw) spawner(S, b, d, dt);
    return;
  }
  const R = S.res[S.shared ? 0 : b.o]!;
  if (b.prog < 1) {
    const total = Math.max(1, d.t) / (S.cheats.inst ? 12 : 1);
    b.prog = Math.min(1, b.prog + dt / total);
    b.hp = Math.min(d.hp, b.hp + (d.hp * 0.9 * dt) / total);
    if (b.prog >= 1) b.hp = Math.max(b.hp, d.hp * 0.95);
    return;
  }
  if (d.up) R.e = Math.max(0, R.e - d.up * dt);
  const lowPower = d.up && R.e <= 0.5 ? 0.4 : 1;
  const lm = 1 + 0.3 * (b.lv || 0);
  if (d.inc) {
    for (const k in d.inc) {
      const key = k as ResourceKey;
      R[key] += ((d.inc[key] ?? 0) + (b.nb?.[key] ?? 0)) * dt * lm * (key === "d" ? lowPower : 1);
    }
  }
  if (d.pr && b.q.length) {
    const item = b.q[0]!;
    item.left -= dt * (S.cheats.inst ? 12 : 1) * lowPower * (1 + 0.25 * (b.lv || 0));
    if (item.left <= 0) {
      if (spawnUnit(S, b, item.t)) b.q.shift();
      else item.left = 1;
    }
  }
  if (d.dmg > 0) combat(S, b, d, dt);
}

function spawnUnit(S: GameState, b: Entity, t: string): boolean {
  const d = DEFS[t]!;
  let count = 0;
  for (const e of S.hum) if (e.k === "u") count += 1;
  if (count >= 160) return false;
  let x = b.x + (S.rng() - 0.5) * 40;
  let y = b.y;
  if (d.d !== "a") {
    const c = nearestCell(S, d.d, cellAt(b.x, b.y + DEFS[b.t]!.z + 10), false, 14);
    if (c < 0) return false;
    x = cxOf(c) + (S.rng() - 0.5) * 10;
    y = cyOf(c) + (S.rng() - 0.5) * 10;
  }
  const u = mk(S, t, x, y, b.o);
  if (b.ra) u.ord = { k: "move", x: b.ra.x + (S.rng() - 0.5) * 40, y: b.ra.y + (S.rng() - 0.5) * 40 };
  return true;
}

function spawner(S: GameState, e: Entity, d: EntityDef, dt: number): void {
  const [type, interval, max] = d.spw!;
  e.sp = (e.sp === undefined ? interval * 0.5 : e.sp) - dt;
  if (e.sp > 0) return;
  e.sp = interval * (DIFFICULTY[S.cfg.diff].i + 0.2);
  if ((S.kids.get(e.id) ?? 0) >= max) return;
  const guard = e.t === "hive" || Boolean(e.ord && e.ord.k === "guard");
  let spawnType = type;
  if (e.t === "hive") {
    const wave = S.wave.n + 1;
    const pool = ["wa", "wr", "wr", "cp", "sk", "sb", "bt"].filter((id) => (DEFS[id]!.tr ?? 0) <= wave);
    spawnType = pickR(S.rng, pool);
  }
  const dd = DEFS[spawnType]!;
  const angle = S.rng() * 6.28;
  const radius = 40 + S.rng() * 50;
  const c = nearestCell(S, dd.d, cellAt(e.x + Math.cos(angle) * radius, e.y + Math.sin(angle) * radius), true, 6);
  if (c < 0) return;
  mkAlien(S, spawnType, cxOf(c), cyOf(c), Math.max(1, S.wave.n), false, {
    par: e.id,
    ord: guard ? { k: "guard", x: e.ord?.x ?? e.x, y: e.ord?.y ?? e.y } : { k: "assault" },
  });
}

const helps = (d: EntityDef, f: Entity): boolean => {
  const fd = DEFS[f.t]!;
  return f.hp < f.mh && (d.heal ? fd.cl === "inf" : d.rep ? fd.k === "b" : fd.k === "u" && fd.cl !== "inf");
};

function support(S: GameState, e: Entity, d: EntityDef, dt: number): void {
  e.sc = (e.sc ?? 0) - dt;
  if (e.sc > 0) return;
  e.sc = 0.5;
  const rate = ((d.heal ?? d.rep ?? d.rep2) ?? 0) * 0.5;
  const range = d.heal ? 100 : 85;
  for (const f of S.hum) {
    if (f === e || f.dead || f.inside || !helps(d, f)) continue;
    if (Math.hypot(f.x - e.x, f.y - e.y) - DEFS[f.t]!.z <= range) {
      f.hp = Math.min(f.mh, f.hp + rate);
      lineFx(S, e.x, e.y, f.x, f.y, "#4ade80", 0.15);
    }
  }
}

function pickGoal(S: GameState, e: Entity, d: EntityDef): Entity | null {
  let best: Entity | null = null;
  let bestDist = 1e9;
  for (const h of S.hum) {
    if (h.dead || h.inside) continue;
    const hd = DEFS[h.t]!;
    if (d.d === "l" && hd.d !== "l") continue;
    if (d.d === "s" && S.cdist[cellAt(h.x, h.y)]! * TS > d.r + 30) continue;
    const dd = Math.hypot(h.x - e.x, h.y - e.y) - (hd.k === "b" ? 0 : 40);
    if (dd < bestDist) {
      bestDist = dd;
      best = h;
    }
  }
  return best;
}

function acquire(S: GameState, e: Entity, d: EntityDef, rad: number): Entity | null {
  const foes = e.tm === "h" ? S.ali : S.hum;
  let best: Entity | null = null;
  let bestScore = 1e9;
  for (const f of foes) {
    if (f.dead || f.inside) continue;
    const fd = DEFS[f.t]!;
    if (!d.tg.includes(fd.d)) continue;
    const dist = Math.hypot(f.x - e.x, f.y - e.y);
    if (fd.st && dist > 110) continue;
    const gap = dist - fd.z;
    if (gap > rad) continue;
    let score = gap;
    if (e.k === "b" && e.pri) score = e.pri === 1 ? -f.hp : e.pri === 2 ? f.hp : fd.d === "a" ? gap - 1000 : gap;
    else if (e.tm === "h" && S.aic.foc && lvl(S, e.o, "ai") >= 3) score = gap + (f.hp / f.mh) * 80 - (fd.boss ? 150 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = f;
    }
  }
  return best;
}

function combat(S: GameState, e: Entity, d: EntityDef, dt: number, forced?: Entity | null): Entity | null {
  e.cd -= dt;
  e.tt -= dt;
  const er = d.r * (1 + 0.08 * (e.lv || 0) + (e.dep ? 0.25 : 0));
  const rad = e.k === "b" ? er : er + (e.tm === "h" ? 45 : 60);
  let target: Entity | null = forced ?? (e.tg ? S.byid.get(e.tg) ?? null : null);
  if (target && (target.dead || target.inside || !d.tg.includes(DEFS[target.t]!.d))) target = null;
  if (target && !forced && Math.hypot(target.x - e.x, target.y - e.y) - DEFS[target.t]!.z > rad * 1.6) target = null;
  if (!forced && (!target || e.tt <= 0)) {
    target = acquire(S, e, d, rad);
    e.tt = 0.25 + S.rng() * 0.15;
  }
  e.tg = target ? target.id : 0;
  if (target) {
    const td = DEFS[target.t]!;
    if (Math.hypot(target.x - e.x, target.y - e.y) - td.z <= er + 6) {
      e.a = Math.atan2(target.y - e.y, target.x - e.x);
      if (e.cd <= 0 && (!(d.en && e.tm === "h") || S.cheats.inf || S.res[resIdx(S, e.o)]!.e > 0.1)) {
        fire(S, e, d, target, td);
        e.cd = d.cd * (e.tm === "h" && e.k === "b" && lvl(S, e.o, "ai") >= 2 ? 0.85 : 1);
      }
    }
  }
  return target;
}

function fire(S: GameState, e: Entity, d: EntityDef, t: Entity, td: EntityDef): void {
  const human = e.tm === "h";
  let value = d.dmg;
  if (human) {
    value *=
      (1 + 0.12 * lvl(S, e.o, d.cl)) *
      (1 + 0.1 * lvl(S, e.o, "wpn")) *
      (1 + 0.1 * lvl(S, e.o, "bio")) *
      (1 + 0.3 * (e.lv || 0)) *
      (1 + 0.1 * rankOf(e)) *
      (e.dep ? 1.8 : 1) *
      (e.k === "b" && e.cargo ? 1 + 0.5 * e.cargo.length : 1);
  } else {
    value *= e.dm ?? 1;
  }
  if (d.vh && td.ar) value *= d.vh;
  if (d.en && human) S.res[resIdx(S, e.o)]!.e -= d.en * d.cd;
  const color = human ? (e.o ? "#86efac" : "#7dd3fc") : "#fb923c";
  const foes = human ? S.ali : S.hum;
  const kind = weaponKind(d);
  const muzzleX = e.x + Math.cos(e.a) * d.z * 0.6;
  const muzzleY = e.y + Math.sin(e.a) * d.z * 0.6;
  if (kind === "tesla") {
    let lx = e.x;
    let ly = e.y;
    for (let i = 1; i <= 4; i += 1) {
      const nx = e.x + ((t.x - e.x) * i) / 4 + (S.rng() - 0.5) * 14;
      const ny = e.y + ((t.y - e.y) * i) / 4 + (S.rng() - 0.5) * 14;
      lineFx(S, lx, ly, nx, ny, "#a5f3fc", 0.14);
      lx = nx;
      ly = ny;
    }
    lineFx(S, lx, ly, t.x, t.y, "#a5f3fc", 0.14);
  } else if (kind === "laser") {
    lineFx(S, e.x, e.y, t.x, t.y, color, 0.12);
    lineFx(S, e.x, e.y, t.x, t.y, "#ffffff", 0.06);
  } else if (kind === "sniper") {
    lineFx(S, e.x, e.y, t.x, t.y, "#f8fafc", 0.08);
  } else if (kind === "shell" || kind === "missile" || kind === "glob" || kind === "web" || kind === "flak" || kind === "naval") {
    lineFx(S, muzzleX, muzzleY, t.x, t.y, color, 0.14);
  } else {
    lineFx(S, muzzleX, muzzleY, t.x, t.y, color, 0.07);
  }
  hurt(S, t, value, e);
  if (!human && !t.dead) {
    if (d.slow && t.tm === "h") {
      t.sl = S.t + d.slow[1];
      t.sf = d.slow[0];
    }
    if (d.poi && t.k === "u") t.po = { d: d.poi[0], u: S.t + d.poi[1] };
  }
  if (d.sp) {
    for (const f of foes) {
      if (f !== t && !f.dead && !f.inside && d.tg.includes(DEFS[f.t]!.d) && Math.hypot(f.x - t.x, f.y - t.y) < d.sp) {
        hurt(S, f, value * 0.6, e);
      }
    }
    ringFx(S, t.x, t.y, d.sp, color, 0.25);
  }
  if (d.chain) {
    let left = d.chain;
    let last = t;
    for (const f of foes) {
      if (left <= 0) break;
      if (f !== t && !f.dead && !f.inside && d.tg.includes(DEFS[f.t]!.d) && Math.hypot(f.x - last.x, f.y - last.y) < 110) {
        hurt(S, f, value * 0.7, e);
        lineFx(S, last.x, last.y, f.x, f.y, "#a5f3fc", 0.12);
        last = f;
        left -= 1;
      }
    }
  }
}

const weaponKind = (d: EntityDef): string => {
  if (d.chain) return "tesla";
  if (d.en) return "laser";
  if (d.id === "sn") return "sniper";
  if (d.id === "ms") return "missile";
  if (d.id === "art" || d.id === "bm" || d.id === "bd") return "shell";
  if (d.tg === "a") return "flak";
  if (d.poi) return "glob";
  if (d.slow) return "web";
  if (d.d === "s") return "naval";
  return "bullet";
};

function hurt(S: GameState, t: Entity, v: number, src: Entity | null): void {
  const td = DEFS[t.t]!;
  let value = v;
  if (t.tm === "h") {
    if (S.cheats.god) return;
    value *= 1 - 0.08 * lvl(S, t.o, "arm");
    if (td.cl) value /= 1 + 0.12 * lvl(S, t.o, td.cl);
    value /= 1 + 0.08 * rankOf(t);
    if (t.k === "b" && S.t - S.ua > 12) {
      S.ua = S.t;
      say(S, "Buildings under attack!");
    }
  }
  t.hp -= value;
  if (value >= 12) numFx(S, t.x, t.y - td.z, String(Math.round(value)), t.tm === "h" ? "#fca5a5" : "#fde68a");
  if (t.tm === "a") pushFx(S, { k: "spark", x: t.x, y: t.y, c: "#a3e635", ttl: 0.3 });
  if (t.hp <= 0 && !t.dead) kill(S, t, src);
}

function kill(S: GameState, t: Entity, src: Entity | null): void {
  if (t.dead) return;
  t.dead = true;
  const d = DEFS[t.t]!;
  if (d.k === "b") ringFx(S, t.x, t.y, d.z * 1.2, "#fca5a5", 0.5);
  else ringFx(S, t.x, t.y, d.z * 1.6, t.tm === "h" ? "#fca5a5" : "#fdba74", d.boss ? 0.5 : 0.32);
  if (t.k === "b") rebuildOcc(S);
  if (t.tm === "h") {
    if (t.k === "u") {
      if (!t.tmp) S.lostU += 1;
    } else {
      S.lostB += 1;
      if (S.aic.reb && lvl(S, t.o, "ai") >= 2 && t.t !== "hq" && t.t !== "wl" && t.prog >= 1 && S.rb.length < 24) {
        S.rb.push({ t: t.t, ox: Math.round(t.x / TS - (d.sz ?? 0) / 2), oy: Math.round(t.y / TS - (d.sz ?? 0) / 2), o: t.o });
      }
    }
  } else if (src && src.tm === "h" && src.k === "u" && !src.dead) {
    src.vk = (src.vk ?? 0) + 1;
  }
  if (t.tm === "a") {
    S.kills += 1;
    const ri = src && src.tm === "h" && !S.shared ? src.o : 0;
    const R = S.res[ri]!;
    const threat = d.th ?? (d.boss ? 25 : t.t === "hive" ? 30 : 4);
    R.c += Math.round(threat * 6 * (t.el ? 1.5 : 1));
    if (S.rng() < Math.min(1, (0.04 + threat * 0.04) * (lvl(S, ri, "bio") >= 3 ? 1.5 : 1))) {
      R.b += d.boss || t.t === "hive" ? 6 : 1;
    }
  }
  if (t.cargo && t.cargo.length) {
    for (const id of t.cargo) {
      const c = S.byid.get(id);
      if (!c) continue;
      if (S.map.t[cellAt(t.x, t.y)] === 0) {
        c.inside = 0;
        c.x = t.x + (S.rng() - 0.5) * 30;
        c.y = t.y + (S.rng() - 0.5) * 30;
      } else c.dead = true;
    }
  }
}

function runUnit(S: GameState, e: Entity, d: EntityDef, dt: number): void {
  const alien = e.tm === "a";
  const order = e.ord;
  const kind = order ? order.k : "";
  e.rp -= dt;
  e.pt = (e.pt ?? 0) - dt;
  const ox = e.x;
  const oy = e.y;
  if (e.life !== undefined && (e.life -= dt) <= 0) {
    e.dead = true;
    return;
  }
  let speedMul = e.sl !== undefined && e.sl > S.t ? e.sf ?? 0.5 : 1;
  if (!alien && FUEL[d.cl] && !S.cheats.inf && S.res[resIdx(S, e.o)]!.f <= 0.1) speedMul *= 0.4;
  e.sm = speedMul;
  if (e.po && S.t < e.po.u) hurt(S, e, e.po.d * dt, null);
  if (d.aura) {
    e.au = (e.au ?? 0) - dt;
    if (e.au <= 0) {
      e.au = 0.5;
      for (const a of S.ali) {
        if (a !== e && !a.dead && a.hp < a.mh && Math.hypot(a.x - e.x, a.y - e.y) < d.aura[1]) a.hp = Math.min(a.mh, a.hp + d.aura[0] * 0.5);
      }
    }
  }
  if (d.slam) {
    e.sl2 = (e.sl2 === undefined ? 3 : e.sl2) - dt;
    if (e.sl2 <= 0) {
      const near = S.hum.filter((h) => !h.dead && DEFS[h.t]!.d === "l" && Math.hypot(h.x - e.x, h.y - e.y) < d.slam![0] + DEFS[h.t]!.z);
      if (near.length) {
        e.sl2 = d.slam[1];
        ringFx(S, e.x, e.y, d.slam[0], "#fbbf24", 0.5);
        for (const h of near) {
          hurt(S, h, 40 * (e.dm ?? 1), e);
          h.sl = S.t + 3;
          h.sf = 0.4;
        }
      } else e.sl2 = 0.5;
    }
  }
  if (d.heal || d.rep || d.rep2) support(S, e, d, dt);
  if (d.spw) spawner(S, e, d, dt);
  let target: Entity | null = null;
  if (d.dmg > 0) {
    if (kind === "atk" && order?.id !== undefined) {
      target = S.byid.get(order.id) ?? null;
      if (!target || target.dead || target.inside || !d.tg.includes(DEFS[target.t]!.d)) {
        e.ord = null;
        target = null;
      }
    }
    target = combat(S, e, d, dt, target);
  }
  let moveTarget = target;
  if (!moveTarget && !alien && !order && S.aic.def && d.dmg > 0 && lvl(S, e.o, "ai") >= 1) {
    if ((e.pt ?? 0) <= 0) {
      e.pt = 0.5;
      const candidate = acquire(S, e, d, 380);
      e.pur = candidate && nearOwn(S, candidate) ? candidate.id : 0;
    }
    moveTarget = e.pur ? S.byid.get(e.pur) ?? null : null;
    if (moveTarget && (moveTarget.dead || moveTarget.inside)) {
      moveTarget = null;
      e.pur = 0;
    }
  }
  let gx: number | null = null;
  let gy = 0;
  let stop = 4;
  const approach = (m: Entity): void => {
    const md = DEFS[m.t]!;
    const gap = Math.hypot(m.x - e.x, m.y - e.y) - md.z;
    if (gap > d.r * 0.85) {
      gx = m.x;
      gy = m.y;
      stop = d.r * 0.85 + md.z;
    }
  };
  if (e.dep) {
    /* deployed: hold position */
  } else if (kind === "move" && order) {
    gx = order.x ?? 0;
    gy = order.y ?? 0;
    stop = 6;
  } else if (kind === "board" && order) {
    const transport = S.byid.get(order.id ?? -1);
    if (!transport || transport.dead || !transport.cargo || transport.cargo.length >= (DEFS[transport.t]!.cap ?? 0) || d.cl !== "inf") {
      e.ord = null;
    } else if (Math.hypot(transport.x - e.x, transport.y - e.y) < 26 + (transport.k === "b" ? DEFS[transport.t]!.z : 0)) {
      transport.cargo.push(e.id);
      e.inside = transport.id;
      e.ord = null;
      e.tg = 0;
    } else {
      gx = transport.x;
      gy = transport.y;
      stop = 20;
    }
  } else if (kind === "hold") {
    /* hold position */
  } else if (moveTarget) {
    if (kind === "guard" && order && Math.hypot(moveTarget.x - (order.x ?? 0), moveTarget.y - (order.y ?? 0)) > 340) {
      gx = order.x ?? 0;
      gy = order.y ?? 0;
      stop = 20;
    } else approach(moveTarget);
  } else if (kind === "amove" && order) {
    gx = order.x ?? 0;
    gy = order.y ?? 0;
    stop = 8;
  } else if (kind === "patrol" && order) {
    gx = order.x ?? 0;
    gy = order.y ?? 0;
    stop = 10;
  } else if (kind === "assault") {
    let goal = e.gl ? S.byid.get(e.gl) ?? null : null;
    e.gt = (e.gt ?? 0) - dt;
    if (!goal || goal.dead || goal.inside || (e.gt ?? 0) <= 0) {
      goal = pickGoal(S, e, d);
      e.gl = goal ? goal.id : 0;
      e.gt = 1.5 + S.rng();
    }
    if (goal) {
      gx = goal.x;
      gy = goal.y;
      stop = Math.max(8, d.r * 0.7 + DEFS[goal.t]!.z);
      e.idl = 0;
    } else {
      e.idl = (e.idl ?? 0) + dt;
      if (e.idl > 40 && d.d === "s") e.dead = true;
    }
  } else if (kind === "guard" && order) {
    if (Math.hypot(e.x - (order.x ?? 0), e.y - (order.y ?? 0)) > 40) {
      gx = (order.x ?? 0) + (e.id % 5) * 8;
      gy = (order.y ?? 0) + 50;
      stop = 24;
    }
  } else if (!order && (d.heal || d.rep || d.rep2)) {
    if ((e.pt ?? 0) <= 0) {
      e.pt = 0.6;
      e.sg = 0;
      let bestDist = !alien && S.aic.rep && lvl(S, e.o, "ai") >= 1 ? 700 : 260;
      for (const f of S.hum) {
        if (!f.dead && !f.inside && f !== e && helps(d, f)) {
          const dd = Math.hypot(f.x - e.x, f.y - e.y);
          if (dd < bestDist) {
            bestDist = dd;
            e.sg = f.id;
          }
        }
      }
    }
    const f = e.sg ? S.byid.get(e.sg) ?? null : null;
    if (f && !f.dead && f.hp < f.mh) {
      gx = f.x;
      gy = f.y;
      stop = 40;
    }
  }
  if (gx !== null) {
    const arrived = advance(S, e, d, gx, gy, stop, dt, alien);
    if (arrived && (kind === "move" || kind === "amove")) e.ord = null;
    else if (arrived && kind === "patrol" && order) {
      const tx = order.x ?? 0;
      const ty = order.y ?? 0;
      order.x = order.ax ?? 0;
      order.y = order.ay ?? 0;
      order.ax = tx;
      order.ay = ty;
      e.path = null;
    }
  }
  e.x = clamp(e.x, 4, MW * TS - 4);
  e.y = clamp(e.y, 4, MH * TS - 4);
  if (!alien && FUEL[d.cl] && !S.cheats.inf && Math.hypot(e.x - ox, e.y - oy) > 0.05) {
    const R = S.res[resIdx(S, e.o)]!;
    R.f = Math.max(0, R.f - FUEL[d.cl]! * dt);
  }
}

const nearOwn = (S: GameState, c: Vec): boolean => {
  for (const b of S.hum) if (b.k === "b" && Math.hypot(b.x - c.x, b.y - c.y) < 300) return true;
  return false;
};

function advance(
  S: GameState,
  e: Entity,
  d: EntityDef,
  gx: number,
  gy: number,
  stop: number,
  dt: number,
  ign: boolean,
): boolean {
  const dx = gx - e.x;
  const dy = gy - e.y;
  const ds = Math.hypot(dx, dy);
  if (ds <= stop) return true;
  const sp = d.sp * (e.sm || 1) * dt;
  if (d.d === "a") {
    e.a = Math.atan2(dy, dx);
    const m = Math.min(sp, ds);
    e.x += (dx / ds) * m;
    e.y += (dy / ds) * m;
    return false;
  }
  const moved = e.gx === undefined ? 1e9 : Math.hypot(e.gx - gx, (e.gy ?? 0) - gy);
  if (!e.path || (e.rp <= 0 && (moved > 40 || !e.path.length))) {
    if (S.pathBudget > 0) {
      S.pathBudget -= 1;
      e.path = findPath(S, d.d, e.x, e.y, gx, gy, ign) ?? [];
      e.gx = gx;
      e.gy = gy;
      e.rp = 0.7 + S.rng() * 0.6;
    } else if (!e.path) return false;
  }
  const path = e.path;
  if (!path) return false;
  while (path.length > 1 && los(S, d.d, e.x, e.y, path[1]!.x, path[1]!.y, ign)) path.shift();
  if (!path.length) return false;
  const wp = path[0]!;
  const wx = wp.x - e.x;
  const wy = wp.y - e.y;
  const wd = Math.hypot(wx, wy);
  e.a = Math.atan2(wy, wx);
  if (wd <= sp) {
    e.x = wp.x;
    e.y = wp.y;
    path.shift();
  } else {
    e.x += (wx / wd) * sp;
    e.y += (wy / wd) * sp;
  }
  return false;
}

function nudge(S: GameState, e: Entity, dx: number, dy: number): void {
  const d = DEFS[e.t]!;
  const nx = clamp(e.x + dx, 4, MW * TS - 4);
  const ny = clamp(e.y + dy, 4, MH * TS - 4);
  if (d.d === "a" || walk(S, d.d, cellAt(nx, ny), e.tm === "a")) {
    e.x = nx;
    e.y = ny;
  }
}

function separate(S: GameState): void {
  const list = S.ents;
  const n = list.length;
  for (let i = 0; i < n; i += 1) {
    const a = list[i]!;
    if (a.k !== "u" || a.dead || a.inside) continue;
    const da = DEFS[a.t]!;
    for (let j = i + 1; j < n; j += 1) {
      const b = list[j]!;
      if (b.k !== "u" || b.dead || b.inside) continue;
      const db = DEFS[b.t]!;
      if (da.d !== db.d) continue;
      const dx = b.x - a.x;
      if (dx > 40 || dx < -40) continue;
      const dy = b.y - a.y;
      if (dy > 40 || dy < -40) continue;
      const min = (da.z + db.z) * 0.8;
      const dist2 = dx * dx + dy * dy;
      if (dist2 >= min * min || dist2 < 0.0001) continue;
      const dist = Math.sqrt(dist2);
      const push = (min - dist) * 0.25;
      const ux = (dx / dist) * push;
      const uy = (dy / dist) * push;
      nudge(S, a, -ux, -uy);
      nudge(S, b, ux, uy);
    }
  }
}

function runResearch(S: GameState, dt: number): void {
  for (let ri = 0; ri < 2; ri += 1) {
    const q = S.rq[ri];
    if (!q) continue;
    let labs = 0;
    for (const e of S.hum) if (e.t === "rl" && e.prog >= 1 && (S.shared || e.o === ri)) labs += 1;
    if (!labs) continue;
    q.left -= dt * (S.cheats.inst ? 12 : 1) * (1 + 0.5 * (labs - 1)) * (S.res[ri]!.e <= 0.5 ? 0.4 : 1);
    if (q.left <= 0) {
      S.rs[ri]![q.t] = q.lvl ?? (S.rs[ri]![q.t] ?? 0) + 1;
      S.rq[ri] = null;
      say(S, "Research complete: " + RESEARCH[q.t]!.name + " Lv" + (S.rs[ri]![q.t] ?? 0));
    }
  }
}

/* ---------------------------------- waves --------------------------------- */

function pickKind(S: GameState, n: number): WaveKind {
  const ms = S.ms;
  const level = S.levelDef;
  if (level?.waves?.[n - 1]) return level.waves[n - 1]!;
  if (ms.k === "boss" && n === ms.bw) return "boss";
  if (n % 10 === 0) return "boss";
  if (ms.k === "naval" && n % 2 === 0) return "naval";
  if (ms.k === "airbase" && n % 2 === 1 && n > 1) return "air";
  if (n % 5 === 0) return "elite";
  if (n >= 3 && n % 4 === 3) return "naval";
  if (n >= 2 && n % 3 === 2) return "air";
  if (n >= 4 && n % 4 === 0) return "multi";
  if (n > 1 && n % 6 === 1) return "swarm";
  return n % 7 === 0 ? "random" : "ground";
}

const toPx = (q: Vec): Vec => ({ x: (q.x + 0.5) * TS, y: (q.y + 0.5) * TS });

function planWave(S: GameState, kind: WaveKind): WavePlan {
  const n = S.wave.n + 1;
  const ms = S.ms;
  const W = MW * TS;
  const H = MH * TS;
  const edge = (): Vec => {
    const side = (S.rng() * 4) | 0;
    const r = S.rng();
    return side === 0 ? { x: r * W, y: 0 } : side === 1 ? { x: W, y: r * H } : side === 2 ? { x: 0, y: r * H } : { x: r * W, y: H };
  };
  const plan: WavePlan = {
    l: shuffleR(S.rng, S.map.land).map(toPx),
    s: shuffleR(S.rng, S.map.sea).map(toPx),
    a: [edge(), edge()],
    dm: "",
    bt: "",
    u: "",
    m: [],
  };
  if (kind === "random") plan.dm = pickR(S.rng, ["l", "l", "a", "s"] as const);
  if (kind === "boss") plan.bt = ms.boss || ["cb", "qa", "ho"][((n / 10) | 0) % 3]!;
  plan.u =
    {
      ground: "l",
      naval: n >= 5 ? "sl" : "s",
      air: "a",
      multi: n >= 6 ? "la" : "l",
      swarm: "la",
      elite: "la",
      random: plan.dm,
      boss: plan.bt && DEFS[plan.bt]!.d === "a" ? "la" : "l",
    }[kind] ?? "l";
  if (plan.u.includes("l")) plan.m.push(...plan.l.slice(0, kind === "multi" ? Math.min(3, plan.l.length) : 1));
  if (plan.u.includes("s")) plan.m.push(plan.s[0]!);
  if (plan.u.includes("a")) plan.m.push(plan.a[0]!);
  return plan;
}

function waves(S: GameState, dt: number): void {
  const W = S.wave;
  const ms = S.ms;
  const df = DIFFICULTY[S.cfg.diff];
  const intervalMul = S.levelDef?.intervalMul ?? 1;
  if (ms.fin && W.n >= ms.tot) return;
  W.timer -= dt;
  if (W.timer <= 14 && !W.plan) W.plan = planWave(S, W.kind);
  if (W.timer <= 8 && W.w !== W.n) {
    W.w = W.n;
    const reveal = S.hum.some((e) => e.t === "rs" && e.prog >= 1) || S.cheats.reveal;
    say(S, "Wave " + (W.n + 1) + " incoming" + (reveal ? ": " + WAVE_KINDS[W.kind] : "!"));
  }
  if (W.timer <= 0) {
    W.n += 1;
    launchWave(S, W.kind, W.n, W.plan);
    W.plan = null;
    W.lt = S.t;
    W.kind = pickKind(S, W.n + 1);
    W.timer = Math.max(26, 52 - W.n * 1.1) * df.i * intervalMul;
  }
}

function launchWave(S: GameState, kind: WaveKind, n: number, planned: WavePlan | null): void {
  const df = DIFFICULTY[S.cfg.diff];
  const ms = S.ms;
  const base = S.map.hq[0]!;
  const waveMul = S.levelDef?.waveMul ?? 1;
  const budget = (5 + 3.2 * Math.pow(n, 1.15)) * df.w * waveMul;
  const plan = planned ?? planWave(S, kind);
  let li = 0;
  let si = 0;
  let ai = 0;
  const landAt = (): Vec => plan.l[li++ % plan.l.length] ?? { x: 0, y: 0 };
  const seaAt = (): Vec => plan.s[si++ % plan.s.length] ?? { x: 0, y: 0 };
  const airAt = (): Vec => plan.a[ai++ % plan.a.length] ?? { x: 0, y: 0 };
  const where = (p: Vec): string => dirName(p.x - (base.x + 0.5) * TS, p.y - (base.y + 0.5) * TS);
  const group = (dom: Domain, budgetIn: number, p: Vec, elite = false, maxThreat = 0): void => {
    let budgetLeft = budgetIn;
    const pool = Object.values(DEFS)
      .filter(
        (u) =>
          u.tm === "a" &&
          u.k === "u" &&
          !u.boss &&
          u.d === dom &&
          (u.tr ?? 0) <= n + (elite ? 1 : 0) &&
          (u.th ?? 0) <= (maxThreat || 99),
      )
      .sort((a, b) => (a.th ?? 0) - (b.th ?? 0));
    let count = 0;
    while (budgetLeft >= 1 && pool.length && count < 90) {
      const affordable = pool.filter((u) => (u.th ?? 0) * (u.sw ?? 1) <= budgetLeft + 1);
      if (!affordable.length) break;
      const u = affordable[Math.floor(Math.pow(S.rng(), 0.6) * affordable.length)]!;
      const size = u.sw ?? 1;
      budgetLeft -= (u.th ?? 0) * size;
      for (let j = 0; j < size; j += 1) {
        let x = p.x + (S.rng() - 0.5) * 90;
        let y = p.y + (S.rng() - 0.5) * 90;
        if (u.d !== "a") {
          const c = nearestCell(S, u.d, cellAt(x, y), true, 6);
          if (c < 0) continue;
          x = cxOf(c);
          y = cyOf(c);
        }
        mkAlien(S, u.id, x, y, n, elite);
        count += 1;
      }
    }
  };
  let firstPoint: Vec;
  switch (kind) {
    case "naval":
      firstPoint = seaAt();
      group("s", budget * 1.1, firstPoint);
      if (n >= 5) group("l", budget * 0.3, landAt());
      break;
    case "air":
      firstPoint = airAt();
      group("a", budget, firstPoint);
      if (n >= 4 && S.rng() < 0.5) group("a", budget * 0.5, airAt());
      break;
    case "multi": {
      const points = plan.l.slice(0, Math.min(3, plan.l.length));
      firstPoint = points[0] ?? { x: 0, y: 0 };
      points.forEach((p) => group("l", (budget / points.length) * 1.1, p));
      if (n >= 6) group("a", budget * 0.3, airAt());
      break;
    }
    case "swarm":
      firstPoint = landAt();
      group("l", budget * 1.4, firstPoint, false, 2);
      group("a", budget * 0.5, airAt(), false, 2);
      break;
    case "elite":
      firstPoint = landAt();
      group("l", budget * 0.8, firstPoint, true);
      group("a", budget * 0.3, airAt(), true);
      break;
    case "random": {
      const dom = plan.dm || "l";
      firstPoint = dom === "a" ? airAt() : dom === "s" ? seaAt() : landAt();
      group(dom, budget * 0.8, firstPoint);
      break;
    }
    case "boss": {
      const bossType = plan.bt || (ms.k === "boss" ? ms.boss : ["cb", "qa", "ho"][((n / 10) | 0) % 3]!);
      const air = DEFS[bossType]!.d === "a";
      firstPoint = air ? airAt() : landAt();
      mkAlien(S, bossType, firstPoint.x, firstPoint.y, n, false);
      ms.bs = 1;
      group("l", budget * 0.5, landAt());
      if (air) group("a", budget * 0.3, airAt());
      break;
    }
    default:
      firstPoint = landAt();
      group("l", budget, firstPoint);
  }
  say(S, "Wave " + n + ": " + WAVE_KINDS[kind] + " from " + where(firstPoint));
}

/* --------------------------------- missions -------------------------------- */

function missions(S: GameState, dt: number): void {
  const ms = S.ms;
  if (S.over) return;
  if (!S.hum.some((e) => e.t === "hq")) {
    endGame(S, "lose", "HQ destroyed. The invasion succeeded.");
    return;
  }
  if (ms.prot && !S.hum.some((e) => e.t === ms.prot && e.prog >= 1)) {
    endGame(S, "lose", (ms.prot === "ns" ? "Naval Shipyard" : "Airbase") + " destroyed.");
    return;
  }
  for (const c of S.caps) {
    if (c.done) {
      for (let i = 0; i < S.res.length; i += 1) {
        S.res[i]!.c += ((1.5 * dt) / (S.shared ? 1 : 2)) * (S.shared ? (i === 0 ? 1 : 0) : 1);
      }
      continue;
    }
    let humans = 0;
    let aliens = 0;
    for (const e of S.hum) {
      if (e.k === "u" && DEFS[e.t]!.d === "l" && !e.inside && Math.hypot(e.x - c.x, e.y - c.y) < 72) humans += 1;
    }
    for (const e of S.ali) if (Math.hypot(e.x - c.x, e.y - c.y) < 72) aliens += 1;
    if (humans && !aliens) c.p = Math.min(1, c.p + dt / 8);
    else if (aliens && !humans) c.p = Math.max(0, c.p - dt / 10);
    if (c.p >= 1) {
      c.done = 1;
      say(S, "Strategic location captured!");
    }
  }
  const raiders = (): boolean => S.ali.some((a) => a.ord && a.ord.k === "assault");
  switch (ms.k) {
    case "survive":
    case "naval":
    case "airbase":
      if (S.wave.n >= ms.tot && (!raiders() || S.t - S.wave.lt > 100)) endGame(S, "win", "All waves held!");
      break;
    case "hive":
      if (!S.ali.some((a) => a.t === "hive" && !a.dead)) endGame(S, "win", "All Alien Hives destroyed!");
      break;
    case "queen":
      if (!S.ali.some((a) => a.qq && !a.dead)) endGame(S, "win", "Queen Alien slain!");
      break;
    case "boss":
      if (ms.bs && !S.ali.some((a) => DEFS[a.t]!.boss && !a.dead)) endGame(S, "win", "Alien boss defeated!");
      break;
    case "capture":
      if (S.caps.every((c) => c.done)) endGame(S, "win", "All strategic locations captured!");
      break;
  }
}

function endGame(S: GameState, result: "win" | "lose", message: string): void {
  if (S.over) return;
  S.over = result;
  S.omsg = message;
  S.score = S.wave.n * 100 + S.kills * 5 + (result === "win" ? 1000 + Math.max(0, 600 - Math.round(S.t)) : 0);
  S.stars = result === "win" ? 1 + (S.lostU + S.lostB <= 15 ? 1 : 0) + (S.cheated ? 0 : 1) : 0;
  say(S, message);
}

/* ---------------------------- helpers for views --------------------------- */

export const myResources = (S: GameState, owner: number): Resources => S.res[S.shared ? 0 : owner]!;

export function netPower(S: GameState, owner: number): number {
  let net = 0;
  for (const e of S.ents) {
    if (e.k !== "b" || e.tm !== "h" || e.prog < 1 || e.dead || (!S.shared && e.o !== owner)) continue;
    const d = DEFS[e.t]!;
    net += (d.inc?.e ? d.inc.e * (1 + 0.3 * (e.lv || 0)) : 0) - (d.up ?? 0);
  }
  return net;
}

export function hasRadar(S: GameState, owner: number): boolean {
  if (S.cheats.reveal) return true;
  return (
    S.ents.some((e) => e.t === "rs" && e.prog >= 1 && e.tm === "h" && !e.dead) &&
    myResources(S, owner).e > 0.5
  );
}

export function bestProducer(S: GameState, unit: string, owner: number): Entity | null {
  let best: Entity | null = null;
  for (const e of S.ents) {
    if (
      e.k === "b" &&
      !e.dead &&
      e.tm === "h" &&
      (S.shared || e.o === owner) &&
      e.prog >= 1 &&
      DEFS[e.t]!.pr?.includes(unit) &&
      (!best || e.q.length < best.q.length)
    ) {
      best = e;
    }
  }
  return best;
}

export function availableUnit(S: GameState, id: string, owner: number): string {
  const d = DEFS[id];
  if (!d) return "Unknown unit";
  if (d.rq && lvl(S, owner, d.rq[0]) < d.rq[1]) return "Requires " + RESEARCH[d.rq[0]]!.name + " Lv" + d.rq[1];
  if (!bestProducer(S, id, owner)) {
    const producer = ["hq", "bk", "vf", "ab", "ns"].find((b) => DEFS[b]!.pr?.includes(id));
    return "Requires " + (producer ? DEFS[producer]!.n : "a producer");
  }
  return afford(S, myResources(S, owner), d.c) ? "" : "Not enough resources";
}

export function availablePower(S: GameState, id: string, owner: number): string {
  const power = POWERS[id];
  if (!power) return "Unknown power";
  const ri = S.shared ? 0 : owner;
  const remaining = Math.ceil((S.pw[ri]?.[id] ?? 0) - S.t);
  if (!S.ents.some((e) => e.t === "rs" && e.prog >= 1 && e.tm === "h" && (S.shared || e.o === owner))) return "Requires Radar Station";
  if (remaining > 0) return "Cooldown " + remaining + "s";
  if (!afford(S, myResources(S, owner), power.cost)) return "Not enough resources";
  return "";
}

export function researchState(S: GameState, id: string, owner: number): { level: number; next: number; why: string; running: boolean; pct: number } {
  const ri = S.shared ? 0 : owner;
  const level = S.rs[ri]?.[id] ?? 0;
  const next = level + 1;
  const current = S.rq[ri];
  const prereq = RESEARCH_PREREQ[id]?.[next];
  let why = "";
  if (level >= 3) why = "Maximum";
  else if (current) why = current.t === id ? "Researching" : "Another research in progress";
  else if (prereq && lvl(S, owner, prereq[0]) < prereq[1]) why = "Requires " + RESEARCH[prereq[0]]!.name + " Lv" + prereq[1];
  else if (!S.ents.some((e) => e.t === "rl" && e.prog >= 1 && (S.shared || e.o === owner))) why = "Requires Research Lab";
  else if (!afford(S, myResources(S, owner), researchCost(id, next))) why = "Not enough resources";
  return { level, next, why, running: current?.t === id, pct: current?.t === id ? Math.round((1 - current.left / current.total) * 100) : 0 };
}

export function nextHint(S: GameState, owner: number): string {
  if (S.t > 900) return "";
  const mine = (e: Entity): boolean => e.tm === "h" && !e.dead && (S.shared || e.o === owner);
  const has = (t: string): boolean => S.ents.some((e) => e.t === t && mine(e));
  if (!has("pg")) return "Step 1: build a Power Generator (Build menu).";
  if (!has("rf")) return "Step 2: build a Resource Factory, ideally near M/F nodes.";
  if (!has("bk")) return "Step 3: build a Barracks to train troops.";
  if (S.ents.filter((e) => e.k === "b" && DEFS[e.t]!.dmg > 0 && mine(e)).length < 3) return "Place turrets (Defense menu) toward the alien approach.";
  if (!has("rl")) return "Build a Research Lab to unlock new technology.";
  if (!has("rs")) return "Radar Station: wave warnings, alien minimap and Commander Powers.";
  return "";
}

export function objectiveText(S: GameState): string {
  const ms = S.ms;
  const n = S.wave.n;
  switch (ms.k) {
    case "survive":
      return "Defend HQ: wave " + Math.min(n, ms.tot) + "/" + ms.tot;
    case "naval":
      return "Protect Naval Shipyard: wave " + Math.min(n, ms.tot) + "/" + ms.tot;
    case "airbase":
      return "Protect Airbase: wave " + Math.min(n, ms.tot) + "/" + ms.tot;
    case "hive":
      return "Destroy Alien Hive (" + S.ents.filter((e) => e.t === "hive" && !e.dead).length + " left)";
    case "queen":
      return "Kill the Queen Alien inside the hive";
    case "boss":
      return ms.bs ? "Eliminate the alien boss" : "Alien boss arrives at wave " + ms.bw;
    case "capture":
      return "Capture strategic locations " + S.caps.filter((c) => c.done).length + "/" + S.caps.length;
  }
}
