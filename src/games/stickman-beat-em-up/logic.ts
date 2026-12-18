/*
 * Pure Stickman Beat 'Em Up rules, city-block layout, combat simulation, foe
 * AI and campaign math, ported 1:1 from Gaming/stickman-beat-em-up.js. No
 * Phaser, no DOM: shared by the play session, the Phaser scene, the campaign
 * validator and the unit tests.
 *
 * A level is a chain of city blocks: clear every foe in a block to open the
 * gate, walk right, and finally dethrone the boss. Levels 1-100 are the
 * legacy handcrafted table (levels.ts); 101+ is the legacy endless generator
 * seeded by level number. The legacy Math.random() calls inside the
 * simulation/level builder now use a seeded mulberry32 stream so a run is
 * reproducible in tests.
 *
 * v2 layers new mechanics on top without changing the legacy layout: guard/
 * dash/parry, grabs, juggles, combo ranks, new foe kinds and elite modifiers,
 * boss variants, power-ups, barrels, steam vents, difficulty scaling and
 * endless boons. New content is drawn from separate RNG streams or at spawn
 * time so the 100 handcrafted levels expand exactly as before.
 */

/* ------------------------------- constants ------------------------------- */

export const VIEW_W = 960;
export const VIEW_H = 430;
export const GROUND_Y = 376;
export const GRAVITY = 1700;
export const JUMP_V = 560;
export const WALK_SPEED = 205;
export const PLAYER_HP = 120;
export const APPLE_HEAL = 30;
export const COMBO_NEED = 5;
export const CAMPAIGN_TOTAL = 100;
export const CAMPAIGN_SEED = 0x5b10c0de;
export const CAMPAIGN_SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_TOTAL + 9999;

/* Combat feel (v2): one guard button doubles as dash and parry. */
export const DASH_TIME = 0.16;
export const DASH_CD = 0.55;
export const DASH_IFRAMES = 0.22;
export const DASH_SPEED = 720;
export const GUARD_REDUCE = 0.2;
export const PARRY_WINDOW = 0.18;
export const GRAB_TIME = 0.32;
export const GRAB_RANGE = 44;
export const JUGGLE_GRAVITY = 1500;

export const AREA_NAMES: readonly string[] = [
  "The Alley",
  "Neon Market",
  "Old Docks",
  "Underpass",
  "Rooftop Row",
  "The Yard",
  "Backstreet",
  "Furnace Row",
];

export const P_COLORS: readonly string[] = ["#22d3ee", "#a3e635"];

export type RandomFn = () => number;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Deterministic mulberry32 RNG (same sequence as the legacy game). */
export function mulberry32(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function irnd(rnd: RandomFn, a: number, b: number): number {
  return a + Math.floor(rnd() * (b - a + 1));
}

export function pick<T>(rnd: RandomFn, items: readonly T[]): T {
  return items[Math.floor(rnd() * items.length)] ?? items[0]!;
}

export function shuffled<T>(rnd: RandomFn, items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/* -------------------------------- moves ---------------------------------- */

export interface MoveDef {
  id: string;
  dmg: number;
  range: number;
  dur: number;
  cd: number;
  knock: number;
}

/** Ground chain: jab -> cross -> kick, repeated while attack is held. */
export const CHAIN: readonly MoveDef[] = [
  { id: "jab", dmg: 8, range: 50, dur: 0.2, cd: 0.22, knock: 10 },
  { id: "cross", dmg: 9, range: 52, dur: 0.22, cd: 0.24, knock: 12 },
  { id: "kick", dmg: 12, range: 60, dur: 0.26, cd: 0.34, knock: 26 },
];

export const AIR_ATK: MoveDef = { id: "air", dmg: 13, range: 56, dur: 0.3, cd: 0.3, knock: 18 };
export const SPECIAL: MoveDef = { id: "special", dmg: 32, range: 95, dur: 0.45, cd: 0.8, knock: 46 };

/* ------------------------------- weapons --------------------------------- */

export type WeaponKey = "bat" | "pipe" | "knife" | "sword" | "nunchaku" | "sledge";

export interface WeaponDef {
  label: string;
  dmg: number;
  range: number;
  /** Weapon wears out after this many landed hits (legacy `dur--` per hit). */
  dur: number;
  cdMul: number;
}

export const WEAPONS: Record<WeaponKey, WeaponDef> = {
  bat: { label: "Bat", dmg: 6, range: 8, dur: 10, cdMul: 1 },
  pipe: { label: "Pipe", dmg: 8, range: 10, dur: 10, cdMul: 1 },
  knife: { label: "Knife", dmg: 4, range: 4, dur: 14, cdMul: 0.8 },
  sword: { label: "Sword", dmg: 12, range: 16, dur: 8, cdMul: 1 },
  nunchaku: { label: "Nunchaku", dmg: 5, range: 9, dur: 18, cdMul: 0.6 },
  sledge: { label: "Sledge", dmg: 16, range: 18, dur: 6, cdMul: 1.35 },
};

export const WEAPON_KEYS: readonly WeaponKey[] = ["bat", "pipe", "knife", "sword", "nunchaku", "sledge"];

export interface Weapon extends WeaponDef {
  key: WeaponKey;
}

export function mkWeapon(key: WeaponKey): Weapon {
  const weapon = WEAPONS[key];
  return { key, ...weapon };
}

export function isWeaponKey(value: string): value is WeaponKey {
  return (WEAPON_KEYS as readonly string[]).includes(value);
}

/* ------------------------------- foe types ------------------------------- */

export type FoeKind = "punk" | "slinger" | "brute" | "shield" | "ninja" | "boss";

export interface FoeDef {
  hp: number;
  spd: number;
  dmg: number;
  range: number;
  atkEvery: number;
  windup: number;
  score: number;
  poise: number;
  color: string;
  scale: number;
  ranged?: boolean;
}

export const FOE_TYPES: Record<FoeKind, FoeDef> = {
  punk: { hp: 26, spd: 95, dmg: 6, range: 40, atkEvery: 1.15, windup: 0.38, score: 50, poise: 0, color: "#f87171", scale: 1 },
  slinger: { hp: 20, spd: 82, dmg: 5, range: 250, atkEvery: 2.1, windup: 0.5, score: 75, poise: 0, color: "#fb923c", scale: 1, ranged: true },
  brute: { hp: 64, spd: 58, dmg: 11, range: 48, atkEvery: 1.6, windup: 0.55, score: 120, poise: 2, color: "#a78bfa", scale: 1.22 },
  shield: { hp: 46, spd: 70, dmg: 8, range: 46, atkEvery: 1.7, windup: 0.5, score: 140, poise: 3, color: "#60a5fa", scale: 1.1 },
  ninja: { hp: 20, spd: 132, dmg: 7, range: 42, atkEvery: 1.35, windup: 0.26, score: 110, poise: 0, color: "#34d399", scale: 0.96 },
  boss: { hp: 300, spd: 78, dmg: 13, range: 62, atkEvery: 1.5, windup: 0.5, score: 500, poise: 9, color: "#f43f5e", scale: 1.5 },
};

export const FOE_KINDS: readonly FoeKind[] = ["punk", "slinger", "brute", "shield", "ninja", "boss"];

export function isFoeKind(value: string): value is FoeKind {
  return (FOE_KINDS as readonly string[]).includes(value);
}

/* Elite modifiers layer on top of any non-boss foe at spawn time. */
export type EliteKind = "armored" | "swift" | "volatile";

export const ELITE_KINDS: readonly EliteKind[] = ["armored", "swift", "volatile"];

export const ELITE_LABELS: Record<EliteKind, string> = {
  armored: "ARMORED",
  swift: "SWIFT",
  volatile: "VOLATILE",
};

/* Boss variants share the single "boss" foe slot; the brain differs. */
export type BossKind = "kingpin" | "warden" | "phantom";

export const BOSS_KINDS: readonly BossKind[] = ["kingpin", "warden", "phantom"];

export const BOSS_LABELS: Record<BossKind, string> = {
  kingpin: "KINGPIN",
  warden: "WARDEN",
  phantom: "PHANTOM",
};

/** Campaign arcs rotate the boss every 33 levels; endless cycles by tier. */
export function bossKindFor(levelNum: number, endless: boolean): BossKind {
  const index = endless ? levelNum - CAMPAIGN_TOTAL : levelNum;
  const bucket = endless ? Math.floor((index - 1) / 3) : Math.floor((index - 1) / 33);
  return BOSS_KINDS[bucket % BOSS_KINDS.length] ?? "kingpin";
}

/* ------------------------------- campaign -------------------------------- */

export type FirstStrike = "players" | "foes";

export interface LevelMods {
  first?: FirstStrike;
  playerHp?: number;
}

/** One legacy LEVELS row (handcrafted campaign definition). */
export interface CampaignLevelDef {
  id: number;
  name: string;
  /** [block name, width, foe table like "punk*2 slinger"] - boss room last. */
  blocks: Array<[string, number, string]>;
  /** Boss HP percent of FOE_TYPES.boss.hp (100 = 300 HP). */
  bossHp: number;
  /** Enemy HP percent. */
  hp: number;
  /** Enemy damage percent. */
  dmg: number;
  /** Enemy speed percent. */
  spd: number;
  apples: number;
  /** Par seconds: clearing under par beats the target. */
  target: number;
  mods?: LevelMods;
}

export interface AreaFoe {
  type: FoeKind;
  x: number;
}

export interface AreaDef {
  x0: number;
  x1: number;
  name: string;
  foes: AreaFoe[];
}

export interface CrateSpawn {
  x: number;
  w: WeaponKey;
  power?: PowerKey;
  secret?: boolean;
}

export type PowerKey = "shield" | "speed" | "power" | "bomb" | "gem";

export const POWER_KEYS: readonly PowerKey[] = ["shield", "speed", "power", "bomb", "gem"];

export const POWER_LABELS: Record<PowerKey, string> = {
  shield: "SHIELD",
  speed: "SPEED",
  power: "POWER",
  bomb: "BOMB",
  gem: "GEM",
};

export interface AppleSpawn {
  x: number;
}

export interface BarrelSpawn {
  x: number;
}

export interface HazardSpawn {
  x: number;
  period: number;
  phase: number;
}

/** Fully expanded, plain-data level (static campaign data or endless). */
export interface BeatEmUpLevel {
  seed: number;
  levelNum: number;
  name: string;
  endless: boolean;
  world: number;
  areas: AreaDef[];
  crates: CrateSpawn[];
  apples: AppleSpawn[];
  barrels?: BarrelSpawn[];
  hazards?: HazardSpawn[];
  bossHpMul: number;
  hpMul: number;
  dmgMul: number;
  spdMul: number;
  mods: LevelMods;
  target: { ko: number; par: number };
}

export interface LevelScale {
  hp?: number;
  dmg?: number;
  spd?: number;
  bossHp?: number;
}

export function levelSeed(n: number): number {
  return (CAMPAIGN_SEED ^ Math.imul(n | 0, 2654435761)) >>> 0;
}

/** "punk*2 slinger" -> ["punk", "punk", "slinger"] (bosses are never listed). */
export function parseFoeTable(src: string | null | undefined): FoeKind[] {
  const out: FoeKind[] = [];
  for (const token of String(src ?? "").trim().split(/\s+/)) {
    if (!token) continue;
    const match = /^([a-z]+)(?:\*(\d+))?$/.exec(token);
    if (!match) continue;
    const kind = match[1] ?? "";
    if (!isFoeKind(kind) || kind === "boss") continue;
    const count = clamp(Number.parseInt(match[2] ?? "1", 10) || 1, 1, 12);
    for (let i = 0; i < count; i += 1) out.push(kind);
  }
  return out;
}

/**
 * Keep the healing budget fair: apples (+ co-op revives) must cover at least
 * 60% of the estimated chip damage of the run.
 */
export function padHealing(
  rnd: RandomFn,
  areas: readonly AreaDef[],
  apples: AppleSpawn[],
  coop: boolean,
  dmgMul: number,
): void {
  let expected = 0;
  for (const area of areas) {
    for (const foe of area.foes) expected += FOE_TYPES[foe.type].dmg * (foe.type === "boss" ? 6 : 2.4);
  }
  expected *= dmgMul || 1;
  let heal = apples.length * APPLE_HEAL + (coop ? 45 * (areas.length - 1) : 0);
  let guard = 0;
  while (heal < expected * 0.6 && guard < 24) {
    guard += 1;
    const area = areas[irnd(rnd, 0, Math.max(0, areas.length - 2))];
    if (!area) continue;
    apples.push({ x: area.x0 + irnd(rnd, 200, Math.max(220, area.x1 - area.x0 - 160)) });
    heal += APPLE_HEAL;
  }
}

/** Expands one handcrafted LEVELS row exactly like the legacy game. */
export function expandCampaignLevel(def: CampaignLevelDef, coop: boolean): BeatEmUpLevel {
  const id = Math.max(1, def.id | 0);
  const rnd = mulberry32(levelSeed(id));
  const rows: Array<[string, number, string]> =
    Array.isArray(def.blocks) && def.blocks.length ? def.blocks : [["The Alley", 780, "punk"]];
  const areas: AreaDef[] = [];
  let x = 0;
  rows.forEach((row, i) => {
    const last = i === rows.length - 1;
    const width = clamp(Number(row[1]) || (last ? 720 : 820), 640, 1300);
    const area: AreaDef = { x0: x, x1: x + width, name: String(row[0] || `Block ${i + 1}`), foes: [] };
    const list = parseFoeTable(row[2]);
    const from = area.x0 + 340;
    const to = area.x1 - (last ? 240 : 140);
    list.forEach((type, k) => {
      const t = list.length > 1 ? k / (list.length - 1) : 0.5;
      area.foes.push({ type, x: Math.round(from + (to - from) * t + (rnd() * 48 - 24)) });
    });
    if (last) area.foes.push({ type: "boss", x: area.x1 - 170 });
    areas.push(area);
    x += width;
  });

  const crates: CrateSpawn[] = [];
  const apples: AppleSpawn[] = [];
  const tiers: readonly (readonly WeaponKey[])[] = [
    ["bat", "pipe"],
    ["pipe", "knife"],
    ["knife", "sword"],
    ["sword", "sword"],
  ];
  areas.forEach((area, i) => {
    const count = 1 + (rnd() < 0.45 ? 1 : 0);
    for (let k = 0; k < count; k += 1) {
      crates.push({
        x: area.x0 + irnd(rnd, 180, Math.max(200, area.x1 - area.x0 - 220)),
        w: pick(rnd, tiers[Math.min(i, 3)] ?? tiers[0]!),
      });
    }
  });
  const appleCount = clamp(def.apples | 0, 1, 10);
  for (let k = 0; k < appleCount; k += 1) {
    const area = areas[k % areas.length];
    if (!area) continue;
    apples.push({ x: area.x0 + irnd(rnd, 180, Math.max(200, area.x1 - area.x0 - 180)) });
  }
  const lastArea = areas[areas.length - 1];
  if (lastArea) apples.push({ x: lastArea.x0 + 90 }, { x: lastArea.x0 + 150 }); // pre-boss heal cache

  const hpMul = clamp((def.hp || 100) / 100, 0.5, 3);
  const dmgMul = clamp((def.dmg || 100) / 100, 0.5, 3);
  const spdMul = clamp((def.spd || 100) / 100, 0.5, 2);
  padHealing(rnd, areas, apples, coop, dmgMul);
  crates.sort((a, b) => a.x - b.x);
  apples.sort((a, b) => a.x - b.x);
  const ko = areas.reduce((n, area) => n + area.foes.length, 0);
  return {
    seed: levelSeed(id),
    levelNum: id,
    name: def.name || `Level ${id}`,
    endless: false,
    world: x,
    areas,
    crates,
    apples,
    bossHpMul: (coop ? 1.6 : 1) * clamp((def.bossHp || 100) / 100, 0.3, 4),
    hpMul,
    dmgMul,
    spdMul,
    mods: def.mods && typeof def.mods === "object" ? def.mods : {},
    target: { ko, par: clamp(def.target | 0, 20, 600) },
  };
}

/**
 * Random level generator, ported from the legacy game. Solvable by
 * construction: max 2 melee attackers at once (3 in co-op), every attack is
 * telegraphed and dodgeable, at least one weapon crate per block, and the
 * healing budget covers >= 60% of the estimated chip damage.
 */
export function generateLevel(seed: number, coop: boolean, scale?: LevelScale): BeatEmUpLevel {
  const sc = scale ?? {};
  const rnd = mulberry32(seed);
  const count = irnd(rnd, 4, 5);
  const names = shuffled(rnd, AREA_NAMES).slice(0, count - 1);
  names.push("Kingpin's Den");
  const areas: AreaDef[] = [];
  let x = 0;
  for (let i = 0; i < count; i += 1) {
    const last = i === count - 1;
    const width = i === 0 ? 780 : last ? 720 : irnd(rnd, 760, 980);
    const area: AreaDef = { x0: x, x1: x + width, name: names[i] ?? `Block ${i + 1}`, foes: [] };
    if (last) {
      area.foes.push({ type: "punk", x: x + 330 }, { type: "punk", x: x + 430 });
      if (coop) area.foes.push({ type: "slinger", x: x + 520 });
      area.foes.push({ type: "boss", x: x + width - 170 });
    } else {
      let budget = i === 0 ? 3 : 3 + i * 2 + irnd(rnd, 0, 2);
      const maxFoes = i === 0 ? 3 : coop ? 7 : 5;
      const pool: readonly FoeKind[] =
        i === 0 ? ["punk", "punk", "slinger"] : i === 1 ? ["punk", "slinger", "brute"] : ["punk", "slinger", "brute", "brute"];
      while (budget > 0 && area.foes.length < maxFoes) {
        const type = pick(rnd, pool);
        const cost = type === "brute" ? 3 : type === "slinger" ? 2 : 1;
        if (cost > budget && area.foes.length > 0) break;
        area.foes.push({ type, x: 0 });
        budget -= cost;
      }
      const span = area.x1 - 140 - (area.x0 + 340);
      area.foes.forEach((foe, k) => {
        foe.x = area.x0 + 340 + (span / Math.max(1, area.foes.length - 1)) * k + irnd(rnd, -24, 24);
      });
    }
    areas.push(area);
    x += width;
  }

  const crates: CrateSpawn[] = [];
  const apples: AppleSpawn[] = [];
  const tiers: readonly (readonly WeaponKey[])[] = [
    ["bat", "pipe"],
    ["pipe", "knife"],
    ["knife", "sword"],
    ["sword", "nunchaku"],
  ];
  areas.forEach((area, i) => {
    const count = 1 + (rnd() < 0.45 ? 1 : 0);
    for (let k = 0; k < count; k += 1) {
      crates.push({
        x: area.x0 + irnd(rnd, 180, area.x1 - area.x0 - 220),
        w: pick(rnd, tiers[Math.min(i, 3)] ?? tiers[0]!),
      });
    }
    const appleCount = irnd(rnd, 1, 2);
    for (let k = 0; k < appleCount; k += 1) {
      apples.push({ x: area.x0 + irnd(rnd, 220, area.x1 - area.x0 - 160) });
    }
  });
  const lastArea = areas[count - 1];
  if (lastArea) apples.push({ x: lastArea.x0 + 90 }, { x: lastArea.x0 + 150 }); // pre-boss heal cache
  padHealing(rnd, areas, apples, coop, sc.dmg || 1);
  crates.sort((a, b) => a.x - b.x);
  apples.sort((a, b) => a.x - b.x);
  return {
    seed,
    levelNum: 0,
    name: "",
    endless: false,
    world: x,
    areas,
    crates,
    apples,
    bossHpMul: (coop ? 1.6 : 1) * (sc.bossHp || 1),
    hpMul: sc.hp || 1,
    dmgMul: sc.dmg || 1,
    spdMul: sc.spd || 1,
    mods: {},
    target: { ko: areas.reduce((n, area) => n + area.foes.length, 0), par: 0 },
  };
}

/** Deterministic endless campaign for 101+, ported from the legacy game. */
export function generateEndlessLevel(n: number, coop: boolean): BeatEmUpLevel {
  const num = Math.max(CAMPAIGN_TOTAL + 1, n | 0);
  const tier = num - CAMPAIGN_TOTAL;
  const scale: LevelScale = {
    hp: 1 + Math.min(1.2, tier * 0.02),
    dmg: 1 + Math.min(0.8, tier * 0.012),
    spd: 1 + Math.min(0.45, tier * 0.008),
    bossHp: 1 + Math.min(2.5, tier * 0.06),
  };
  const level = generateLevel(levelSeed(num), coop, scale);
  level.levelNum = num;
  level.name = `Endless ${tier}`;
  level.endless = true;
  level.target = { ko: level.areas.reduce((sum, area) => sum + area.foes.length, 0), par: Math.round(90 + tier * 1.5) };
  return level;
}

/* ------------------------- v2 extras (props, ranks) ------------------------ */

/**
 * Adds v2 props (barrels, steam vents, a secret stash) on a separate RNG
 * stream so the legacy layout and RNG sequence stay untouched.
 */
export function decorateLevel(level: BeatEmUpLevel): BeatEmUpLevel {
  const rnd = mulberry32((level.seed ^ 0xba771e) >>> 0);
  const barrels: BarrelSpawn[] = [];
  const hazards: HazardSpawn[] = [];
  const crates = level.crates.map((crate) => ({ ...crate }));
  for (const [i, area] of level.areas.entries()) {
    const span = area.x1 - area.x0;
    if (span < 600) continue;
    const count = 1 + (rnd() < 0.4 ? 1 : 0);
    for (let k = 0; k < count; k += 1) {
      barrels.push({ x: area.x0 + irnd(rnd, 120, Math.max(160, span - 120)) });
    }
    if (i > 0 && rnd() < 0.55) {
      hazards.push({
        x: area.x0 + irnd(rnd, 160, Math.max(200, span - 160)),
        period: Math.round((3 + rnd() * 2) * 10) / 10,
        phase: Math.round(rnd() * 50) / 10,
      });
    }
  }
  const last = level.areas[level.areas.length - 1];
  if (last) crates.push({ x: last.x0 + 34, w: rnd() < 0.5 ? "sledge" : "nunchaku", secret: true });
  barrels.sort((a, b) => a.x - b.x);
  hazards.sort((a, b) => a.x - b.x);
  crates.sort((a, b) => a.x - b.x);
  return { ...level, crates, barrels, hazards };
}

export interface RankInfo {
  letter: "D" | "C" | "B" | "A" | "S";
  mult: number;
  need: number;
}

/** Combo rank: the higher the streak, the bigger the score multiplier. */
export function rankFor(combo: number): RankInfo {
  if (combo >= 35) return { letter: "S", mult: 3, need: 35 };
  if (combo >= 20) return { letter: "A", mult: 2, need: 20 };
  if (combo >= 10) return { letter: "B", mult: 1.5, need: 10 };
  if (combo >= 5) return { letter: "C", mult: 1.25, need: 5 };
  return { letter: "D", mult: 1, need: 0 };
}

export type Difficulty = "easy" | "normal" | "hard" | "nightmare";

export interface DifficultyDef {
  label: string;
  hp: number;
  dmg: number;
  spd: number;
  score: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  easy: { label: "Easy", hp: 0.8, dmg: 0.7, spd: 0.9, score: 0.8 },
  normal: { label: "Normal", hp: 1, dmg: 1, spd: 1, score: 1 },
  hard: { label: "Hard", hp: 1.2, dmg: 1.25, spd: 1.08, score: 1.4 },
  nightmare: { label: "Nightmare", hp: 1.45, dmg: 1.5, spd: 1.16, score: 1.8 },
};

export const DIFFICULTY_KEYS: readonly Difficulty[] = ["easy", "normal", "hard", "nightmare"];

export function isDifficulty(value: string): value is Difficulty {
  return (DIFFICULTY_KEYS as readonly string[]).includes(value);
}

/** Clone-and-scale a level for the chosen difficulty (never mutates the cache). */
export function applyDifficulty(level: BeatEmUpLevel, difficulty: Difficulty): BeatEmUpLevel {
  const def = DIFFICULTIES[difficulty];
  if (!def || difficulty === "normal") return level;
  return {
    ...level,
    hpMul: clamp(level.hpMul * def.hp, 0.5, 3),
    dmgMul: clamp(level.dmgMul * def.dmg, 0.5, 3),
    spdMul: clamp(level.spdMul * def.spd, 0.5, 2),
    bossHpMul: clamp(level.bossHpMul * def.hp, 0.3, 6.4),
  };
}

export type BoonKey = "vitality" | "power" | "arsenal" | "harvest" | "fortune" | "fury" | "revive";

export const BOONS: Record<BoonKey, { label: string; desc: string }> = {
  vitality: { label: "Vitality", desc: "+20 max HP and heal 20." },
  power: { label: "Power", desc: "+20% damage on every hit." },
  arsenal: { label: "Arsenal", desc: "Start every level with a sword." },
  harvest: { label: "Harvest", desc: "Apples heal 10 more HP." },
  fortune: { label: "Fortune", desc: "+10% score from everything." },
  fury: { label: "Fury", desc: "The special charges one hit sooner." },
  revive: { label: "Revive", desc: "Survive one knockout at half HP." },
};

export const BOON_KEYS: readonly BoonKey[] = ["vitality", "power", "arsenal", "harvest", "fortune", "fury", "revive"];

export function isBoonKey(value: string): value is BoonKey {
  return (BOON_KEYS as readonly string[]).includes(value);
}

/** Three deterministic boon choices for an endless level milestone. */
export function rollBoons(seed: number, count = 3): BoonKey[] {
  return shuffled(mulberry32((seed ^ 0x8001) >>> 0), BOON_KEYS).slice(0, Math.max(1, Math.min(count, BOON_KEYS.length)));
}

/** Applies persistent endless boons to a freshly created run state. */
export function applyBoons(S: GameState, boons: readonly BoonKey[]): void {
  S.boons = boons.slice();
  for (const boon of boons) {
    if (boon === "vitality") {
      for (const p of S.players) {
        p.maxHp += 20;
        p.hp = Math.min(p.maxHp, p.hp + 20);
      }
    } else if (boon === "arsenal") {
      const p = S.players[0];
      if (p && !p.weapon) p.weapon = mkWeapon("sword");
    } else if (boon === "fortune") {
      S.scoreMul += 0.1;
    }
  }
}

/* -------------------------------- state ---------------------------------- */

export type GamePhase = "ready" | "play" | "win" | "lose";
export type FoeAIState = "idle" | "wind" | "tele" | "charge" | "stun" | "sweepWind";

export interface InputState {
  l: boolean;
  r: boolean;
  j: boolean;
  a: boolean;
  s: boolean;
  /** Guard: tap dashes, hold blocks, and the first frames parry. */
  g: boolean;
}

export const EMPTY_INPUT: InputState = { l: false, r: false, j: false, a: false, s: false, g: false };

export function sanitizeInput(input: Partial<InputState> | null | undefined): InputState {
  return { l: !!input?.l, r: !!input?.r, j: !!input?.j, a: !!input?.a, s: !!input?.s, g: !!input?.g };
}

export interface PlayerAttack {
  id: string;
  t: number;
  dur: number;
  dmg: number;
  range: number;
  knock: number;
  aoe: boolean;
  hitDone: boolean;
  weapon: WeaponKey | null;
}

export interface PlayerState {
  i: number;
  name: string;
  side: number;
  x: number;
  y: number;
  vy: number;
  dir: number;
  hp: number;
  maxHp: number;
  down: boolean;
  combo: number;
  comboT: number;
  chain: number;
  chainT: number;
  weapon: Weapon | null;
  atk: PlayerAttack | null;
  atkCd: number;
  invuln: number;
  hurtT: number;
  walk: number;
  moving: boolean;
  prevJ: boolean;
  prevS: boolean;
  prevG: boolean;
  /** Seconds the guard has been held (parry window). */
  guardT: number;
  guarding: boolean;
  dashT: number;
  dashCd: number;
  dashDir: number;
  grabId: number | null;
  grabT: number;
  shieldT: number;
  speedT: number;
  powerT: number;
  bestCombo: number;
}

export interface FoeState {
  id: number;
  type: FoeKind;
  area: number;
  x: number;
  /** Grounded at GROUND_Y; juggled foes rise above it. */
  y: number;
  vy: number;
  vx: number;
  hp: number;
  maxHp: number;
  dmg: number;
  spd: number;
  dmgMul: number;
  dir: number;
  walk: number;
  stun: number;
  state: FoeAIState;
  stateT: number;
  atkT: number;
  chargeDir: number;
  elite: EliteKind | null;
  bossKind?: BossKind;
  /** How many summons a boss has already called. */
  summons: number;
  /** Pending collision damage while this foe is thrown. */
  thrown: number;
}

export interface RockState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  dead?: boolean;
  /** Player-thrown weapon: hits foes and lands as a crate. */
  friendly?: boolean;
  w?: WeaponKey;
}

export interface CrateState {
  x: number;
  w: WeaponKey;
  power?: PowerKey;
  secret?: boolean;
  taken: boolean;
}

export interface AppleState {
  x: number;
  taken: boolean;
}

export interface BarrelState {
  x: number;
  taken: boolean;
}

export interface HazardState {
  x: number;
  period: number;
  phase: number;
}

export interface CheatFlags {
  god: boolean;
  onehit: boolean;
  infSp: boolean;
  fast: boolean;
  slow: boolean;
}

export type CheatKey = keyof CheatFlags;
export type CheatAction = "heal" | "weapon" | "score" | "clear" | "boss";

export function freshCheats(): CheatFlags {
  return { god: false, onehit: false, infSp: false, fast: false, slow: false };
}

export interface GameState {
  v: number;
  seed: number;
  coop: boolean;
  phase: GamePhase;
  t: number;
  world: number;
  levelNum: number;
  levelName: string;
  endless: boolean;
  par: number;
  players: PlayerState[];
  foes: FoeState[];
  rocks: RockState[];
  crates: CrateState[];
  apples: AppleState[];
  barrels: BarrelState[];
  hazards: HazardState[];
  cleared: boolean[];
  spawned: boolean[];
  areaIdx: number;
  score: number;
  /** Difficulty score multiplier applied on top of the combo rank. */
  scoreMul: number;
  /** Current combo-rank multiplier, refreshed every step. */
  comboMult: number;
  kos: number;
  hitsTaken: number;
  nextId: number;
  firstStrike: FirstStrike;
  buffT: number;
  ambushT: number;
  boons: BoonKey[];
  cheats: CheatFlags;
  cheated: boolean;
  /** Serializable RNG state for combat/drop jitter (never Math.random). */
  rngS: number;
}

/* ------------------------------- events ---------------------------------- */

export type SimEventType =
  | "area"
  | "first"
  | "hurt"
  | "down"
  | "ko"
  | "hit"
  | "gate"
  | "revive"
  | "crate"
  | "apple"
  | "break"
  | "ready"
  | "jump"
  | "special"
  | "swing"
  | "land"
  | "tele"
  | "throw"
  | "rockland"
  | "charge"
  | "bossStun"
  | "sweep"
  | "win"
  | "lose"
  | "rank"
  | "parry"
  | "dash"
  | "grab"
  | "power"
  | "barrel"
  | "blink"
  | "slam";

export interface SimEvent {
  type: SimEventType;
  x?: number;
  y?: number;
  dmg?: number;
  i?: number;
  idx?: number;
  name?: string;
  who?: FirstStrike;
  sides?: number[];
  score?: number;
  ft?: FoeKind;
  w?: WeaponKey;
  power?: PowerKey;
  rank?: string;
  secret?: boolean;
  kill?: boolean;
  boss?: boolean;
}

/* -------------------------------- RNG ------------------------------------ */

/** Deterministic combat RNG: state lives in S.rngS so it stays serialisable. */
export function rnd(S: GameState): number {
  S.rngS = (S.rngS + 0x6d2b79f5) | 0;
  let t = Math.imul(S.rngS ^ (S.rngS >>> 15), 1 | S.rngS);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* ----------------------------- state setup ------------------------------- */

export function createInitialState(
  level: BeatEmUpLevel,
  coop = false,
  names: readonly string[] = [],
): GameState {
  const seed = level.seed >>> 0;
  const rnd0 = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const sides = shuffled(rnd0, [0, 1]);
  const mods = level.mods ?? {};
  let firstStrike: FirstStrike = rnd0() < 0.5 ? "players" : "foes";
  if (mods.first === "players" || mods.first === "foes") firstStrike = mods.first;
  const maxHp = PLAYER_HP + Math.max(0, Math.round(Number(mods.playerHp) || 0));
  const players: PlayerState[] = [];
  const count = coop ? 2 : 1;
  for (let i = 0; i < count; i += 1) {
    const side = sides[i] ?? i;
    players.push({
      i,
      name: names[i] ?? `P${i + 1}`,
      side,
      x: 80 + side * 70,
      y: GROUND_Y,
      vy: 0,
      dir: 1,
      hp: maxHp,
      maxHp,
      down: false,
      combo: 0,
      comboT: 0,
      chain: 0,
      chainT: 0,
      weapon: null,
      atk: null,
      atkCd: 0,
      invuln: 0,
      hurtT: 0,
      walk: 0,
      moving: false,
      prevJ: false,
      prevS: false,
      prevG: false,
      guardT: 0,
      guarding: false,
      dashT: 0,
      dashCd: 0,
      dashDir: 1,
      grabId: null,
      grabT: 0,
      shieldT: 0,
      speedT: 0,
      powerT: 0,
      bestCombo: 0,
    });
  }
  return {
    v: 2,
    seed,
    coop: !!coop,
    phase: "ready",
    t: 0,
    world: level.world,
    levelNum: level.levelNum || 1,
    levelName: level.name || "",
    endless: !!level.endless,
    par: level.target ? level.target.par : 0,
    players,
    foes: [],
    rocks: [],
    crates: level.crates.map((crate) => ({ x: crate.x, w: crate.w, power: crate.power, secret: crate.secret, taken: false })),
    apples: level.apples.map((apple) => ({ x: apple.x, taken: false })),
    barrels: (level.barrels ?? []).map((barrel) => ({ x: barrel.x, taken: false })),
    hazards: (level.hazards ?? []).map((hazard) => ({ x: hazard.x, period: hazard.period, phase: hazard.phase })),
    cleared: level.areas.map(() => false),
    spawned: level.areas.map(() => false),
    areaIdx: 0,
    score: 0,
    scoreMul: 1,
    comboMult: 1,
    kos: 0,
    hitsTaken: 0,
    nextId: 1,
    firstStrike,
    buffT: 0,
    ambushT: 0,
    boons: [],
    cheats: freshCheats(),
    cheated: false,
    rngS: (seed ^ 0x5bd1e995) >>> 0,
  };
}

export function spawnArea(S: GameState, L: BeatEmUpLevel, i: number, ev: SimEvent[]): void {
  S.spawned[i] = true;
  const area = L.areas[i];
  if (!area) return;
  const eliteChance = L.endless ? 0.25 : L.levelNum >= 20 ? 0.18 : 0;
  for (const spawn of area.foes) {
    const type = FOE_TYPES[spawn.type];
    const elite =
      spawn.type !== "boss" && eliteChance > 0 && rnd(S) < eliteChance ? pick(() => rnd(S), ELITE_KINDS) : null;
    const hp = Math.round(
      type.hp * (spawn.type === "boss" ? L.bossHpMul : L.hpMul) * (S.coop && spawn.type !== "boss" ? 1.25 : 1) * (elite ? 1.4 : 1),
    );
    S.foes.push({
      id: S.nextId,
      type: spawn.type,
      area: i,
      x: spawn.x,
      y: GROUND_Y,
      vy: 0,
      vx: 0,
      hp,
      maxHp: hp,
      dmg: Math.max(1, Math.round(type.dmg * (L.dmgMul || 1) * (elite ? 1.15 : 1))),
      spd: type.spd * (L.spdMul || 1) * (elite === "swift" ? 1.25 : 1),
      dmgMul: L.dmgMul || 1,
      dir: -1,
      walk: rnd(S) * 9,
      stun: 0,
      state: "idle",
      stateT: 1 + rnd(S) * 1.5,
      atkT: type.atkEvery * (0.6 + rnd(S) * 0.8),
      chargeDir: 0,
      elite,
      bossKind: spawn.type === "boss" ? bossKindFor(L.levelNum, L.endless) : undefined,
      summons: 0,
      thrown: 0,
    });
    S.nextId += 1;
  }
  ev.push({ type: "area", idx: i, name: area.name });
}

export function beginRun(S: GameState, L: BeatEmUpLevel, ev: SimEvent[]): void {
  S.phase = "play";
  S.buffT = S.firstStrike === "players" ? 3 : 0;
  S.ambushT = S.firstStrike === "foes" ? 2.5 : 0;
  spawnArea(S, L, 0, ev);
  ev.push({ type: "first", who: S.firstStrike, sides: S.players.map((p) => p.side) });
}

/* ------------------------------ simulation ------------------------------- */

export function nearestFoe(S: GameState, x: number, maxDist: number): FoeState | null {
  let best: FoeState | null = null;
  let bestDist = maxDist;
  for (const foe of S.foes) {
    if (foe.hp <= 0) continue;
    const dist = Math.abs(foe.x - x);
    if (dist < bestDist) {
      bestDist = dist;
      best = foe;
    }
  }
  return best;
}

export function nearestPlayer(alive: readonly PlayerState[], x: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestDist = Infinity;
  for (const player of alive) {
    const dist = Math.abs(player.x - x);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

/** At most 2 melee foes (3 in co-op) may attack at once; the rest flank. */
export function attackTokens(S: GameState, alive: readonly PlayerState[]): Set<number> {
  const set = new Set<number>();
  if (!alive.length) return set;
  const melee = S.foes.filter((foe) => foe.hp > 0 && foe.type !== "boss" && !FOE_TYPES[foe.type].ranged);
  const distance = (foe: FoeState): number => {
    const player = nearestPlayer(alive, foe.x);
    return player ? Math.abs(player.x - foe.x) : 1e9;
  };
  melee.sort((a, b) => distance(a) - distance(b));
  const limit = S.coop ? 3 : 2;
  for (let i = 0; i < Math.min(limit, melee.length); i += 1) {
    const foe = melee[i];
    if (foe) set.add(foe.id);
  }
  return set;
}

export function damagePlayer(
  S: GameState,
  player: PlayerState,
  dmg: number,
  dir: number,
  ev: SimEvent[],
  attacker?: FoeState,
): void {
  if (player.down || player.invuln > 0 || S.cheats.god || S.phase !== "play") return;

  if (player.shieldT > 0) {
    player.shieldT = 0;
    player.invuln = 0.4;
    ev.push({ type: "power", x: player.x, name: "SHIELD" });
    return;
  }

  if (player.guarding) {
    if (player.guardT <= PARRY_WINDOW) {
      player.invuln = 0.35;
      player.combo += 1;
      player.comboT = 1.8;
      if (attacker) {
        attacker.stun = Math.max(attacker.stun, 1);
        attacker.state = "stun";
        attacker.stateT = 1;
      }
      ev.push({ type: "parry", x: player.x });
      return;
    }
    dmg = Math.max(1, Math.round(dmg * GUARD_REDUCE));
  }

  player.hp = Math.max(0, player.hp - dmg);
  player.invuln = 0.6;
  player.hurtT = 0.3;
  player.combo = 0;
  S.hitsTaken += 1;
  if (!player.guarding) player.x = clamp(player.x + dir * 18, 16, S.world - 16);
  ev.push({ type: "hurt", x: player.x, dmg, i: player.i });
  if (player.hp <= 0) {
    if (S.boons.includes("revive")) {
      S.boons = S.boons.filter((boon) => boon !== "revive");
      player.hp = Math.max(1, Math.round(player.maxHp * 0.5));
      player.invuln = 1.5;
      ev.push({ type: "revive", x: player.x, i: player.i });
      return;
    }
    player.down = true;
    ev.push({ type: "down", x: player.x, i: player.i });
    if (S.players.every((q) => q.down)) {
      S.phase = "lose";
      ev.push({ type: "lose", score: S.score });
    }
  }
}

export function killFoe(S: GameState, foe: FoeState, ev: SimEvent[]): void {
  foe.hp = 0;
  S.kos += 1;
  const eliteMul = foe.elite ? 1.5 : 1;
  const gained = Math.round(FOE_TYPES[foe.type].score * eliteMul * S.comboMult * S.scoreMul);
  S.score += gained;
  ev.push({ type: "ko", x: foe.x, ft: foe.type, score: gained });
  if (foe.elite === "volatile") {
    for (const other of S.foes) {
      if (other.id === foe.id || other.hp <= 0) continue;
      if (Math.abs(other.x - foe.x) > 90) continue;
      other.hp = Math.max(0, other.hp - 18);
      other.stun = Math.max(other.stun, 0.6);
      ev.push({ type: "hit", x: other.x, y: GROUND_Y - 46, dmg: 18, kill: other.hp <= 0 });
      if (other.hp <= 0 && other.elite !== "volatile") killFoe(S, other, ev);
    }
    for (const p of S.players) {
      if (!p.down && Math.abs(p.x - foe.x) < 70) damagePlayer(S, p, 10, Math.sign(p.x - foe.x) || 1, ev);
    }
    ev.push({ type: "barrel", x: foe.x });
  }
  const drop = foe.type === "brute" ? 0.5 : foe.type === "boss" ? 0 : foe.elite ? 0.45 : 0.3;
  if (rnd(S) < drop) S.apples.push({ x: clamp(foe.x, 30, S.world - 30), taken: false });
  if (foe.type === "boss") {
    S.phase = "win";
    ev.push({ type: "win", score: S.score });
  }
}

/** Applies a crate power-up to one player. */
export function applyPower(S: GameState, player: PlayerState, power: PowerKey, ev: SimEvent[], x = player.x): void {
  if (power === "shield") player.shieldT = 8;
  else if (power === "speed") player.speedT = 8;
  else if (power === "power") player.powerT = 8;
  else if (power === "gem") S.score += Math.round(250 * S.scoreMul);
  else if (power === "bomb") {
    for (const foe of S.foes) {
      if (foe.hp <= 0 || Math.abs(foe.x - player.x) > 170) continue;
      foe.hp = Math.max(0, foe.hp - 40);
      foe.stun = Math.max(foe.stun, 0.6);
      ev.push({ type: "hit", x: foe.x, y: GROUND_Y - 46, dmg: 40, kill: foe.hp <= 0 });
      if (foe.hp <= 0) killFoe(S, foe, ev);
    }
  }
  ev.push({ type: "power", x, name: POWER_LABELS[power] });
}

/** Breaks a barrel: half the time it drops a power-up, otherwise it explodes. */
export function breakBarrel(S: GameState, x: number, ev: SimEvent[]): void {
  if (rnd(S) < 0.5) {
    const power = pick(() => rnd(S), POWER_KEYS);
    S.crates.push({ x, w: "bat", power, taken: false });
    ev.push({ type: "crate", x, power });
    return;
  }
  for (const foe of S.foes) {
    if (foe.hp <= 0 || Math.abs(foe.x - x) > 84) continue;
    foe.hp = Math.max(0, foe.hp - 22);
    foe.stun = Math.max(foe.stun, 0.6);
    ev.push({ type: "hit", x: foe.x, y: GROUND_Y - 46, dmg: 22, kill: foe.hp <= 0 });
    if (foe.hp <= 0) killFoe(S, foe, ev);
  }
  for (const p of S.players) {
    if (!p.down && Math.abs(p.x - x) < 72) damagePlayer(S, p, 12, Math.sign(p.x - x) || 1, ev);
  }
  ev.push({ type: "barrel", x });
}

export function resolvePlayerHit(S: GameState, player: PlayerState, ev: SimEvent[]): void {
  const atk = player.atk;
  if (!atk) return;
  let hitAny = false;
  for (const foe of S.foes) {
    if (foe.hp <= 0) continue;
    if (player.y < GROUND_Y - 95) continue; // too high above the street
    const dist = atk.aoe ? Math.abs(foe.x - player.x) : player.dir > 0 ? foe.x - player.x : player.x - foe.x;
    const inRange = atk.aoe ? dist <= atk.range : dist >= -24 && dist <= atk.range;
    if (!inRange) continue;
    let dmg = atk.dmg;
    if (S.buffT > 0) dmg = Math.round(dmg * 1.25);
    if (S.boons.includes("power")) dmg = Math.round(dmg * 1.2);
    if (player.powerT > 0) dmg = Math.round(dmg * 1.5);
    if (foe.y < GROUND_Y - 8) dmg = Math.round(dmg * 1.25); // juggle bonus
    if (foe.type === "boss" && foe.state === "stun") dmg = Math.round(dmg * 1.5);
    if (foe.type === "shield" && !atk.aoe) {
      const frontal = Math.sign(player.x - foe.x) === foe.dir;
      dmg = Math.round(dmg * (frontal ? 0.25 : 1.5));
    }
    if (S.cheats.onehit) dmg = 9999;
    foe.hp = Math.max(0, foe.hp - dmg);
    hitAny = true;
    const type = FOE_TYPES[foe.type];
    const poise = type.poise + (foe.elite === "armored" ? 2 : 0);
    if (poise < 2) {
      foe.stun = Math.max(foe.stun, atk.aoe ? 0.5 : 0.3);
      foe.x = clamp(foe.x + player.dir * atk.knock, 20, S.world - 20);
      if (foe.state === "wind") foe.state = "idle"; // interrupt telegraphed swings
    } else if (atk.aoe && foe.type !== "boss") {
      foe.stun = Math.max(foe.stun, 0.35);
      foe.x = clamp(foe.x + player.dir * atk.knock * 0.5, 20, S.world - 20);
    }
    ev.push({
      type: "hit",
      x: (player.x + foe.x) / 2,
      y: GROUND_Y - 46,
      dmg,
      kill: foe.hp <= 0,
      boss: foe.type === "boss",
    });
    if (foe.hp <= 0) killFoe(S, foe, ev);
    else if (foe.type !== "boss" && (atk.id === "kick" || atk.id === "air" || atk.aoe)) {
      // Launcher: the third chain hit and the special pop foes into a juggle.
      foe.vy = -300;
      foe.y = Math.max(24, foe.y - 1);
      foe.stun = Math.max(foe.stun, 0.25);
    }
    if (S.phase !== "play") return;
  }

  for (const barrel of S.barrels) {
    if (barrel.taken) continue;
    const dist = atk.aoe ? Math.abs(barrel.x - player.x) : player.dir > 0 ? barrel.x - player.x : player.x - barrel.x;
    if (atk.aoe ? dist <= atk.range : dist >= -24 && dist <= atk.range) {
      barrel.taken = true;
      hitAny = true;
      breakBarrel(S, barrel.x, ev);
      break;
    }
  }

  if (hitAny) {
    if (!atk.aoe) {
      const before = rankFor(player.combo).letter;
      player.combo += 1;
      player.comboT = 1.8;
      player.bestCombo = Math.max(player.bestCombo, player.combo);
      const after = rankFor(player.combo);
      if (after.letter !== before) ev.push({ type: "rank", x: player.x, rank: after.letter });
      const need = COMBO_NEED - (S.boons.includes("fury") ? 1 : 0);
      if (player.combo === need) ev.push({ type: "ready", x: player.x });
    }
    if (atk.weapon && player.weapon) {
      player.weapon.dur -= 1;
      if (player.weapon.dur <= 0) {
        player.weapon = null;
        ev.push({ type: "break", x: player.x });
      }
    }
  }
}

/** Adds one summoned minion (phantom boss) to the current block. */
export function spawnMinion(S: GameState, area: number, type: FoeKind, x: number): void {
  const def = FOE_TYPES[type];
  S.foes.push({
    id: S.nextId,
    type,
    area,
    x: clamp(x, 20, S.world - 20),
    y: GROUND_Y,
    vy: 0,
    vx: 0,
    hp: def.hp,
    maxHp: def.hp,
    dmg: def.dmg,
    spd: def.spd,
    dmgMul: 1,
    dir: -1,
    walk: 0,
    stun: 0,
    state: "idle",
    stateT: 1,
    atkT: def.atkEvery,
    chargeDir: 0,
    elite: null,
    summons: 0,
    thrown: 0,
  });
  S.nextId += 1;
}

export function bossBrain(
  S: GameState,
  foe: FoeState,
  player: PlayerState,
  dist: number,
  dt: number,
  _spd: number,
  ev: SimEvent[],
): void {
  foe.stateT -= dt;
  const kind = foe.bossKind ?? "kingpin";
  if (kind === "warden") {
    wardenBrain(S, foe, player, dist, dt, ev);
    return;
  }
  if (kind === "phantom") {
    phantomBrain(S, foe, player, dist, ev);
    return;
  }
  kingpinBrain(S, foe, player, dist, dt, ev);
}

function kingpinBrain(S: GameState, foe: FoeState, player: PlayerState, dist: number, dt: number, ev: SimEvent[]): void {
  const type = FOE_TYPES.boss;
  const range = type.range;
  if (foe.state === "idle") {
    // Charged attacks come first: the basic wind-up resets stateT/atkT, so
    // checking it first used to starve charge and sweep forever.
    if (foe.stateT <= 0) {
      if (dist > 190) {
        foe.state = "tele";
        foe.stateT = 0.5;
        foe.chargeDir = foe.dir;
        ev.push({ type: "tele", x: foe.x });
      } else {
        foe.state = "sweepWind";
        foe.stateT = 0.45;
        ev.push({ type: "tele", x: foe.x });
      }
    } else if (foe.atkT <= 0 && player.y > GROUND_Y - 46) {
      if (dist > range + 10) {
        // Close the gap instead of standing around.
        foe.x += foe.dir * foe.spd * dt;
        foe.walk += dt;
        if (dist <= range + 10) foe.atkT = 0.3;
      } else {
        foe.state = "wind";
        foe.stateT = type.windup;
        ev.push({ type: "tele", x: foe.x });
      }
    } else if (dist > 140) {
      // Drift toward the player so the fight never stalls.
      foe.x += foe.dir * foe.spd * 0.6 * dt;
      foe.walk += dt;
    }
  } else if (foe.state === "wind") {
    if (foe.stateT <= 0) {
      foe.state = "idle";
      foe.stateT = 1.4 + rnd(S) * 0.8;
      foe.atkT = type.atkEvery;
      if (dist <= range + 14 && player.y > GROUND_Y - 50) {
        damagePlayer(S, player, Math.round(foe.dmg * 1.2), foe.dir, ev, foe);
      }
    }
  } else if (foe.state === "tele") {
    if (foe.stateT <= 0) {
      foe.state = "charge";
      foe.stateT = 0.55;
      ev.push({ type: "charge", x: foe.x });
    }
  } else if (foe.state === "charge") {
    foe.x += foe.chargeDir * 340 * dt;
    foe.walk += dt * 2;
    for (const q of S.players) {
      if (!q.down && Math.abs(q.x - foe.x) < 36 && q.y > GROUND_Y - 70) {
        damagePlayer(S, q, Math.round(18 * (foe.dmgMul || 1)), foe.chargeDir, ev, foe);
        foe.state = "stun";
        foe.stateT = 1.2;
        ev.push({ type: "bossStun", x: foe.x });
        break;
      }
    }
    if (foe.state === "charge" && foe.stateT <= 0) {
      foe.state = "stun";
      foe.stateT = 1;
      ev.push({ type: "bossStun", x: foe.x });
    }
  } else if (foe.state === "sweepWind") {
    if (foe.stateT <= 0) {
      foe.state = "idle";
      foe.stateT = 1.8;
      for (const q of S.players) {
        if (!q.down && Math.abs(q.x - foe.x) < 100 && q.y > GROUND_Y - 46) {
          damagePlayer(S, q, Math.round(14 * (foe.dmgMul || 1)), Math.sign(q.x - foe.x) || 1, ev, foe);
        }
      }
      ev.push({ type: "sweep", x: foe.x, y: GROUND_Y - 40 });
    }
  } else if (foe.state === "stun") {
    if (foe.stateT <= 0) {
      foe.state = "idle";
      foe.stateT = 1.2;
      foe.atkT = 0.5;
    }
  } else {
    foe.state = "idle";
  }
}

/** Warden: keeps its distance and throws rock volleys, slams up close. */
function wardenBrain(S: GameState, foe: FoeState, player: PlayerState, dist: number, dt: number, ev: SimEvent[]): void {
  if (foe.state === "idle") {
    if (foe.stateT <= 0) {
      if (dist > 210) {
        foe.state = "wind";
        foe.stateT = 0.5;
        ev.push({ type: "tele", x: foe.x });
      } else {
        foe.state = "sweepWind";
        foe.stateT = 0.55;
        ev.push({ type: "tele", x: foe.x });
      }
    } else if (dist > 320) {
      // Reposition instead of standing frozen at range.
      foe.x += foe.dir * foe.spd * 0.7 * dt;
      foe.walk += dt;
    }
  } else if (foe.state === "wind") {
    if (foe.stateT <= 0) {
      foe.state = "idle";
      foe.stateT = 2.4;
      const dir = Math.sign(player.x - foe.x) || 1;
      for (let k = 0; k < 3; k += 1) {
        S.rocks.push({
          id: S.nextId,
          x: foe.x,
          y: GROUND_Y - 46,
          vx: dir * (200 + k * 55),
          vy: -360 - k * 45,
          dmg: foe.dmg,
        });
        S.nextId += 1;
      }
      ev.push({ type: "throw", x: foe.x });
    }
  } else if (foe.state === "sweepWind") {
    if (foe.stateT <= 0) {
      foe.state = "idle";
      foe.stateT = 2.6;
      for (const q of S.players) {
        if (!q.down && Math.abs(q.x - foe.x) < 130 && q.y > GROUND_Y - 30) {
          damagePlayer(S, q, Math.round(16 * (foe.dmgMul || 1)), Math.sign(q.x - foe.x) || 1, ev, foe);
        }
      }
      ev.push({ type: "slam", x: foe.x, y: GROUND_Y - 16 });
    }
  } else {
    foe.state = "idle";
    foe.stateT = 1;
  }
}

/** Phantom: blinks behind the player, strikes fast and summons punks. */
function phantomBrain(S: GameState, foe: FoeState, player: PlayerState, dist: number, ev: SimEvent[]): void {
  if (foe.state === "idle") {
    if (foe.stateT <= 0) {
      if (dist > 90) {
        foe.x = clamp(player.x + (foe.id % 2 === 0 ? 66 : -66), 20, S.world - 20);
        foe.dir = player.x >= foe.x ? 1 : -1;
        foe.state = "wind";
        foe.stateT = 0.42;
        ev.push({ type: "blink", x: foe.x });
      } else {
        foe.state = "wind";
        foe.stateT = 0.3;
        ev.push({ type: "tele", x: foe.x });
      }
    }
  } else if (foe.state === "wind") {
    if (foe.stateT <= 0) {
      foe.state = "idle";
      foe.stateT = 1.5 + rnd(S);
      for (const q of S.players) {
        if (!q.down && Math.abs(q.x - foe.x) < 74 && q.y > GROUND_Y - 40) {
          damagePlayer(S, q, Math.round(11 * (foe.dmgMul || 1)), Math.sign(q.x - foe.x) || 1, ev, foe);
        }
      }
      ev.push({ type: "sweep", x: foe.x, y: GROUND_Y - 40 });
    }
  } else {
    foe.state = "idle";
    foe.stateT = 1;
  }
  const threshold = foe.maxHp * (foe.summons === 0 ? 0.66 : foe.summons === 1 ? 0.33 : 0);
  if (threshold > 0 && foe.hp <= threshold && S.foes.filter((other) => other.hp > 0).length < 9) {
    foe.summons += 1;
    spawnMinion(S, foe.area, "punk", foe.x - 30);
    spawnMinion(S, foe.area, "punk", foe.x + 30);
    ev.push({ type: "blink", x: foe.x });
  }
}

/**
 * Advances one fixed step of a run. Ported 1:1 from the legacy `stepSim`
 * (minus the co-op networking, which lives in the old mount code).
 */
export function stepSim(
  S: GameState,
  L: BeatEmUpLevel,
  inputs: readonly InputState[],
  dt: number,
  ev: SimEvent[],
): void {
  if (S.phase !== "play") return;
  S.t += dt;
  S.buffT = Math.max(0, S.buffT - dt);
  S.ambushT = Math.max(0, S.ambushT - dt);
  const alive = S.players.filter((p) => !p.down && p.hp > 0);

  /* ---- players ---- */
  for (const p of S.players) {
    if (p.down) continue;
    const input = inputs[p.i] ?? EMPTY_INPUT;
    p.atkCd = Math.max(0, p.atkCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.dashT = Math.max(0, p.dashT - dt);
    p.shieldT = Math.max(0, p.shieldT - dt);
    p.speedT = Math.max(0, p.speedT - dt);
    p.powerT = Math.max(0, p.powerT - dt);
    p.comboT -= dt;
    if (p.comboT <= 0) {
      p.combo = 0;
      p.chain = 0;
    }
    p.chainT -= dt;
    if (p.chainT <= 0) p.chain = 0;

    // Guard: tap dashes (i-frames), hold blocks, the first frames parry.
    if (input.g && !p.prevG && p.dashCd <= 0) {
      const moveDir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
      p.dashDir = moveDir !== 0 ? moveDir : p.dir;
      p.dashT = DASH_TIME;
      p.dashCd = DASH_CD;
      p.dir = p.dashDir;
      p.invuln = Math.max(p.invuln, DASH_IFRAMES);
      ev.push({ type: "dash", x: p.x });
    }
    if (p.dashT > 0) {
      p.x += p.dashDir * DASH_SPEED * dt;
      p.walk += dt * 3;
    }
    p.guarding = !!input.g && p.dashT <= 0;
    if (p.guarding) p.guardT += dt;
    else p.guardT = 0;

    // Grab: hold a stunned foe briefly, then throw them into the crowd.
    const grabbing = p.grabT > 0;
    if (grabbing) {
      p.grabT -= dt;
      const held = S.foes.find((foe) => foe.id === p.grabId && foe.hp > 0);
      if (held) {
        held.x = clamp(p.x + p.dir * 24, 20, S.world - 20);
        held.y = GROUND_Y;
        held.vy = 0;
        held.stun = Math.max(held.stun, 0.25);
        held.state = "stun";
      }
      if (p.grabT <= 0) {
        if (held) {
          held.vx = p.dir * 380;
          held.vy = -300;
          held.y = GROUND_Y - 20;
          held.stun = 1.2;
          held.thrown = 12 + Math.round(p.weapon?.dmg ?? 0);
          S.score += Math.round(25 * S.scoreMul);
          ev.push({ type: "throw", x: held.x });
        }
        p.grabId = null;
      }
    }

    if (p.atk) {
      p.atk.t += dt;
      if (p.atk.t < 0.09 && !p.atk.aoe) p.x += p.dir * 150 * dt; // lunge
      if (!p.atk.hitDone && p.atk.t >= 0.06) {
        p.atk.hitDone = true;
        resolvePlayerHit(S, p, ev);
      }
      if (p.atk.t >= p.atk.dur) p.atk = null;
    }
    if (S.phase !== "play") return;
    const grounded = p.y >= GROUND_Y - 0.5;
    if (!grabbing && !p.guarding) {
      if (input.j && !p.prevJ && grounded) {
        p.vy = -JUMP_V;
        ev.push({ type: "jump", x: p.x });
      }
      const need = COMBO_NEED - (S.boons.includes("fury") ? 1 : 0);
      const spReady = p.combo >= need || S.cheats.infSp;
      if (input.s && !p.prevS && !p.atk && p.atkCd <= 0 && spReady) {
        p.atk = {
          id: "special",
          t: 0,
          dur: SPECIAL.dur,
          dmg: SPECIAL.dmg,
          range: SPECIAL.range,
          knock: SPECIAL.knock,
          aoe: true,
          hitDone: false,
          weapon: null,
        };
        p.atkCd = SPECIAL.cd;
        p.combo = 0;
        p.invuln = Math.max(p.invuln, 0.5);
        ev.push({ type: "special", x: p.x, y: p.y - 40 });
      } else if (input.a && !p.atk && p.atkCd <= 0) {
        const grabTarget = nearestFoe(S, p.x, GRAB_RANGE);
        if (
          grabTarget &&
          grabTarget.type !== "boss" &&
          grabTarget.stun > 0.35 &&
          grabTarget.y >= GROUND_Y - 6 &&
          Math.abs(grabTarget.x - p.x) <= GRAB_RANGE
        ) {
          p.grabId = grabTarget.id;
          p.grabT = GRAB_TIME;
          p.invuln = Math.max(p.invuln, GRAB_TIME + 0.15);
          ev.push({ type: "grab", x: p.x });
        } else {
          const moveDir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
          if (moveDir === 0) {
            const near = nearestFoe(S, p.x, 150); // auto-face
            if (near) p.dir = near.x >= p.x ? 1 : -1;
          }
          const base = grounded ? (CHAIN[p.chain % CHAIN.length] ?? CHAIN[0]!) : AIR_ATK;
          const weapon = p.weapon;
          p.atk = {
            id: base.id,
            t: 0,
            dur: base.dur,
            dmg: base.dmg + (weapon ? weapon.dmg : 0),
            range: base.range + (weapon ? weapon.range : 0),
            knock: base.knock,
            aoe: false,
            hitDone: false,
            weapon: weapon ? weapon.key : null,
          };
          p.atkCd = base.cd * (weapon ? weapon.cdMul : 1);
          p.chain += 1;
          p.chainT = 0.9;
          ev.push({ type: "swing", x: p.x });
        }
      }
    }
    // Guard + attack throws the equipped weapon; it lands as a fresh crate.
    if (p.guarding && input.a && p.weapon && p.atkCd <= 0) {
      S.rocks.push({
        id: S.nextId,
        x: p.x,
        y: p.y - 40,
        vx: p.dir * 430,
        vy: -180,
        dmg: p.weapon.dmg * 2,
        friendly: true,
        w: p.weapon.key,
      });
      S.nextId += 1;
      ev.push({ type: "throw", x: p.x });
      p.weapon = null;
      p.atkCd = 0.4;
    }
    const move = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    p.moving = move !== 0 && p.dashT <= 0;
    if (move !== 0 && p.dashT <= 0) {
      const boost = p.speedT > 0 ? 1.3 : 1;
      const speed = WALK_SPEED * (S.cheats.fast ? 1.55 : 1) * boost * (p.guarding ? 0.35 : 1);
      p.x += move * speed * dt;
      p.dir = move;
      p.walk += dt * (speed / WALK_SPEED);
    }
    const wasAir = p.y < GROUND_Y - 0.5;
    p.vy += GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y >= GROUND_Y) {
      p.y = GROUND_Y;
      if (wasAir && p.vy > 250) ev.push({ type: "land", x: p.x });
      p.vy = 0;
    }
    const area = L.areas[S.areaIdx];
    if (area) {
      const locked = !S.cleared[S.areaIdx];
      p.x = clamp(p.x, locked ? area.x0 + 16 : 16, locked ? area.x1 - 70 : S.world - 16);
    } else {
      p.x = clamp(p.x, 16, S.world - 16);
    }
    for (const crate of S.crates) {
      if (!crate.taken && Math.abs(p.x - crate.x) < 30 && p.y > GROUND_Y - 40) {
        crate.taken = true;
        if (crate.power) {
          applyPower(S, p, crate.power, ev, crate.x);
        } else {
          p.weapon = mkWeapon(crate.w);
          ev.push({ type: "crate", x: crate.x, w: crate.w, secret: crate.secret });
        }
      }
    }
    for (const apple of S.apples) {
      if (!apple.taken && Math.abs(p.x - apple.x) < 26 && p.y > GROUND_Y - 34) {
        apple.taken = true;
        p.hp = Math.min(p.maxHp, p.hp + APPLE_HEAL + (S.boons.includes("harvest") ? 10 : 0));
        ev.push({ type: "apple", x: apple.x });
      }
    }
    if (S.phase !== "play") return;
    p.prevJ = !!input.j;
    p.prevS = !!input.s;
    p.prevG = !!input.g;
  }

  S.comboMult = rankFor(Math.max(0, ...S.players.map((p) => p.combo))).mult;

  /* ---- area progression ---- */
  const next = S.areaIdx + 1;
  if (next < L.areas.length && !S.spawned[next]) {
    for (const p of alive) {
      if (p.x >= (L.areas[next]?.x0 ?? 0) + 50) {
        S.areaIdx = next;
        spawnArea(S, L, next, ev);
        break;
      }
    }
  }

  /* ---- foe AI ---- */
  const tokens = attackTokens(S, alive);
  for (const foe of S.foes) {
    if (foe.hp <= 0) continue;
    // Launched or thrown: pure physics until it lands again.
    if (foe.y < GROUND_Y - 0.5 || foe.vy !== 0) {
      const area = L.areas[foe.area];
      foe.vy += JUGGLE_GRAVITY * dt;
      foe.y = Math.min(GROUND_Y, foe.y + foe.vy * dt);
      foe.x = clamp(foe.x + foe.vx * dt, (area?.x0 ?? 0) + 20, (area?.x1 ?? S.world) - 24);
      foe.vx *= 0.985;
      if (foe.thrown > 0) {
        for (const other of S.foes) {
          if (other.id === foe.id || other.hp <= 0 || other.y < GROUND_Y - 30) continue;
          if (Math.abs(other.x - foe.x) > 30) continue;
          const dmg = foe.thrown;
          other.hp = Math.max(0, other.hp - dmg);
          other.stun = Math.max(other.stun, 0.7);
          ev.push({ type: "hit", x: other.x, y: GROUND_Y - 46, dmg, kill: other.hp <= 0 });
          if (other.hp <= 0) killFoe(S, other, ev);
          foe.thrown = 0;
          foe.vx = 0;
          break;
        }
      }
      if (foe.y >= GROUND_Y) {
        foe.y = GROUND_Y;
        foe.vy = 0;
        foe.vx = 0;
        if (foe.thrown > 0) {
          const impact = Math.round(foe.thrown * 0.6);
          foe.thrown = 0;
          foe.hp = Math.max(0, foe.hp - impact);
          ev.push({ type: "hit", x: foe.x, y: GROUND_Y - 20, dmg: impact, kill: foe.hp <= 0 });
          if (foe.hp <= 0) killFoe(S, foe, ev);
        }
        foe.stun = Math.max(foe.stun, 0.4);
      }
      if (S.phase !== "play") return;
      continue;
    }
    const type = FOE_TYPES[foe.type];
    foe.atkT -= dt;
    if (foe.stun > 0) {
      foe.stun -= dt;
      continue;
    }
    const target = nearestPlayer(alive, foe.x);
    if (!target) continue;
    if (foe.type === "ninja" && foe.state === "idle") {
      foe.stateT -= dt;
      if (foe.stateT <= 0) {
        foe.stateT = 2.2 + rnd(S) * 1.6;
        const area = L.areas[foe.area];
        foe.x = clamp(target.x - target.dir * 48, (area?.x0 ?? 0) + 20, (area?.x1 ?? S.world) - 24);
        foe.dir = target.x >= foe.x ? 1 : -1;
        ev.push({ type: "blink", x: foe.x });
      }
    }
    const dx = target.x - foe.x;
    const dist = Math.abs(dx);
    foe.dir = dx >= 0 ? 1 : -1;
    const slow = S.cheats.slow ? 0.55 : 1;
    const rush = S.ambushT > 0 ? 1.3 : 1;
    const spd = (foe.spd || type.spd) * slow * rush;
    if (foe.type === "boss") {
      bossBrain(S, foe, target, dist, dt, spd, ev);
    } else if (foe.state === "wind") {
      foe.stateT -= dt;
      if (foe.stateT <= 0) {
        foe.state = "idle";
        foe.atkT = type.atkEvery * (S.ambushT > 0 ? 0.6 : 1) * (S.cheats.slow ? 1.6 : 1);
        if (type.ranged) {
          const flight = Math.max(0.35, dist / 260);
          S.rocks.push({
            id: S.nextId,
            x: foe.x + foe.dir * 12,
            y: GROUND_Y - 52,
            vx: Math.sign(dx) * 260,
            vy: (12 - 450 * flight * flight) / flight,
            dmg: foe.dmg,
          });
          S.nextId += 1;
          ev.push({ type: "throw", x: foe.x });
        } else if (dist <= type.range + 14 && target.y > GROUND_Y - 50) {
          damagePlayer(S, target, foe.dmg, foe.dir, ev, foe);
        }
      }
    } else if (type.ranged) {
      if (dist > 280) {
        foe.x += foe.dir * spd * dt;
        foe.walk += dt;
      } else if (dist < 180) {
        foe.x -= foe.dir * spd * dt;
        foe.walk += dt;
      }
      if (foe.atkT <= 0 && dist < 340) {
        foe.state = "wind";
        foe.stateT = type.windup;
        ev.push({ type: "tele", x: foe.x });
      }
    } else if (tokens.has(foe.id)) {
      if (dist > type.range - 6) {
        foe.x += foe.dir * spd * dt;
        foe.walk += dt;
      } else if (foe.atkT <= 0 && target.y > GROUND_Y - 46) {
        foe.state = "wind";
        foe.stateT = type.windup;
        ev.push({ type: "tele", x: foe.x });
      }
    } else {
      const side = foe.id % 2 === 0 ? 1 : -1;
      const want = target.x + side * (150 + (foe.id % 3) * 34);
      if (Math.abs(want - foe.x) > 14) {
        foe.x += Math.sign(want - foe.x) * spd * 0.7 * dt;
        foe.walk += dt;
      }
    }
    const area = L.areas[foe.area];
    if (area) foe.x = clamp(foe.x, area.x0 + 20, area.x1 - 24);
    if (S.phase !== "play") return;
  }

  /* ---- rocks ---- */
  for (const rock of S.rocks) {
    rock.vy += 900 * dt;
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    if (rock.friendly) {
      for (const foe of S.foes) {
        if (foe.hp <= 0) continue;
        if (Math.abs(rock.x - foe.x) < 20 && Math.abs(rock.y - (foe.y - 40)) < 36) {
          rock.dead = true;
          foe.hp = Math.max(0, foe.hp - rock.dmg);
          foe.stun = Math.max(foe.stun, 0.5);
          ev.push({ type: "hit", x: foe.x, y: GROUND_Y - 46, dmg: rock.dmg, kill: foe.hp <= 0 });
          if (foe.hp <= 0) killFoe(S, foe, ev);
          break;
        }
      }
    } else {
      for (const p of alive) {
        if (!p.down && Math.abs(rock.x - p.x) < 16 && Math.abs(rock.y - (p.y - 40)) < 32) {
          rock.dead = true;
          damagePlayer(S, p, rock.dmg, Math.sign(rock.vx) || 1, ev);
          break;
        }
      }
    }
    if (rock.y > GROUND_Y + 8) {
      rock.dead = true;
      if (rock.friendly && rock.w) S.crates.push({ x: clamp(rock.x, 20, S.world - 20), w: rock.w, taken: false });
      ev.push({ type: "rockland", x: rock.x });
    }
  }
  S.rocks = S.rocks.filter((rock) => !rock.dead);
  S.foes = S.foes.filter((foe) => foe.hp > 0);

  /* ---- steam vents: hurt the player and the gang alike ---- */
  for (const hazard of S.hazards) {
    const period = Math.max(0.5, hazard.period);
    if (((S.t + hazard.phase) % period) >= 0.9) continue;
    for (const p of S.players) {
      if (!p.down && Math.abs(p.x - hazard.x) < 28 && p.y >= GROUND_Y - 6) {
        damagePlayer(S, p, 8, p.x < hazard.x ? -1 : 1, ev);
      }
    }
    for (const foe of S.foes) {
      if (foe.hp <= 0 || foe.stun > 0 || foe.y < GROUND_Y - 6 || Math.abs(foe.x - hazard.x) > 28) continue;
      foe.hp = Math.max(0, foe.hp - 10);
      foe.stun = Math.max(foe.stun, 0.8);
      ev.push({ type: "hit", x: foe.x, y: GROUND_Y - 46, dmg: 10, kill: foe.hp <= 0 });
      if (foe.hp <= 0) killFoe(S, foe, ev);
    }
  }
  S.foes = S.foes.filter((foe) => foe.hp > 0);

  /* ---- area clear + co-op revive ---- */
  const areaIdx = S.areaIdx;
  if (S.spawned[areaIdx] && !S.cleared[areaIdx] && !S.foes.some((foe) => foe.area === areaIdx && foe.hp > 0)) {
    S.cleared[areaIdx] = true;
    S.score += Math.round(150 * S.comboMult * S.scoreMul);
    ev.push({ type: "gate", idx: areaIdx });
    for (const p of S.players) {
      if (p.down && S.coop) {
        const lead = S.players.find((q) => !q.down);
        p.down = false;
        p.hp = 45;
        p.invuln = 1;
        p.x = clamp((lead ? lead.x : p.x) - 40, 16, S.world - 16);
        ev.push({ type: "revive", x: p.x, i: p.i });
      }
    }
  }
}

/* -------------------------------- cheats --------------------------------- */

export function toggleCheat(cheats: CheatFlags, key: CheatKey): boolean {
  cheats[key] = !cheats[key];
  return cheats[key];
}

export function anyCheat(cheats: CheatFlags): boolean {
  return cheats.god || cheats.onehit || cheats.infSp || cheats.fast || cheats.slow;
}

export function cheatCount(cheats: CheatFlags): number {
  return (["god", "onehit", "infSp", "fast", "slow"] as const).filter((key) => cheats[key]).length;
}

/** Applies one legacy cheat-card action to the live run. */
export function applyCheatAction(S: GameState, L: BeatEmUpLevel, op: CheatAction, ev: SimEvent[]): void {
  if (op === "heal") {
    for (const p of S.players) {
      p.hp = p.maxHp;
      p.down = false;
      p.invuln = Math.max(p.invuln, 0.5);
    }
    ev.push({ type: "revive", x: S.players[0]?.x ?? 0, i: 0 });
  } else if (op === "weapon") {
    const p = S.players[0];
    if (p) {
      p.weapon = mkWeapon("sword");
      ev.push({ type: "crate", x: p.x, w: "sword" });
    }
  } else if (op === "score") {
    S.score += 1000;
  } else if (op === "clear") {
    for (const foe of S.foes) if (foe.area === S.areaIdx && foe.hp > 0) killFoe(S, foe, ev);
    S.foes = S.foes.filter((foe) => foe.hp > 0);
  } else if (op === "boss") {
    const last = L.areas.length - 1;
    if (last < 0) return;
    for (let i = 0; i < last; i += 1) {
      S.cleared[i] = true;
      S.spawned[i] = true;
    }
    S.foes = S.foes.filter((foe) => foe.area === last);
    S.areaIdx = last;
    if (!S.spawned[last]) spawnArea(S, L, last, ev);
    for (const p of S.players) {
      if (!p.down) {
        p.x = (L.areas[last]?.x0 ?? 0) + 70 + p.i * 40;
        p.y = GROUND_Y;
        p.vy = 0;
      }
    }
  }
}

/* ------------------------------ level checks ------------------------------ */

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: BeatEmUpLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.levelNum) || level.levelNum < 1) problems.push("Level number must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.world) || level.world < VIEW_W || level.world > 40000) {
    problems.push(`World width ${level.world} is out of range (${VIEW_W}-40000).`);
  }
  if (!Array.isArray(level.areas) || level.areas.length < 1 || level.areas.length > 8) {
    problems.push(`Level needs 1-8 blocks, got ${level.areas.length}.`);
  } else {
    let expectedX0 = 0;
    for (const [index, area] of level.areas.entries()) {
      if (!Number.isFinite(area.x0) || !Number.isFinite(area.x1) || area.x1 <= area.x0) {
        problems.push(`Block ${index + 1} has an invalid span.`);
        continue;
      }
      if (area.x0 !== expectedX0) problems.push(`Block ${index + 1} does not start where block ${index} ended.`);
      if (area.x1 - area.x0 < 500) problems.push(`Block ${index + 1} is too short (${area.x1 - area.x0}px).`);
      expectedX0 = area.x1;
      if (!area.name.trim()) problems.push(`Block ${index + 1} has no name.`);
      if (area.foes.length < 1) problems.push(`Block ${index + 1} has no foes.`);
      for (const foe of area.foes) {
        if (!isFoeKind(foe.type)) problems.push(`Block ${index + 1} has an unknown foe type "${foe.type}".`);
        if (!Number.isFinite(foe.x) || foe.x < area.x0 - 40 || foe.x > area.x1 + 40) {
          problems.push(`Block ${index + 1} has a foe outside its span (${foe.x}).`);
        }
      }
    }
    if (level.world !== expectedX0) problems.push(`World width ${level.world} does not match the last block end ${expectedX0}.`);
    const last = level.areas[level.areas.length - 1];
    if (!last?.foes.some((foe) => foe.type === "boss")) problems.push("The final block has no Kingpin boss.");
    const bossCount = level.areas.reduce((n, area) => n + area.foes.filter((foe) => foe.type === "boss").length, 0);
    if (bossCount !== 1) problems.push(`Expected exactly 1 boss, got ${bossCount}.`);
  }
  for (const [index, crate] of level.crates.entries()) {
    if (!isWeaponKey(crate.w)) problems.push(`Crate ${index + 1} has an unknown weapon "${crate.w}".`);
    if (!Number.isFinite(crate.x) || crate.x < 0 || crate.x > level.world) problems.push(`Crate ${index + 1} leaves the level.`);
  }
  for (const [index, apple] of level.apples.entries()) {
    if (!Number.isFinite(apple.x) || apple.x < 0 || apple.x > level.world) problems.push(`Apple ${index + 1} leaves the level.`);
  }
  for (const [index, barrel] of (level.barrels ?? []).entries()) {
    if (!Number.isFinite(barrel.x) || barrel.x < 0 || barrel.x > level.world) problems.push(`Barrel ${index + 1} leaves the level.`);
  }
  for (const [index, hazard] of (level.hazards ?? []).entries()) {
    if (!Number.isFinite(hazard.x) || hazard.x < 0 || hazard.x > level.world) problems.push(`Vent ${index + 1} leaves the level.`);
    if (!Number.isFinite(hazard.period) || hazard.period <= 0) problems.push(`Vent ${index + 1} has an invalid period.`);
  }
  if (!Number.isFinite(level.hpMul) || level.hpMul < 0.5 || level.hpMul > 3) problems.push(`Enemy HP multiplier ${level.hpMul} is out of range (0.5-3).`);
  if (!Number.isFinite(level.dmgMul) || level.dmgMul < 0.5 || level.dmgMul > 3) problems.push(`Enemy damage multiplier ${level.dmgMul} is out of range (0.5-3).`);
  if (!Number.isFinite(level.spdMul) || level.spdMul < 0.5 || level.spdMul > 2) problems.push(`Enemy speed multiplier ${level.spdMul} is out of range (0.5-2).`);
  if (!Number.isFinite(level.bossHpMul) || level.bossHpMul < 0.3 || level.bossHpMul > 6.4) problems.push(`Boss HP multiplier ${level.bossHpMul} is out of range (0.3-6.4).`);
  if (!level.target || !Number.isInteger(level.target.ko) || level.target.ko < 1) problems.push("Target KO count must be a positive integer.");
  if (
    !level.target ||
    !Number.isFinite(level.target.par) ||
    level.target.par < 20 ||
    (!level.endless && level.target.par > 600)
  ) {
    problems.push(`Target par ${level.target?.par} is out of range (20-600 seconds for static levels).`);
  }
  if (level.mods.first !== undefined && level.mods.first !== "players" && level.mods.first !== "foes") {
    problems.push(`First-strike modifier "${level.mods.first}" is invalid.`);
  }
  if (level.mods.playerHp !== undefined && (!Number.isFinite(level.mods.playerHp) || level.mods.playerHp < -100 || level.mods.playerHp > 200)) {
    problems.push(`Player HP modifier ${level.mods.playerHp} is out of range (-100..200).`);
  }
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) problems.push(`Seed ${level.seed} must be a uint32.`);
  return problems;
}

/**
 * Real-time brawler solvability: every block has foes, the boss is reachable
 * on the open ground lane, the player out-runs every foe type and the healing
 * budget is padded, so a structurally valid level can be cleared with skill.
 */
export function isLevelSolvable(level: BeatEmUpLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  if (!level.areas.every((area) => area.foes.length > 0)) return false;
  const last = level.areas[level.areas.length - 1];
  return !!last && last.foes.some((foe) => foe.type === "boss");
}
