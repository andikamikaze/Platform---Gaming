/*
 * Pure Airplane Combat rules, ported from Gaming/airplane-combat.js.
 *
 * The legacy game is a 2D side-scrolling air-combat arcade: 100 handcrafted
 * missions plus an endless seeded generator from 101+, nine aircraft, eighteen
 * enemy kinds (air, ground and two bosses), special weapons, pickups, flares
 * and cheats. This file keeps the legacy constants, data tables, level planner,
 * deterministic RNG and the whole world simulation. No Phaser, no DOM: the
 * Phaser scene, the campaign validator and the unit tests share it.
 */

/* ------------------------------- constants ------------------------------- */

export const ARENA_W = 960;
export const ARENA_H = 540;
export const GROUND = 470;
export const BOUND = { x0: 30, x1: ARENA_W - 46, y0: 42, y1: GROUND - 26 } as const;
export const DEFAULT_SLOT = { x: 252, y: 300 } as const;
export const SLOTS = [DEFAULT_SLOT, { x: 152, y: 186 }] as const;
export const CAMPAIGN_TOTAL = 100;
export const MAX_LEVEL = 9999;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const num = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/* ----------------------------- seeded RNG ------------------------------- */

/** Serializable mulberry32 stream state (legacy `s.rs`). */
export interface RandomHolder {
  rs: number;
}

function nextMulberry(state: number): { state: number; value: number } {
  let a = state >>> 0;
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { state: a, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

/** Legacy `rng(seed)` closure used by the level generator. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    const step = nextMulberry(state);
    state = step.state;
    return step.value;
  };
}

/** Legacy `rndOf(s)`: advances the state holder's stream in place. */
export function rndOf(holder: RandomHolder): number {
  const step = nextMulberry(holder.rs);
  holder.rs = step.state;
  return step.value;
}

export function rr(holder: RandomHolder, a: number, b: number): number {
  return a + rndOf(holder) * (b - a);
}

export function shuffle<T>(arr: T[], holder: RandomHolder): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rndOf(holder) * (i + 1));
    const t = arr[i] as T;
    arr[i] = arr[j] as T;
    arr[j] = t;
  }
  return arr;
}

export function effDamage(dmg: number, armor: number): number {
  const d = num(dmg, 0);
  if (d <= 0) return 0;
  return Math.max(1, Math.round((d * 10) / (10 + Math.max(0, num(armor, 0)))));
}

/* --------------------------------- themes -------------------------------- */

export interface ThemeData {
  name: string;
  top: string;
  bot: string;
  sun: string;
  sunY: number;
  star: number;
  rain: number;
  cloud: string;
  far: string;
  farCap: string;
  near: string;
  ground: string;
  edge: string;
  accent: string;
  night: number;
}

/* Ported verbatim from Gaming/airplane-combat.js (THEMES). */
export const CLEAR_DAY: ThemeData = { name: "CLEAR DAY", top: "#7dd3fc", bot: "#e0f2fe", sun: "#fde047", sunY: 90, star: 0, rain: 0, cloud: "#ffffff", far: "#94a3b8", farCap: "#f8fafc", near: "#64748b", ground: "#86efac", edge: "#4ade80", accent: "#4f46e5", night: 0 };

export const THEMES: readonly ThemeData[] = [
  CLEAR_DAY,
  { name: "DAWN PATROL", top: "#fbcfe8", bot: "#fed7aa", sun: "#fb923c", sunY: 150, star: 0, rain: 0, cloud: "#fce7f3", far: "#c084fc", farCap: "#fdf4ff", near: "#a855f7", ground: "#fde68a", edge: "#fbbf24", accent: "#db2777", night: 0 },
  { name: "DUSK STRIKE", top: "#6d28d9", bot: "#fb923c", sun: "#f97316", sunY: 210, star: 0.4, rain: 0, cloud: "#fdba74", far: "#7c3aed", farCap: "#ede9fe", near: "#5b21b6", ground: "#a78bfa", edge: "#8b5cf6", accent: "#f59e0b", night: 0 },
  { name: "NIGHT RAID", top: "#0f172a", bot: "#334155", sun: "#e2e8f0", sunY: 80, star: 1, rain: 0, cloud: "#475569", far: "#1e293b", farCap: "#94a3b8", near: "#0b1220", ground: "#1e293b", edge: "#38bdf8", accent: "#38bdf8", night: 1 },
  { name: "STORM FRONT", top: "#475569", bot: "#94a3b8", sun: "#cbd5e1", sunY: 70, star: 0, rain: 1, cloud: "#64748b", far: "#334155", farCap: "#cbd5e1", near: "#1e293b", ground: "#475569", edge: "#94a3b8", accent: "#0ea5e9", night: 0 },
];

/** Always-defined theme lookup for the view. */
export function themeOf(index: number): ThemeData {
  return THEMES[index] ?? CLEAR_DAY;
}

/* -------------------------------- aircraft ------------------------------- */

export type SpecialKind =
  | "swarm"
  | "ap"
  | "rocket"
  | "barrage"
  | "drone"
  | "sead"
  | "cloak"
  | "carpet"
  | "bigbomb";

export interface AircraftStats {
  label: string;
  hp: number;
  armor: number;
  spd: number;
  gun: number;
  rate: number;
  special: SpecialKind;
  ammo: number;
  sDmg: number;
  sCd: number;
  bombs: number;
  bombCd: number;
  glyph: string;
  twin?: boolean;
  carpet?: boolean;
}

/* Ported verbatim from Gaming/airplane-combat.js (AIRCRAFT). */
const CRAFT_TABLE = {
  interceptor: { label: "Interceptor", hp: 70, armor: 1, spd: 340, gun: 5, rate: 0.075, special: "swarm", ammo: 10, sDmg: 36, sCd: 0.5, bombs: 1, bombCd: 0.9, glyph: "interceptor" },
  fighter: { label: "Fighter", hp: 95, armor: 3, spd: 285, gun: 6, rate: 0.1, special: "ap", ammo: 6, sDmg: 48, sCd: 0.85, bombs: 1, bombCd: 1.0, glyph: "fighter" },
  striker: { label: "Striker", hp: 120, armor: 5, spd: 240, gun: 7, rate: 0.12, special: "carpet", ammo: 8, sDmg: 48, sCd: 1.5, bombs: 1, bombCd: 0.9, carpet: true, glyph: "striker" },
  heli: { label: "Helicopter", hp: 110, armor: 4, spd: 205, gun: 6, rate: 0.09, special: "rocket", ammo: 14, sDmg: 20, sCd: 0.24, bombs: 2, bombCd: 0.8, glyph: "heli" },
  bomber: { label: "Bomber", hp: 165, armor: 7, spd: 180, gun: 5, rate: 0.18, special: "bigbomb", ammo: 10, sDmg: 62, sCd: 1.0, bombs: 3, bombCd: 1.2, glyph: "bomber", twin: true },
  uav: { label: "UAV", hp: 60, armor: 1, spd: 360, gun: 4, rate: 0.06, special: "drone", ammo: 8, sDmg: 24, sCd: 0.6, bombs: 1, bombCd: 0.7, glyph: "uav" },
  gunship: { label: "Gunship", hp: 200, armor: 9, spd: 155, gun: 9, rate: 0.16, special: "barrage", ammo: 6, sDmg: 14, sCd: 2.4, bombs: 4, bombCd: 1.4, glyph: "gunship", twin: true },
  weasel: { label: "Wild Weasel", hp: 130, armor: 4, spd: 265, gun: 6, rate: 0.11, special: "sead", ammo: 5, sDmg: 0, sCd: 6.0, bombs: 2, bombCd: 1.0, glyph: "weasel" },
  stealth: { label: "Stealth", hp: 80, armor: 2, spd: 330, gun: 5, rate: 0.09, special: "cloak", ammo: 5, sDmg: 0, sCd: 5.5, bombs: 1, bombCd: 0.9, glyph: "stealth" },
} as const satisfies Record<string, AircraftStats>;

export type AircraftKey = keyof typeof CRAFT_TABLE;
export const AIRCRAFT: Record<AircraftKey, AircraftStats> = CRAFT_TABLE;
export const CRAFTS: readonly AircraftKey[] = Object.keys(CRAFT_TABLE) as AircraftKey[];

export function isAircraftKey(value: string): value is AircraftKey {
  return Object.prototype.hasOwnProperty.call(AIRCRAFT, value);
}

export function craftOf(key: string): AircraftStats {
  return isAircraftKey(key) ? AIRCRAFT[key] : AIRCRAFT.fighter;
}

export const SPECIAL_LABEL: Record<SpecialKind, string> = {
  swarm: "SWARM",
  ap: "AP MISSILE",
  barrage: "MINIGUN",
  drone: "SEEKER DRONE",
  sead: "SEAD",
  cloak: "CLOAK",
  carpet: "CARPET",
  rocket: "ROCKET POD",
  bigbomb: "NUKE BOMB",
};

/* --------------------------------- enemies ------------------------------- */

export interface EnemyData {
  air: boolean;
  hp: number;
  spd: number;
  dmg: number;
  score: number;
  r: number;
  col: string;
  ram?: boolean;
  boss?: boolean;
}

/* Ported verbatim from Gaming/airplane-combat.js (ENEMY). */
const ENEMY_TABLE = {
  dart: { air: true, hp: 20, spd: 270, dmg: 4, score: 60, r: 14, col: "#db2777" },
  wing: { air: true, hp: 44, spd: 195, dmg: 5, score: 90, r: 16, col: "#dc2626" },
  gunship: { air: true, hp: 125, spd: 100, dmg: 6, score: 190, r: 22, col: "#b45309" },
  drone: { air: true, hp: 12, spd: 255, dmg: 9, score: 45, r: 12, col: "#7c3aed", ram: true },
  seeker: { air: true, hp: 30, spd: 430, dmg: 13, score: 120, r: 15, col: "#e11d48", ram: true },
  orbiter: { air: true, hp: 60, spd: 120, dmg: 6, score: 160, r: 17, col: "#0891b2" },
  lancer: { air: true, hp: 80, spd: 90, dmg: 16, score: 210, r: 19, col: "#be185d" },
  miner: { air: true, hp: 55, spd: 110, dmg: 8, score: 150, r: 16, col: "#65a30d" },
  ace: { air: true, hp: 520, spd: 150, dmg: 8, score: 1500, r: 34, col: "#a21caf", boss: true },
  flak: { air: false, hp: 46, spd: 0, dmg: 8, score: 90, r: 18, col: "#a16207" },
  tank: { air: false, hp: 76, spd: 0, dmg: 12, score: 130, r: 20, col: "#4d7c0f" },
  sam: { air: false, hp: 58, spd: 0, dmg: 14, score: 160, r: 18, col: "#0284c7" },
  warship: { air: false, hp: 240, spd: 0, dmg: 11, score: 280, r: 26, col: "#0e7490" },
  cram: { air: false, hp: 110, spd: 0, dmg: 7, score: 220, r: 19, col: "#c2410c" },
  mortar: { air: false, hp: 62, spd: 0, dmg: 10, score: 170, r: 18, col: "#78716c" },
  tesla: { air: false, hp: 90, spd: 0, dmg: 15, score: 230, r: 19, col: "#7c3aed" },
  core: { air: false, hp: 430, spd: 0, dmg: 0, score: 700, r: 42, col: "#475569" },
  dread: { air: false, hp: 640, spd: 0, dmg: 12, score: 2200, r: 44, col: "#9f1239", boss: true },
} as const satisfies Record<string, EnemyData>;

export type EnemyKey = keyof typeof ENEMY_TABLE;
export const ENEMY: Record<EnemyKey, EnemyData> = ENEMY_TABLE;

export function isEnemyKey(value: string): value is EnemyKey {
  return Object.prototype.hasOwnProperty.call(ENEMY, value);
}

export function enemyOf(kind: string): EnemyData {
  return isEnemyKey(kind) ? ENEMY[kind] : ENEMY.dart;
}

/* ------------------------------- cheats ---------------------------------- */

export interface CheatFlags {
  god: boolean;
  ammo: boolean;
  rapid: boolean;
  oneshot: boolean;
  slow: boolean;
  magnet: boolean;
}

export type CheatKey = keyof CheatFlags;
export type CheatActionKey = "heal" | "refill" | "pow" | "flare" | "score" | "clear";

/* Ported verbatim from Gaming/airplane-combat.js (CHEAT_TOGGLES). */
export const CHEAT_TOGGLES: ReadonlyArray<{ key: CheatKey; label: string }> = [
  { key: "god", label: "Invincible" },
  { key: "ammo", label: "Infinite ammo" },
  { key: "rapid", label: "Rapid fire" },
  { key: "oneshot", label: "One-shot kill" },
  { key: "slow", label: "Slow enemies" },
  { key: "magnet", label: "Pickup magnet" },
];

/* Ported verbatim from Gaming/airplane-combat.js (CHEAT_ACTIONS). */
export const CHEAT_ACTIONS: ReadonlyArray<{ key: CheatActionKey; label: string }> = [
  { key: "heal", label: "Repair hull" },
  { key: "refill", label: "Refill ordnance" },
  { key: "pow", label: "Max gun power" },
  { key: "flare", label: "Refill flares" },
  { key: "score", label: "+2500 score" },
  { key: "clear", label: "Clear wave" },
];

export function defaultCheats(): CheatFlags {
  return { god: false, ammo: false, rapid: false, oneshot: false, slow: false, magnet: false };
}

/* ------------------------------ level planning --------------------------- */

export interface MissionDef {
  name: string;
  theme: number;
  pace: number;
  speed: number;
  hp: number;
  dmg: number;
  air: string;
  ground: string;
  boss: string;
}

export interface AirSpawn {
  t: number;
  kind: EnemyKey;
}

export interface GroundSpawn {
  kind: EnemyKey;
  x: number;
}

export interface LevelPlan {
  air: AirSpawn[];
  ground: GroundSpawn[];
  boss: boolean;
  bossKind: "ace" | "dread";
  theme: number;
  total: number;
  target: number;
  speed: number;
  hpScale: number;
  dmgScale: number;
  mission: string;
}

/* Legacy AIR_GAP: seconds between air spawns per kind. */
export const AIR_GAP: Record<EnemyKey, number> = {
  dart: 1.0,
  wing: 1.2,
  drone: 0.95,
  gunship: 2.6,
  orbiter: 1.8,
  seeker: 0.9,
  miner: 1.8,
  lancer: 2.6,
  ace: 1.2,
  flak: 1.2,
  tank: 1.2,
  sam: 1.2,
  warship: 1.2,
  cram: 1.2,
  mortar: 1.2,
  tesla: 1.2,
  core: 1.2,
  dread: 1.2,
};

/** Legacy parseTable: "dart*3 wing" -> ["dart","dart","dart","wing"]. */
export function parseTable(src: string): EnemyKey[] {
  const out: EnemyKey[] = [];
  for (const tok of String(src || "").trim().split(/\s+/)) {
    if (!tok) continue;
    const match = tok.match(/^([a-z]+)(?:\*(\d+))?$/);
    if (!match) continue;
    const kind = match[1] ?? "";
    if (!isEnemyKey(kind)) continue;
    const count = Math.max(1, Math.min(30, parseInt(match[2] ?? "1", 10) || 1));
    for (let i = 0; i < count; i += 1) out.push(kind);
  }
  return out;
}

/** Legacy expandCampaign: mission row -> deterministic spawn plan. */
export function expandCampaign(def: MissionDef): LevelPlan {
  const pace = clamp(num(def.pace, 1), 0.55, 1.4);
  const air: AirSpawn[] = [];
  let t = 0.8;
  for (const kind of parseTable(def.air)) {
    air.push({ t: Math.round(t * 100) / 100, kind });
    t += (AIR_GAP[kind] ?? 1.2) * pace;
  }
  const ground: GroundSpawn[] = [];
  let gx = 560;
  for (const kind of parseTable(def.ground)) {
    ground.push({ kind, x: Math.round(gx) });
    gx += kind === "warship" ? 210 : kind === "core" || kind === "dread" ? 250 : 165;
  }
  const boss = String(def.boss || "");
  if (boss.includes("ace")) air.push({ t: Math.round(Math.max(4, t * 0.55) * 100) / 100, kind: "ace" });
  if (boss.includes("dread")) ground.push({ kind: "dread", x: 1500 });
  air.sort((a, b) => a.t - b.t);
  return {
    air,
    ground,
    boss: boss.length > 0,
    bossKind: boss.includes("dread") ? "dread" : "ace",
    theme: clamp(def.theme | 0, 0, THEMES.length - 1),
    total: air.length + ground.length,
    target: air.length + ground.length,
    speed: Math.max(60, num(def.speed, 88)),
    hpScale: Math.max(0.5, num(def.hp, 100) / 100),
    dmgScale: Math.max(0.5, num(def.dmg, 100) / 100),
    mission: def.name || "",
  };
}

/**
 * Deterministic endless mission for level 101+ (legacy levelPlan). Seeded per
 * level number, so the same mission is always reproduced - never Math.random().
 */
export function levelPlan(level: number, seed: number): LevelPlan {
  const L = Math.max(1, Math.round(num(level, 1)));
  const base = Math.min(L, CAMPAIGN_TOTAL);
  const tier = Math.max(0, L - CAMPAIGN_TOTAL);
  const r = createRandom((seed ^ (L * 0x9e3779b1)) >>> 0);
  const pool: EnemyKey[] = ["dart", "wing"];
  if (L >= 2) pool.push("drone");
  if (L >= 3) pool.push("gunship", "orbiter");
  if (L >= 4) pool.push("seeker", "miner");
  if (L >= 5) pool.push("lancer");
  if (L >= 6) pool.push("dart", "seeker", "orbiter");
  const airCount = Math.min(30, 6 + Math.round(base * 0.16) + Math.floor(tier / 3));
  const air: AirSpawn[] = [];
  let t = 0.8;
  for (let i = 0; i < airCount; i += 1) {
    const kind = pool[Math.floor(r() * pool.length)] ?? "dart";
    air.push({ t: Math.round(t * 100) / 100, kind });
    t += (kind === "gunship" || kind === "lancer" ? 2.4 : 1.0) + r() * 1.5;
  }
  const boss = L % 5 === 0;
  const bossKind: "ace" | "dread" = L % 10 === 0 ? "dread" : "ace";
  if (boss) air.push({ t: Math.round(t * 0.5 * 100) / 100, kind: bossKind === "ace" ? "ace" : "dart" });
  air.sort((a, b) => a.t - b.t);
  const ground: GroundSpawn[] = [];
  if (L >= 2) {
    const gp: EnemyKey[] = ["flak", "tank"];
    if (L >= 3) gp.push("sam", "mortar");
    if (L >= 4) gp.push("warship", "tesla");
    if (L >= 5) gp.push("cram");
    const gc = Math.min(9, 1 + Math.floor(base * 0.06) + Math.floor(tier / 10));
    for (let i = 0; i < gc; i += 1) {
      ground.push({ kind: gp[Math.floor(r() * gp.length)] ?? "flak", x: Math.round(560 + i * 165 + r() * 90) });
    }
  }
  if (boss && bossKind === "dread") ground.push({ kind: "dread", x: 1240 });
  else if (L % 4 === 0) ground.push({ kind: "core", x: 1240 });
  return {
    air,
    ground,
    boss,
    bossKind,
    theme: Math.floor(r() * THEMES.length),
    total: air.length + ground.length,
    target: air.length + ground.length,
    speed: 88 + base * 1.31 + Math.min(30, tier * 0.4),
    hpScale: 1 + base * 0.014 + Math.min(0.6, tier * 0.01),
    dmgScale: 1 + base * 0.0072 + Math.min(0.4, tier * 0.008),
    mission: "",
  };
}

/**
 * Fairness envelope for one mission plan: every spawn must be a known foe,
 * timings and scales must stay finite and the target list must be sane.
 */
export function planProblems(plan: LevelPlan): string[] {
  const problems: string[] = [];
  if (!Number.isFinite(plan.speed) || plan.speed < 60 || plan.speed > 260) {
    problems.push("Scroll speed must be between 60 and 260.");
  }
  if (!Number.isFinite(plan.hpScale) || plan.hpScale < 0.5 || plan.hpScale > 4) {
    problems.push("Enemy HP scale must be between 0.5 and 4.");
  }
  if (!Number.isFinite(plan.dmgScale) || plan.dmgScale < 0.5 || plan.dmgScale > 3) {
    problems.push("Enemy damage scale must be between 0.5 and 3.");
  }
  if (!Number.isInteger(plan.theme) || plan.theme < 0 || plan.theme >= THEMES.length) {
    problems.push("Theme index is out of range.");
  }
  if (plan.bossKind !== "ace" && plan.bossKind !== "dread") {
    problems.push("Boss kind must be ace or dread.");
  }
  if (plan.target !== plan.air.length + plan.ground.length || plan.total !== plan.target) {
    problems.push("Target count does not match the spawn list.");
  }
  if (plan.target < 1) problems.push("Mission has no targets.");
  if (plan.target > 64) problems.push("Mission spawns more than 64 targets.");

  let lastT = -1;
  for (const spawn of plan.air) {
    if (!isEnemyKey(spawn.kind) || !ENEMY[spawn.kind].air) {
      problems.push(`Air spawn "${spawn.kind}" is not an air enemy.`);
    }
    if (!Number.isFinite(spawn.t) || spawn.t < 0) problems.push("Air spawn time must be a non-negative number.");
    if (spawn.t < lastT) problems.push("Air spawns must be ordered by time.");
    lastT = spawn.t;
  }
  for (const spawn of plan.ground) {
    if (!isEnemyKey(spawn.kind) || ENEMY[spawn.kind].air) {
      problems.push(`Ground spawn "${spawn.kind}" is not a ground enemy.`);
    }
    if (!Number.isFinite(spawn.x) || spawn.x < 0) problems.push("Ground spawn x must be a non-negative number.");
  }
  return problems;
}

/** An action mission is solvable when its plan is valid and has targets. */
export function isPlanSolvable(plan: LevelPlan): boolean {
  return planProblems(plan).length === 0;
}

/* --------------------------------- state --------------------------------- */

export type Phase = "select" | "takeoff" | "play" | "clear" | "over";

export interface InputState {
  kx: number;
  ky: number;
  fire: boolean;
  special: boolean;
  bomb: boolean;
  flare: boolean;
  aim: { x: number; y: number } | null;
}

export const NO_INPUT: InputState = { kx: 0, ky: 0, fire: false, special: false, bomb: false, flare: false, aim: null };

/** Legacy sanitizeInput: clamps a possibly-hostile input payload. */
export function normalizeInput(source: Partial<InputState> | null | undefined): InputState {
  const src = source && typeof source === "object" ? source : {};
  const aim = src.aim && typeof src.aim === "object" ? src.aim : null;
  return {
    kx: clamp(num(src.kx, 0), -1, 1),
    ky: clamp(num(src.ky, 0), -1, 1),
    fire: Boolean(src.fire),
    special: Boolean(src.special),
    bomb: Boolean(src.bomb),
    flare: Boolean(src.flare),
    aim: aim ? { x: clamp(num(aim.x, 0), 0, ARENA_W), y: clamp(num(aim.y, 0), 0, ARENA_H) } : null,
  };
}

export interface PlayerState {
  i: number;
  name: string;
  veh: AircraftKey;
  ready: boolean;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tilt: number;
  spin: number;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  gunCd: number;
  spCd: number;
  bombCd: number;
  barrage: number;
  cloak: number;
  pow: number;
  shield: number;
  flares: number;
  flareCd: number;
  flareRegen: number;
  flash: number;
  score: number;
  kills: number;
  respawn: number;
  delay: number;
}

export interface FoeState {
  id: number;
  kind: EnemyKey;
  x: number;
  y: number;
  base: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  t: number;
  cd: number;
  hit: number;
  burst: number;
  bt: number;
  ph: number;
  ang: number;
  charge: number;
  spawnLeft: number;
  dead: boolean;
  ax?: number;
  ay?: number;
  lockAng?: number;
}

export interface ShotState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  own: number;
  dead: boolean;
  crit: boolean;
}

export type EShotKind = "bullet" | "flak" | "shell" | "mortar" | "sam" | "orb" | "shrap";

export interface EShotState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  kind: EShotKind;
  grav: number;
  turn: number;
  target: number;
  life: number;
  dead: boolean;
  tx?: number;
  ty?: number;
  spd?: number;
}

export type SpecialKindState = "missile" | "rocket" | "bomb";

export interface SpecialState {
  kind: SpecialKindState;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  own: number;
  life: number;
  dead: boolean;
  t: number;
  rot: number;
  smokeT: number;
  delay: number;
  grav: number;
  radius: number;
  nuke: boolean;
  target: number;
  spd: number;
  turn: number;
  blast: number;
  heavy: boolean;
  pierce: number;
  small: boolean;
}

export interface DroneState {
  x: number;
  y: number;
  t: number;
  life: number;
  cd: number;
  own: number;
  dead: boolean;
}

export type PickupKind = "hp" | "ammo" | "gem" | "pow" | "shield";

export interface PickupState {
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  dead: boolean;
}

export type FxKind = "flash" | "fire" | "ring" | "text" | "muzzle" | "dmg" | "combo" | "pulse" | "nuke";

export interface FxState {
  x: number;
  y: number;
  kind: FxKind;
  c: string;
  t: number;
  life: number;
  r0: number;
  txt: string;
}

export type PartKind = "spark" | "debris" | "smoke" | "flame";

export interface PartState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  c: string;
  r: number;
  k: PartKind;
  g: number;
}

export interface BeamState {
  x: number;
  y: number;
  ang: number;
  t: number;
  charge: number;
  life: number;
  dmg: number;
  len: number;
  hit: boolean;
  dead: boolean;
}

export interface MineState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  dead: boolean;
}

export interface FlareState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
}

export interface BannerState {
  txt: string;
  sub: string;
  t: number;
  life: number;
  col: string;
}

export interface GameState extends RandomHolder {
  v: number;
  phase: Phase;
  paused: boolean;
  t: number;
  level: number;
  seed: number;
  scroll: number;
  speed: number;
  levelSpeed: number;
  takeoff: number;
  takeoffMode: "runway" | "ingress";
  grace: number;
  spawnT: number;
  first: number;
  slots: number[];
  order: number[];
  players: PlayerState[];
  plan: AirSpawn[];
  foes: FoeState[];
  shots: ShotState[];
  eshots: EShotState[];
  specials: SpecialState[];
  drones: DroneState[];
  pickups: PickupState[];
  fx: FxState[];
  parts: PartState[];
  beams: BeamState[];
  mines: MineState[];
  flares: FlareState[];
  shake: number;
  flash: number;
  banner: BannerState | null;
  bolt: number;
  boltT: number;
  sead: number;
  left: number;
  total: number;
  kills: number;
  combo: number;
  comboT: number;
  score: number;
  bonus: number;
  best: number;
  theme: number;
  nextId: number;
  hpScale: number;
  dmgScale: number;
  boss: boolean;
  bossKind: "ace" | "dread";
  cheats: CheatFlags;
}

export interface StateOptions {
  seed: number;
  playerName?: string;
  craft?: AircraftKey;
  best?: number;
}

export function makePlayer(i: number, name: string, craft: AircraftKey): PlayerState {
  const a = craftOf(craft);
  return {
    i,
    name,
    veh: craft,
    ready: false,
    alive: true,
    x: 70 + i * 58,
    y: GROUND - 12,
    vx: 0,
    vy: 0,
    tilt: 0,
    spin: 0,
    hp: a.hp,
    maxHp: a.hp,
    ammo: a.ammo,
    maxAmmo: a.ammo,
    gunCd: 0,
    spCd: 0,
    bombCd: 0,
    barrage: 0,
    cloak: 0,
    pow: 0,
    shield: 0,
    flares: 3,
    flareCd: 0,
    flareRegen: 0,
    flash: 0,
    score: 0,
    kills: 0,
    respawn: 0,
    delay: 0,
  };
}

/** Ported makeState: fresh run at the hangar (phase "select"). */
export function createGameState(options: StateOptions): GameState {
  const seed = options.seed >>> 0 || 1;
  const craft = options.craft ?? "fighter";
  const state: GameState = {
    v: 2,
    phase: "select",
    paused: false,
    t: 0,
    level: 1,
    seed,
    rs: seed | 0,
    scroll: 0,
    speed: 90,
    levelSpeed: 90,
    takeoff: 0,
    takeoffMode: "runway",
    grace: 0,
    spawnT: 0,
    first: 0,
    slots: [],
    order: [],
    players: [makePlayer(0, options.playerName || "Player", craft)],
    plan: [],
    foes: [],
    shots: [],
    eshots: [],
    specials: [],
    drones: [],
    pickups: [],
    fx: [],
    parts: [],
    beams: [],
    mines: [],
    flares: [],
    shake: 0,
    flash: 0,
    banner: null,
    bolt: 0,
    boltT: 0,
    sead: 0,
    left: 0,
    total: 0,
    kills: 0,
    combo: 1,
    comboT: 0,
    score: 0,
    bonus: 0,
    best: Math.max(0, Math.floor(options.best ?? 0)),
    theme: 0,
    nextId: 1,
    hpScale: 1,
    dmgScale: 1,
    boss: false,
    bossKind: "ace",
    cheats: defaultCheats(),
  };
  state.first = rndOf(state) < 0.5 ? 0 : 1;
  const idx = state.players.map((p) => p.i);
  state.slots = shuffle(idx.slice(), state);
  state.order = shuffle(idx.slice(), state);
  return state;
}

export function setVehicle(s: GameState, i: number, key: AircraftKey): void {
  const p = s.players[i];
  if (!p) return;
  const a = craftOf(key);
  p.veh = key;
  p.maxHp = a.hp;
  p.hp = a.hp;
  p.maxAmmo = a.ammo;
  p.ammo = a.ammo;
}

/* -------------------------- level start / spawning ------------------------ */

/** Ported startLevel: resets the world, keeps the score and the chosen craft. */
export function startLevel(s: GameState, level: number, plan: LevelPlan, runway: boolean): GameState {
  const L = Math.max(1, Math.round(num(level, 1)));
  s.level = L;
  s.plan = plan.air.map((a) => ({ t: a.t, kind: a.kind }));
  s.foes = [];
  s.shots = [];
  s.eshots = [];
  s.specials = [];
  s.drones = [];
  s.pickups = [];
  s.fx = [];
  s.parts = [];
  s.beams = [];
  s.mines = [];
  s.flares = [];
  s.shake = 0;
  s.flash = 0;
  s.bolt = 0;
  s.boltT = rr(s, 3, 8);
  s.sead = 0;
  s.spawnT = 0;
  s.theme = plan.theme;
  s.total = plan.total;
  s.kills = 0;
  s.combo = 1;
  s.comboT = 0;
  s.bonus = 0;
  s.boss = plan.boss;
  s.bossKind = plan.bossKind;
  s.speed = plan.speed;
  s.levelSpeed = plan.speed;
  s.hpScale = plan.hpScale;
  s.dmgScale = plan.dmgScale;
  s.takeoff = 0;
  s.takeoffMode = runway ? "runway" : "ingress";
  s.phase = "takeoff";
  s.paused = false;
  s.grace = s.first === 0 ? 2.4 : 0;
  s.banner = {
    txt: L <= CAMPAIGN_TOTAL ? `MISSION ${L}` : `ENDLESS ${L}`,
    sub: (plan.mission ? `${plan.mission.toUpperCase()} · ` : "") + (THEMES[plan.theme]?.name ?? ""),
    t: 0,
    life: 2.4,
    col: THEMES[plan.theme]?.accent ?? "#4f46e5",
  };
  for (const g of plan.ground) spawnGround(s, g.kind, g.x);
  for (const p of s.players) {
    const a = craftOf(p.veh);
    p.maxHp = a.hp;
    p.maxAmmo = a.ammo;
    p.ammo = a.ammo;
    p.hp = L === 1 ? a.hp : clamp(p.hp + a.hp * 0.35, a.hp * 0.4, a.hp);
    p.alive = true;
    p.respawn = 0;
    p.gunCd = 0;
    p.spCd = 0;
    p.bombCd = 0;
    p.barrage = 0;
    p.cloak = 0;
    p.flash = 0;
    p.shield = 0;
    p.flares = 3;
    p.flareCd = 0;
    p.flareRegen = 0;
    p.delay = Math.max(0, s.order.indexOf(p.i)) * 0.7;
    p.x = 70;
    p.y = GROUND - 12;
    p.vx = 0;
    p.vy = 0;
    p.tilt = 0;
  }
  if (s.first === 1) {
    for (let i = 0; i < 2 && s.plan.length; i += 1) {
      const next = s.plan.shift();
      if (next) spawnAir(s, next.kind);
    }
  }
  s.left = s.plan.length + s.foes.length;
  return s;
}

export function spawnAir(s: GameState, kind: EnemyKey): FoeState | null {
  const d = enemyOf(kind);
  if (!d.air) return null;
  const hp = Math.round(d.hp * s.hpScale);
  const foe: FoeState = {
    id: s.nextId++,
    kind,
    x: ARENA_W + 50 + rr(s, 0, 90),
    y: rr(s, 80, GROUND - 130),
    base: 0,
    vx: -d.spd,
    vy: 0,
    hp,
    maxHp: hp,
    t: rr(s, 0, 6),
    cd: rr(s, 0.8, 2.2),
    hit: 0,
    burst: 0,
    bt: 0,
    ph: 0,
    ang: 0,
    charge: 0,
    spawnLeft: kind === "ace" ? 6 : 0,
    dead: false,
  };
  foe.base = foe.y;
  if (kind === "ace") {
    foe.x = ARENA_W + 90;
    foe.y = 210;
    foe.base = 210;
    foe.cd = 2.2;
  }
  if (kind === "orbiter") {
    foe.ax = rr(s, 560, 780);
    foe.ay = rr(s, 120, 300);
  }
  if (kind === "lancer") {
    foe.base = rr(s, 90, GROUND - 160);
    foe.y = foe.base;
  }
  s.foes.push(foe);
  if (d.boss) s.banner = { txt: "WARNING", sub: kind === "ace" ? "ACE INBOUND" : "DREADNOUGHT", t: 0, life: 2.6, col: "#dc2626" };
  return foe;
}

export function spawnGround(s: GameState, kind: EnemyKey, x?: number): FoeState | null {
  const d = enemyOf(kind);
  if (d.air) return null;
  const hp = Math.round(d.hp * s.hpScale);
  const foe: FoeState = {
    id: s.nextId++,
    kind,
    x: num(x, ARENA_W + 80),
    y: GROUND,
    base: GROUND,
    vx: -s.speed,
    vy: 0,
    hp,
    maxHp: hp,
    t: rr(s, 0, 6),
    cd: rr(s, 1.2, 3),
    hit: 0,
    burst: 0,
    bt: 0,
    ph: 0,
    ang: 0,
    charge: 0,
    spawnLeft: kind === "core" ? 4 : kind === "dread" ? 6 : 0,
    dead: false,
  };
  s.foes.push(foe);
  if (d.boss) s.banner = { txt: "WARNING", sub: "DREADNOUGHT", t: 0, life: 2.6, col: "#dc2626" };
  return foe;
}

export function foeCenterY(f: FoeState): number {
  const d = enemyOf(f.kind);
  return d.air ? f.y : GROUND - (f.kind === "core" || f.kind === "dread" ? 30 : 14);
}

export function targetPlayer(s: GameState, x: number, y: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const p of s.players) {
    if (!p.alive || p.cloak > 0) continue;
    const distance = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = p;
    }
  }
  return best;
}

/** Homing can be diverted by the nearest flare. */
export function homingPoint(s: GameState, x: number, y: number, p: PlayerState | null): { x: number; y: number } | null {
  let bestFlare: FlareState | null = null;
  let bestDistance = 260 * 260;
  for (const flare of s.flares) {
    const distance = (flare.x - x) * (flare.x - x) + (flare.y - y) * (flare.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestFlare = flare;
    }
  }
  if (bestFlare) return { x: bestFlare.x, y: bestFlare.y };
  return p ? { x: p.x, y: p.y } : null;
}

export function nearestAir(s: GameState, x: number, y: number): FoeState | null {
  let best: FoeState | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const foe of s.foes) {
    if (foe.dead || !enemyOf(foe.kind).air) continue;
    const distance = (foe.x - x) * (foe.x - x) + (foe.y - y) * (foe.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = foe;
    }
  }
  return best;
}

export function foeById(s: GameState, id: number): FoeState | null {
  if (!id) return null;
  for (const foe of s.foes) if (foe.id === id && !foe.dead) return foe;
  return null;
}

/* --------------------------- fx / particles / score ----------------------- */

export function addFx(s: GameState, x: number, y: number, kind: FxKind, col: string, life: number, r0: number, txt = ""): void {
  if (s.fx.length > 40) s.fx.shift();
  s.fx.push({ x, y, kind, c: col, t: 0, life: num(life, 0.45), r0: num(r0, 8), txt });
}

export function addPart(
  s: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  col: string,
  r: number,
  kind: PartKind = "spark",
): void {
  if (s.parts.length > 320) s.parts.shift();
  s.parts.push({ x, y, vx, vy, t: 0, life, c: col, r, k: kind, g: kind === "debris" ? 300 : kind === "smoke" ? -30 : 0 });
}

export function stepFx(s: GameState, dt: number): void {
  for (const f of s.fx) f.t += dt;
  s.fx = s.fx.filter((f) => f.t < f.life);
  for (const p of s.parts) {
    p.t += dt;
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  s.parts = s.parts.filter((p) => p.t < p.life);
}

export function boom(s: GameState, x: number, y: number, r: number, col: string, big: boolean): void {
  addFx(s, x, y, "flash", "#fff7ed", 0.12, r * 0.8);
  addFx(s, x, y, "fire", col || "#f97316", big ? 0.6 : 0.4, r);
  addFx(s, x, y, "ring", "#fde047", 0.45, r * 1.4);
  const n = big ? 26 : 12;
  for (let i = 0; i < n; i += 1) {
    const a = rr(s, 0, 6.283);
    const v = rr(s, 40, big ? 320 : 200);
    addPart(s, x, y, Math.cos(a) * v, Math.sin(a) * v, rr(s, 0.25, 0.6), i % 3 ? "#fbbf24" : "#f87171", rr(s, 1, 2.6), "spark");
  }
  for (let i = 0; i < (big ? 10 : 5); i += 1) {
    const a = rr(s, 0, 6.283);
    const v = rr(s, 30, 160);
    addPart(s, x, y, Math.cos(a) * v, Math.sin(a) * v - 40, rr(s, 0.4, 0.9), "#64748b", rr(s, 1.5, 3), "debris");
  }
  for (let i = 0; i < (big ? 8 : 3); i += 1) {
    addPart(s, x + rr(s, -8, 8), y + rr(s, -8, 8), rr(s, -20, 20), rr(s, -50, -10), rr(s, 0.6, 1.2), "#94a3b8", rr(s, 3, 6), "smoke");
  }
  s.shake = Math.min(18, s.shake + (big ? 12 : r * 0.16));
}

export function dropPickup(s: GameState, x: number, y: number): void {
  const r = rndOf(s);
  const kind: PickupKind = r < 0.3 ? "hp" : r < 0.6 ? "ammo" : r < 0.8 ? "gem" : r < 0.92 ? "pow" : "shield";
  s.pickups.push({ kind, x, y, vx: -s.speed * 0.55, vy: 0, t: 0, life: 13, dead: false });
}

export function killFoe(s: GameState, f: FoeState, own: number): void {
  if (f.dead) return;
  f.dead = true;
  const d = enemyOf(f.kind);
  s.kills += 1;
  s.combo = Math.min(8, s.combo + 1);
  s.comboT = 2.6;
  const gain = Math.round(d.score * (1 + (s.combo - 1) * 0.2));
  s.score += gain;
  const p = s.players[own];
  if (p) {
    p.score += gain;
    p.kills += 1;
  }
  const cy = foeCenterY(f);
  boom(s, f.x, cy, d.boss ? 60 : d.r * 1.5, d.col, Boolean(d.boss));
  addFx(s, f.x, cy - 20, "text", "#334155", 0.8, 0, `+${gain}`);
  if (s.combo > 2 && p) addFx(s, p.x, p.y - 26, "combo", "#f59e0b", 0.6, 0, `x${s.combo}`);
  if (d.boss) {
    s.flash = 0.7;
    s.banner = { txt: "BOSS DOWN", sub: `+${gain}`, t: 0, life: 2, col: "#16a34a" };
  }
  if (rndOf(s) < (d.boss ? 1 : 0.16)) dropPickup(s, f.x, cy);
  if (d.boss) {
    dropPickup(s, f.x - 30, cy);
    dropPickup(s, f.x + 30, cy);
  }
}

export function hurtFoe(s: GameState, f: FoeState, dmg: number, armor: number, own: number): void {
  if (f.dead) return;
  const ed = effDamage(dmg, armor);
  f.hp -= ed;
  f.hit = 0.12;
  addPart(s, f.x + rr(s, -6, 6), foeCenterY(f) + rr(s, -6, 6), rr(s, -60, 60), rr(s, -60, 60), 0.2, "#fde047", 1.6, "spark");
  if (dmg >= 20) addFx(s, f.x, foeCenterY(f) - 14, "dmg", "#0f172a", 0.5, 0, String(ed));
  if (f.hp <= 0) killFoe(s, f, own);
}

export function hurtPlayer(s: GameState, p: PlayerState, dmg: number): void {
  if (!p.alive || s.cheats.god) return;
  if (p.shield > 0) {
    p.shield = Math.max(0, p.shield - 1.5);
    addFx(s, p.x, p.y, "ring", "#38bdf8", 0.35, 20);
    return;
  }
  p.hp -= effDamage(dmg, craftOf(p.veh).armor);
  p.flash = 0.28;
  s.shake = Math.min(14, s.shake + 4);
  addFx(s, p.x, p.y, "ring", "#ef4444", 0.35, 10);
  for (let i = 0; i < 6; i += 1) addPart(s, p.x, p.y, rr(s, -120, 120), rr(s, -120, 120), 0.3, "#f87171", 1.6, "spark");
  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    p.respawn = 5;
    boom(s, p.x, p.y, 30, "#f97316", true);
    s.flash = Math.max(s.flash, 0.35);
  }
}

/* -------------------------------- weapons -------------------------------- */

export function fireGun(s: GameState, p: PlayerState): void {
  const a = craftOf(p.veh);
  const c = s.cheats;
  const crit = p.cloak > 0 ? 2 : 1;
  const dmg = a.gun * (c.oneshot ? 60 : 1) * crit;
  const offs = p.pow >= 2 ? [-7, 0, 7] : p.pow === 1 ? [-5, 5] : a.twin ? [-6, 6] : [0];
  for (const oy of offs) {
    s.shots.push({ x: p.x + 20, y: p.y + oy, vx: 680, vy: p.pow >= 2 ? oy * 9 : 0, dmg, own: p.i, dead: false, crit: crit > 1 });
  }
  p.gunCd = a.rate / (c.rapid ? 3 : 1);
  addFx(s, p.x + 24, p.y, "muzzle", crit > 1 ? "#a21caf" : "#f59e0b", 0.1, 3);
  addPart(s, p.x + 14, p.y + 4, rr(s, -40, 20), rr(s, 40, 90), 0.4, "#d97706", 1.2, "debris");
}

function pushSpecial(s: GameState, partial: Partial<SpecialState> & Pick<SpecialState, "kind" | "x" | "y" | "vx" | "vy" | "dmg" | "own" | "life">): void {
  s.specials.push({
    dead: false,
    t: 0,
    rot: 0,
    smokeT: 0,
    delay: 0,
    grav: 0,
    radius: 0,
    nuke: false,
    target: 0,
    spd: 0,
    turn: 0,
    blast: 0,
    heavy: false,
    pierce: 0,
    small: false,
    ...partial,
  });
}

export function fireSpecial(s: GameState, p: PlayerState): void {
  const a = craftOf(p.veh);
  const c = s.cheats;
  if (!c.ammo && p.ammo <= 0) return;
  const dmg = a.sDmg * (c.oneshot ? 60 : 1);
  const k = a.special;
  if (k === "swarm") {
    for (let i = 0; i < 6; i += 1) {
      const tgt = nearestAir(s, p.x, p.y);
      pushSpecial(s, {
        kind: "missile",
        x: p.x + 10,
        y: p.y + (i - 2.5) * 6,
        vx: 300,
        vy: (i - 2.5) * 60,
        spd: 480,
        turn: 5.2,
        target: tgt ? tgt.id : 0,
        dmg: Math.round(dmg / 3),
        own: p.i,
        life: 4.5,
        small: true,
        delay: i * 0.05,
      });
    }
  } else if (k === "ap") {
    const tgt = nearestAir(s, p.x, p.y);
    pushSpecial(s, {
      kind: "missile",
      x: p.x + 12,
      y: p.y,
      vx: 260,
      vy: 0,
      spd: 330,
      turn: 1.8,
      target: tgt ? tgt.id : 0,
      dmg,
      blast: 62,
      heavy: true,
      pierce: 2,
      own: p.i,
      life: 6,
    });
  } else if (k === "rocket") {
    for (let i = 0; i < 3; i += 1) {
      pushSpecial(s, { kind: "rocket", x: p.x + 18, y: p.y + (i - 1) * 7, vx: 540, vy: (i - 1) * 26, dmg, own: p.i, life: 3, delay: i * 0.07 });
    }
  } else if (k === "barrage") {
    p.barrage = 1.4;
    addFx(s, p.x + 22, p.y, "muzzle", "#f59e0b", 0.2, 6);
  } else if (k === "drone") {
    for (let i = 0; i < 2; i += 1) {
      const slot = i ? 22 : -14;
      s.drones.push({ x: p.x - 28, y: p.y + slot, t: i, cd: 0.35, life: 8, own: p.i, dead: false });
      addFx(s, p.x - 28, p.y + slot, "ring", "#7c3aed", 0.35, 10);
    }
  } else if (k === "sead") {
    s.sead = 5;
    addFx(s, p.x, p.y, "ring", "#f59e0b", 0.7, 30);
    s.banner = { txt: "SEAD", sub: "GROUND DEFENSES JAMMED", t: 0, life: 1.6, col: "#f59e0b" };
  } else if (k === "cloak") {
    p.cloak = 3.5;
    addFx(s, p.x, p.y, "ring", "#a21caf", 0.6, 24);
  } else {
    const n = a.carpet ? 8 : k === "carpet" ? 3 : 1;
    const big = k === "bigbomb";
    const spread = a.carpet ? 38 : 14;
    for (let i = 0; i < n; i += 1) {
      const off = i - (n - 1) / 2;
      pushSpecial(s, {
        kind: "bomb",
        x: p.x + off * spread * 0.4,
        y: p.y + 14 + (i % 2) * 4,
        vx: 90 + p.vx * 0.35 - off * spread,
        vy: 12 + (i % 2) * 8,
        grav: 300,
        dmg,
        nuke: big,
        radius: big ? 150 : a.carpet ? 52 : k === "carpet" ? 58 : 64,
        own: p.i,
        life: 8,
        delay: i * 0.06,
      });
    }
  }
  if (!c.ammo) p.ammo -= 1;
  p.spCd = a.sCd / (c.rapid ? 1.8 : 1);
}

export function fireBomb(s: GameState, p: PlayerState): void {
  const a = craftOf(p.veh);
  const n = Math.max(1, Math.round(num(a.bombs, 1)));
  const dmg = Math.round((a.gun * 2.4 + 8) * (s.cheats.oneshot ? 60 : 1));
  const spread = 11;
  for (let i = 0; i < n; i += 1) {
    const k = i - (n - 1) / 2;
    pushSpecial(s, {
      kind: "bomb",
      x: p.x + k * spread * 0.4,
      y: p.y + 14 + (i % 2) * 4,
      vx: 70 + p.vx * 0.25 - k * spread,
      vy: 12 + (i % 2) * 8,
      grav: 320,
      dmg,
      radius: n > 1 ? 58 : 64,
      own: p.i,
      life: 8,
      delay: i * 0.055,
    });
  }
  p.bombCd = num(a.bombCd, 1) / (s.cheats.rapid ? 1.8 : 1);
  addFx(s, p.x, p.y + 10, "muzzle", "#b45309", 0.12, 4);
}

/** Flares: countermeasure that diverts homing missiles and drones. */
export function fireFlares(s: GameState, p: PlayerState): void {
  if (p.flares <= 0 || p.flareCd > 0) return;
  p.flares -= 1;
  p.flareCd = 0.5;
  for (let i = 0; i < 3; i += 1) {
    s.flares.push({ x: p.x - 10, y: p.y + 6, vx: -60 + rr(s, -30, 30), vy: 40 + i * 30, t: 0, life: 2.2 });
  }
  addFx(s, p.x - 10, p.y + 6, "muzzle", "#fde047", 0.15, 5);
}

export function eShoot(s: GameState, x: number, y: number, tx: number, ty: number, dmg: number, spd: number, kind: EShotKind = "bullet"): void {
  const dx = tx - x;
  const dy = ty - y;
  const n = Math.hypot(dx, dy) || 1;
  s.eshots.push({ x, y, vx: (dx / n) * spd, vy: (dy / n) * spd, dmg, kind, grav: 0, turn: 0, target: -1, life: 6, dead: false });
}

export function shellShot(s: GameState, f: FoeState, p: PlayerState, dmg: number): void {
  const x = f.x - 18;
  const y = GROUND - 20;
  const dx = p.x - x;
  const dy = p.y - y;
  const g = 260;
  const tt = Math.max(0.5, Math.abs(dx) / 260);
  s.eshots.push({ x, y, vx: dx / tt, vy: dy / tt - 0.5 * g * tt, dmg, kind: "shell", grav: g, turn: 0, target: -1, life: 6, dead: false });
}

export function mortarShot(s: GameState, f: FoeState, p: PlayerState, dmg: number): void {
  const x = f.x;
  const y = GROUND - 24;
  const tx = p.x + rr(s, -30, 30);
  const ty = p.y;
  const g = 300;
  const tt = 1.3;
  s.eshots.push({ x, y, vx: (tx - x) / tt, vy: (ty - y) / tt - 0.5 * g * tt, dmg, kind: "mortar", grav: g, turn: 0, target: -1, life: 6, tx, ty, dead: false });
  addFx(s, x, y, "muzzle", "#78716c", 0.15, 4);
}

export function samShot(s: GameState, f: FoeState, p: PlayerState, dmg: number): void {
  s.eshots.push({ x: f.x, y: GROUND - 26, vx: -40, vy: -210, dmg, kind: "sam", grav: 0, turn: 2.1, target: p.i, spd: 235, life: 6.5, dead: false });
  addFx(s, f.x, GROUND - 26, "muzzle", "#0284c7", 0.2, 5);
}

export function groundBoom(s: GameState, x: number, dmg: number, radius: number, own: number): void {
  boom(s, x, GROUND - 10, radius * 0.5, "#f97316", radius > 100);
  for (const f of s.foes) {
    if (f.dead) continue;
    const d = enemyOf(f.kind);
    const cy = foeCenterY(f);
    const reach = radius + (d.air ? 0 : d.r);
    if (Math.abs(f.x - x) < reach && Math.abs(cy - (GROUND - 10)) < radius + 34) hurtFoe(s, f, dmg, d.air ? 2 : 4, own);
  }
}

/* ----------------------------- per-entity steps --------------------------- */

export function stepTakeoff(s: GameState, dt: number): void {
  s.takeoff += dt;
  const runway = s.takeoffMode === "runway";
  const T = runway ? 3.6 : 1.4;
  let done = true;
  for (const p of s.players) {
    const u = clamp((s.takeoff - p.delay) / T, 0, 1);
    if (u < 1) done = false;
    const slot = SLOTS[s.slots[p.i] ?? 0] ?? DEFAULT_SLOT;
    if (runway) {
      if (u < 0.62) {
        const k = u / 0.62;
        p.x = lerp(70, 430, k * k);
        p.y = GROUND - 12;
        p.tilt = -0.2 * clamp((k - 0.72) / 0.28, 0, 1);
        p.vx = 200 + 520 * k;
        p.vy = 0;
      } else {
        const k = (u - 0.62) / 0.38;
        const e = 1 - Math.pow(1 - k, 2);
        p.x = lerp(430, slot.x, e);
        p.y = lerp(GROUND - 12, slot.y, e);
        p.tilt = -0.2 * (1 - k);
        p.vx = lerp(520, 120, k);
        p.vy = 0;
      }
    } else {
      const e = 1 - Math.pow(1 - u, 2);
      p.x = lerp(-70, slot.x, e);
      p.y = lerp(slot.y + 40, slot.y, e);
      p.tilt = 0;
      p.vx = 420 * (1 - u);
      p.vy = 0;
    }
  }
  if (runway) s.speed = 60 + 340 * clamp(s.takeoff / T, 0, 1);
  s.scroll += s.speed * dt;
  if (done) {
    s.phase = "play";
    s.speed = num(s.levelSpeed, 88 + Math.min(s.level, 12) * 4);
    for (const p of s.players) {
      p.vx = 0;
      p.vy = 0;
      p.tilt = 0;
    }
  }
}

export function stepPlayer(s: GameState, p: PlayerState, dt: number, inp: InputState | null): void {
  p.flash = Math.max(0, p.flash - dt);
  p.spin += dt;
  p.barrage = Math.max(0, p.barrage - dt);
  p.cloak = Math.max(0, p.cloak - dt);
  p.shield = Math.max(0, p.shield - dt);
  p.flareCd = Math.max(0, p.flareCd - dt);
  if (p.flares < 3) {
    p.flareRegen += dt;
    if (p.flareRegen > 8) {
      p.flareRegen = 0;
      p.flares += 1;
    }
  }
  if (s.phase !== "play") return;
  if (!p.alive) {
    p.respawn -= dt;
    if (p.respawn <= 0 && s.players.some((q) => q.alive)) {
      const a = craftOf(p.veh);
      p.alive = true;
      p.hp = Math.round(a.hp * 0.6);
      p.ammo = a.ammo;
      p.pow = 0;
      p.x = 90;
      p.y = 200;
      p.flash = 0.6;
      p.bombCd = 0;
      p.barrage = 0;
      p.cloak = 0;
      addFx(s, p.x, p.y, "ring", "#4f46e5", 0.6, 20);
    }
    return;
  }
  const a = craftOf(p.veh);
  const spd = a.spd;
  let vx = 0;
  let vy = 0;
  if (inp && inp.aim) {
    const dx = inp.aim.x - p.x;
    const dy = inp.aim.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      const k = Math.min(1, (spd * dt) / d);
      vx = (dx * k) / dt;
      vy = (dy * k) / dt;
    }
  } else if (inp) {
    vx = clamp(num(inp.kx, 0), -1, 1) * spd;
    vy = clamp(num(inp.ky, 0), -1, 1) * spd;
    const n = Math.hypot(vx, vy);
    if (n > spd) {
      vx *= spd / n;
      vy *= spd / n;
    }
  }
  p.vx = vx;
  p.vy = vy;
  p.x = clamp(p.x + vx * dt, BOUND.x0, BOUND.x1);
  p.y = clamp(p.y + vy * dt, BOUND.y0, BOUND.y1);
  p.tilt += (clamp(vy / spd, -1, 1) * 0.32 - p.tilt) * Math.min(1, dt * 10);
  p.gunCd -= dt;
  p.spCd -= dt;
  p.bombCd -= dt;
  if (inp && inp.fire && p.gunCd <= 0) fireGun(s, p);
  if (inp && inp.special && p.spCd <= 0) fireSpecial(s, p);
  if (inp && inp.bomb && p.bombCd <= 0) fireBomb(s, p);
  if (inp && inp.flare) fireFlares(s, p);
  if (p.barrage > 0 && p.gunCd <= 0) {
    fireGun(s, p);
    p.gunCd = 0.035;
  }
  /* afterburner / exhaust trail */
  if (Math.hypot(vx, vy) > 60 && rndOf(s) < 0.5) {
    addPart(s, p.x - 22, p.y + rr(s, -2, 2), -80 + rr(s, -20, 20), rr(s, -10, 10), 0.3, p.cloak > 0 ? "#a21caf" : "#fbbf24", 1.6, "flame");
  }
}

export function moveFoe(s: GameState, f: FoeState, nx: number, ny: number, dt: number): void {
  f.vx = (nx - f.x) / dt;
  f.vy = (ny - f.y) / dt;
  f.x = nx;
  f.y = ny;
  void s;
}

export function stepFoe(s: GameState, f: FoeState, dt: number, combat: boolean): void {
  const d = enemyOf(f.kind);
  f.t += dt;
  f.hit = Math.max(0, f.hit - dt);
  if (!d.air) {
    f.vx = -s.speed;
    f.vy = 0;
    f.x += f.vx * dt;
    if (f.x < -90) f.x = ARENA_W + 90 + rr(s, 0, 260);
    if (!combat || f.x < 30 || f.x > ARENA_W - 6) return;
    if (s.sead > 0 && !d.boss) return;
    f.cd -= dt;
    const dmg = d.dmg * s.dmgScale;
    if ((f.kind === "tank" || f.kind === "warship") && f.burst > 0) {
      f.bt -= dt;
      if (f.bt <= 0) {
        const bp = targetPlayer(s, f.x, GROUND - 20);
        if (bp) shellShot(s, f, bp, dmg);
        f.burst -= 1;
        f.bt = 0.22;
      }
    }
    /* Tesla: charge then area pulse. */
    if (f.kind === "tesla") {
      if (f.charge > 0) {
        f.charge -= dt;
        if (f.charge <= 0) {
          addFx(s, f.x, GROUND - 24, "pulse", "#7c3aed", 0.5, 150);
          s.shake = Math.min(14, s.shake + 5);
          for (const p of s.players) if (p.alive && Math.hypot(p.x - f.x, p.y - (GROUND - 24)) < 150) hurtPlayer(s, p, dmg);
          f.cd = rr(s, 3.4, 4.6);
        }
      } else if (f.cd <= 0) {
        f.charge = 0.9;
        addFx(s, f.x, GROUND - 24, "muzzle", "#7c3aed", 0.3, 6);
      }
      return;
    }
    if (f.cd > 0) return;
    const p = targetPlayer(s, f.x, GROUND - 20);
    if (!p) {
      f.cd = 1;
      return;
    }
    if (f.kind === "flak") {
      f.cd = rr(s, 1.7, 2.6);
      eShoot(s, f.x, GROUND - 28, p.x, p.y, dmg, 250, "flak");
    } else if (f.kind === "mortar") {
      f.cd = rr(s, 2.6, 3.6);
      mortarShot(s, f, p, dmg);
    } else if (f.kind === "tank" || f.kind === "warship") {
      f.cd = rr(s, 3.2, 4.4);
      f.burst = 3;
      f.bt = 0;
    } else if (f.kind === "sam") {
      f.cd = rr(s, 3.0, 4.4);
      samShot(s, f, p, dmg);
    } else if (f.kind === "cram") {
      f.cd = rr(s, 0.7, 1.1);
      let best: SpecialState | null = null;
      let bd = 330 * 330;
      for (const sp of s.specials) {
        if (sp.dead || sp.kind === "bomb") continue;
        const dd = (sp.x - f.x) * (sp.x - f.x) + (sp.y - (GROUND - 24)) * (sp.y - (GROUND - 24));
        if (dd < bd) {
          bd = dd;
          best = sp;
        }
      }
      if (best) {
        best.dead = true;
        addFx(s, best.x, best.y, "ring", "#fb923c", 0.35, 9);
        addFx(s, f.x, GROUND - 24, "muzzle", "#fb923c", 0.2, 5);
      } else eShoot(s, f.x, GROUND - 26, p.x, p.y, dmg, 300, "flak");
    } else if (f.kind === "core") {
      f.cd = rr(s, 2.2, 3.2);
      for (let i = -1; i <= 1; i += 1) eShoot(s, f.x, GROUND - 46, p.x + i * 90, p.y, 6 * s.dmgScale, 230, "flak");
      if (f.spawnLeft > 0) {
        f.spawnLeft -= 1;
        const a = spawnAir(s, "dart");
        if (a) {
          a.x = f.x;
          a.y = GROUND - 70;
          a.base = a.y;
        }
      }
    } else if (f.kind === "dread") {
      /* Ground boss, 4 phases: fan shell, double SAM, spiral orb, spawn + mine. */
      f.ph = (f.ph + 1) % 4;
      f.cd = f.ph === 2 ? 2.6 : 2.2;
      if (f.ph === 0) {
        for (let i = -2; i <= 2; i += 1) shellShot(s, f, { ...p, x: p.x + i * 60 }, dmg);
      } else if (f.ph === 1) {
        samShot(s, f, p, dmg);
        samShot(s, f, p, dmg);
      } else if (f.ph === 2) {
        f.burst = 14;
        f.bt = 0;
        f.ang = rr(s, 0, 6.28);
      } else {
        if (f.spawnLeft > 0) {
          f.spawnLeft -= 1;
          const a = spawnAir(s, "drone");
          if (a) {
            a.x = f.x;
            a.y = GROUND - 80;
            a.base = a.y;
          }
        }
        s.mines.push({ x: f.x, y: GROUND - 60, vx: -s.speed * 0.5, vy: -20, t: 0, life: 10, dead: false });
      }
    }
    if (f.kind === "dread" && f.burst > 0) {
      f.bt -= dt;
      if (f.bt <= 0) {
        f.burst -= 1;
        f.bt = 0.09;
        f.ang += 0.55;
        eShoot(s, f.x, GROUND - 40, f.x + Math.cos(f.ang) * 100, GROUND - 40 + Math.sin(f.ang) * 100, dmg * 0.7, 200, "orb");
      }
    }
    return;
  }
  const p = targetPlayer(s, f.x, f.y);
  let nx = f.x;
  let ny = f.y;
  if (f.kind === "dart") {
    nx = f.x - d.spd * dt;
    ny = clamp(f.base + Math.sin(f.t * 3.2) * 48, 56, GROUND - 70);
  } else if (f.kind === "wing") {
    const tx = p ? Math.min(p.x + 190, ARENA_W - 70) : f.x - 200;
    const ty = p ? p.y + Math.sin(f.t * 2.1) * 30 : f.base;
    const dx = tx - f.x;
    const dy = ty - f.y;
    const n = Math.hypot(dx, dy) || 1;
    nx = f.x + (dx / n) * d.spd * dt;
    ny = clamp(f.y + (dy / n) * d.spd * dt, 56, GROUND - 70);
  } else if (f.kind === "gunship") {
    nx = f.x - (f.x > 660 ? d.spd : 14) * dt;
    ny = clamp(f.base + Math.sin(f.t * 1.1) * 54, 70, GROUND - 110);
  } else if (f.kind === "drone") {
    const hp = homingPoint(s, f.x, f.y, p);
    const tx = hp ? hp.x : -80;
    const ty = hp ? hp.y : f.base;
    const dx = tx - f.x;
    const dy = ty - f.y;
    const n = Math.hypot(dx, dy) || 1;
    nx = f.x + (dx / n) * d.spd * dt;
    ny = clamp(f.y + (dy / n) * d.spd * dt, 46, GROUND - 40);
  } else if (f.kind === "seeker") {
    nx = f.x - d.spd * dt;
    ny = f.base;
  } else if (f.kind === "orbiter") {
    f.ax = num(f.ax, 680);
    f.ay = num(f.ay, 200);
    nx = f.ax + Math.cos(f.t * 1.4) * 70;
    ny = clamp(f.ay + Math.sin(f.t * 1.4) * 60, 70, GROUND - 90);
  } else if (f.kind === "lancer") {
    nx = f.x - (f.x > 700 ? d.spd : 10) * dt;
    ny = clamp(f.base + Math.sin(f.t * 0.9) * 30, 70, GROUND - 120);
  } else if (f.kind === "miner") {
    nx = f.x - (f.x > 640 ? d.spd : 20) * dt;
    ny = clamp(f.base + Math.sin(f.t * 1.3) * 40, 70, GROUND - 110);
  } else if (f.kind === "ace") {
    const anchor = 720 + Math.sin(f.t * 0.6) * 70;
    nx = f.x + clamp(anchor - f.x, -d.spd * dt, d.spd * dt);
    ny = clamp(210 + Math.sin(f.t * 0.85) * 130, 80, GROUND - 120);
    if (f.ph === 3 && f.burst > 0) nx = f.x - 260 * dt; /* dash */
  }
  if (nx < -80) {
    nx = ARENA_W + 60 + rr(s, 0, 170);
    f.base = rr(s, 80, GROUND - 140);
    ny = f.base;
  }
  if (nx > ARENA_W + 240) {
    nx = ARENA_W + 60;
    ny = clamp(ny, 56, GROUND - 70);
  }
  moveFoe(s, f, nx, ny, dt);
  if (!combat || !p || f.x < 20 || f.x > ARENA_W - 4) return;
  const dmg = d.dmg * s.dmgScale;
  if (d.ram) return;
  f.cd -= dt;
  if (f.kind === "gunship") {
    if (f.burst > 0) {
      f.bt -= dt;
      if (f.bt <= 0) {
        f.burst -= 1;
        f.bt = 0.16;
        eShoot(s, f.x - 16, f.y, p.x, p.y, dmg, 320, "bullet");
      }
    } else if (f.cd <= 0) {
      f.cd = rr(s, 2.2, 3.0);
      f.burst = 3;
      f.bt = 0;
    }
    return;
  }
  if (f.kind === "orbiter") {
    if (f.cd <= 0) {
      f.cd = rr(s, 2.4, 3.2);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * 6.283 + f.t;
        eShoot(s, f.x, f.y, f.x + Math.cos(a) * 100, f.y + Math.sin(a) * 100, dmg, 180, "orb");
      }
      addFx(s, f.x, f.y, "ring", "#0891b2", 0.3, 18);
    }
    return;
  }
  if (f.kind === "lancer") {
    if (f.charge > 0) {
      f.charge -= dt;
      if (f.charge <= 0) {
        const ang = Math.atan2(p.y - f.y, p.x - f.x);
        s.beams.push({ x: f.x - 14, y: f.y, ang, t: 0, charge: 0, life: 0.5, dmg, len: 900, hit: false, dead: false });
        s.shake = Math.min(12, s.shake + 4);
      }
    } else if (f.cd <= 0) {
      f.cd = rr(s, 3.2, 4.2);
      f.charge = 0.8;
      f.lockAng = Math.atan2(p.y - f.y, p.x - f.x);
    }
    return;
  }
  if (f.kind === "miner") {
    if (f.cd <= 0) {
      f.cd = rr(s, 1.6, 2.4);
      s.mines.push({ x: f.x, y: f.y + 10, vx: -s.speed * 0.5, vy: 10, t: 0, life: 12, dead: false });
    }
    return;
  }
  if (f.kind === "ace") {
    if (f.burst > 0) {
      f.bt -= dt;
      if (f.bt <= 0) {
        f.burst -= 1;
        f.bt = 0.08;
        f.ang += 0.5;
        eShoot(s, f.x - 20, f.y, f.x - 20 + Math.cos(f.ang) * 100, f.y + Math.sin(f.ang) * 100, dmg * 0.7, 210, "orb");
      }
    }
    if (f.cd <= 0) {
      f.ph = (f.ph + 1) % 4;
      f.cd = f.ph === 2 ? 2.8 : 2.2;
      if (f.ph === 0) {
        for (let i = -2; i <= 2; i += 1) eShoot(s, f.x - 26, f.y, p.x + i * 70, p.y + i * 46, dmg, 300, "bullet");
      } else if (f.ph === 1) {
        for (let i = 0; i < 2; i += 1) {
          s.eshots.push({ x: f.x - 20, y: f.y + (i ? 14 : -14), vx: -160, vy: i ? 90 : -90, dmg: dmg * 1.4, kind: "sam", grav: 0, turn: 2.4, target: p.i, spd: 250, life: 6, dead: false });
        }
      } else if (f.ph === 2) {
        f.burst = 16;
        f.bt = 0;
        f.ang = rr(s, 0, 6.28);
      } else {
        f.burst = 6;
        f.bt = 0;
        if (f.spawnLeft > 0) {
          for (let i = 0; i < 2 && f.spawnLeft > 0; i += 1) {
            f.spawnLeft -= 1;
            const a = spawnAir(s, "drone");
            if (a) {
              a.x = f.x - 20;
              a.y = f.y + (i ? 22 : -22);
              a.base = a.y;
            }
          }
        }
      }
    }
    return;
  }
  if (f.cd <= 0) {
    f.cd = f.kind === "dart" ? rr(s, 1.1, 2.0) : rr(s, 1.0, 1.8);
    eShoot(s, f.x - 16, f.y, p.x, p.y, dmg, f.kind === "dart" ? 350 : 320, "bullet");
  }
}

export function stepShots(s: GameState, dt: number): void {
  for (const b of s.shots) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x > ARENA_W + 30 || b.x < -30 || b.y < -30 || b.y > ARENA_H + 30) b.dead = true;
  }
}

export function stepEShots(s: GameState, dt: number): void {
  for (const b of s.eshots) {
    b.life -= dt;
    if (b.kind === "sam") {
      const p = s.players[b.target];
      const hp = homingPoint(s, b.x, b.y, p && p.alive ? p : null);
      let ang = Math.atan2(b.vy, b.vx);
      if (hp) {
        const desired = Math.atan2(hp.y - b.y, hp.x - b.x);
        let diff = desired - ang;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        ang += clamp(diff, -b.turn * dt, b.turn * dt);
      }
      const spd = num(b.spd, 235);
      b.vx = Math.cos(ang) * spd;
      b.vy = Math.sin(ang) * spd;
      if (rndOf(s) < 0.4) addPart(s, b.x, b.y, rr(s, -10, 10), rr(s, -10, 10), 0.3, "#94a3b8", 1.6, "smoke");
    }
    if (b.kind === "mortar" && rndOf(s) < 0.5) addPart(s, b.x, b.y, 0, -10, 0.3, "#94a3b8", 1.6, "smoke");
    b.vy += num(b.grav, 0) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    /* Mortar airburst at the target point -> shrapnel ring. */
    if (b.kind === "mortar" && b.vy > 0 && b.y >= num(b.ty, b.y)) {
      b.dead = true;
      addFx(s, b.x, b.y, "fire", "#78716c", 0.35, 16);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * 6.283;
        eShoot(s, b.x, b.y, b.x + Math.cos(a) * 60, b.y + Math.sin(a) * 60, b.dmg * 0.6, 200, "shrap");
      }
    }
    if (b.life <= 0 || b.x < -40 || b.x > ARENA_W + 60 || b.y < -60 || b.y > ARENA_H + 40) {
      if (b.kind === "sam" && b.life <= 0) addFx(s, b.x, b.y, "ring", "#0284c7", 0.35, 8);
      b.dead = true;
    }
  }
}

export function stepSpecials(s: GameState, dt: number): void {
  for (const sp of s.specials) {
    sp.life -= dt;
    if (sp.delay > 0) {
      sp.delay -= dt;
      continue;
    }
    if (sp.kind === "missile") {
      let tgt = foeById(s, sp.target);
      if (!tgt) {
        tgt = nearestAir(s, sp.x, sp.y);
        sp.target = tgt ? tgt.id : 0;
      }
      let ang = Math.atan2(sp.vy, sp.vx);
      if (tgt) {
        const desired = Math.atan2(foeCenterY(tgt) - sp.y, tgt.x - sp.x);
        let diff = desired - ang;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        ang += clamp(diff, -sp.turn * dt, sp.turn * dt);
      }
      sp.vx = Math.cos(ang) * sp.spd;
      sp.vy = Math.sin(ang) * sp.spd;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      if (rndOf(s) < 0.6) addPart(s, sp.x, sp.y, rr(s, -10, 10), rr(s, -10, 10), 0.3, sp.heavy ? "#fbbf24" : "#c084fc", 1.6, "smoke");
      for (const f of s.foes) {
        if (f.dead) continue;
        const d = enemyOf(f.kind);
        if (Math.hypot(f.x - sp.x, foeCenterY(f) - sp.y) < d.r + 6) {
          hurtFoe(s, f, sp.dmg, d.air ? 2 : 4, sp.own);
          if (sp.pierce > 0) {
            sp.pierce -= 1;
          } else {
            sp.dead = true;
            boom(s, sp.x, sp.y, sp.heavy ? 22 : 12, sp.heavy ? "#f59e0b" : "#a21caf", false);
          }
          if (sp.blast) {
            addFx(s, sp.x, sp.y, "ring", "#fde047", 0.5, sp.blast * 0.7);
            for (const q of s.foes) {
              if (q.dead || q.id === f.id) continue;
              const qd = enemyOf(q.kind);
              if (Math.hypot(q.x - sp.x, foeCenterY(q) - sp.y) < sp.blast) hurtFoe(s, q, Math.round(sp.dmg * 0.6), qd.air ? 2 : 4, sp.own);
            }
          }
          break;
        }
      }
    } else if (sp.kind === "rocket") {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      if (rndOf(s) < 0.6) addPart(s, sp.x, sp.y, -20, rr(s, -8, 8), 0.25, "#94a3b8", 1.4, "smoke");
      for (const f of s.foes) {
        if (f.dead) continue;
        const d = enemyOf(f.kind);
        if (Math.hypot(f.x - sp.x, foeCenterY(f) - sp.y) < d.r + 8) {
          sp.dead = true;
          boom(s, sp.x, sp.y, 14, "#a21caf", false);
          hurtFoe(s, f, sp.dmg, 3, sp.own);
          break;
        }
      }
      if (!sp.dead && sp.y > GROUND - 12) {
        sp.dead = true;
        groundBoom(s, sp.x, sp.dmg, 46, sp.own);
      }
    } else {
      sp.t += dt;
      sp.vy += sp.grav * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.rot += dt * 5;
      sp.smokeT += dt;
      if (sp.smokeT >= 0.07) {
        sp.smokeT = 0;
        addPart(s, sp.x, sp.y - 7, 0, -20, 0.35, "#94a3b8", 2.4, "smoke");
      }
      if (sp.y > GROUND - 8) {
        sp.dead = true;
        groundBoom(s, sp.x, sp.dmg, sp.radius, sp.own);
        if (sp.nuke) {
          addFx(s, sp.x, GROUND - 12, "nuke", "#fde047", 1.2, sp.radius * 0.55);
          s.flash = 0.8;
          s.shake = 18;
          for (let i = 0; i < 10; i += 1) {
            addPart(s, sp.x + rr(s, -60, 60), GROUND - rr(s, 8, 70), rr(s, -30, 30), rr(s, -80, -20), 1.1, "#94a3b8", rr(s, 4, 8), "smoke");
          }
        }
      }
    }
    if (sp.life <= 0 || sp.x > ARENA_W + 60 || sp.x < -60 || sp.y < -80) sp.dead = true;
  }
}

export function stepDrones(s: GameState, dt: number): void {
  for (const d of s.drones) {
    d.t += dt;
    d.life -= dt;
    d.cd -= dt;
    const p = s.players[d.own];
    if (p && p.alive) {
      const tx = p.x - 34;
      const ty = p.y + 18 + Math.sin(d.t * 2.4) * 10;
      d.x += (tx - d.x) * Math.min(1, dt * 6);
      d.y += (ty - d.y) * Math.min(1, dt * 6);
      if (d.cd <= 0) {
        const tgt = nearestAir(s, d.x, d.y);
        if (tgt) {
          s.shots.push({
            x: d.x + 8,
            y: d.y,
            vx: 640,
            vy: clamp((foeCenterY(tgt) - d.y) * 1.6, -260, 260),
            dmg: Math.round(craftOf(p.veh).sDmg * 0.5),
            own: d.own,
            dead: false,
            crit: false,
          });
          addFx(s, d.x + 8, d.y, "muzzle", "#c084fc", 0.1, 2.5);
          d.cd = 0.42;
        } else d.cd = 0.2;
      }
    } else d.x -= 60 * dt;
    if (d.life <= 0) d.dead = true;
  }
  s.drones = s.drones.filter((d) => !d.dead);
}

export function stepPickups(s: GameState, dt: number): void {
  for (const u of s.pickups) {
    u.t += dt;
    u.life -= dt;
    if (s.cheats.magnet) {
      const p = targetPlayer(s, u.x, u.y);
      if (p) {
        const dx = p.x - u.x;
        const dy = p.y - u.y;
        const n = Math.hypot(dx, dy) || 1;
        u.vx = (dx / n) * 320;
        u.vy = (dy / n) * 320;
      }
    } else u.vy = Math.sin(u.t * 2.4) * 26;
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    if (u.life <= 0 || u.x < -40) u.dead = true;
  }
}

export function stepBeams(s: GameState, dt: number): void {
  for (const b of s.beams) {
    b.t += dt;
    if (b.t > b.charge && !b.hit) {
      for (const p of s.players) {
        if (!p.alive) continue;
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const proj = dx * Math.cos(b.ang) + dy * Math.sin(b.ang);
        const perp = Math.abs(-dx * Math.sin(b.ang) + dy * Math.cos(b.ang));
        if (proj > 0 && proj < b.len && perp < 12) {
          b.hit = true;
          hurtPlayer(s, p, b.dmg);
          addFx(s, p.x, p.y, "fire", "#be185d", 0.3, 14);
        }
      }
    }
    if (b.t > b.charge + b.life) b.dead = true;
  }
  s.beams = s.beams.filter((b) => !b.dead);
}

export function stepMines(s: GameState, dt: number): void {
  for (const m of s.mines) {
    m.t += dt;
    m.life -= dt;
    m.x += m.vx * dt;
    m.y += m.vy * dt + Math.sin(m.t * 3) * 12 * dt;
    for (const p of s.players) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - m.x, p.y - m.y) < 26) {
        m.dead = true;
        boom(s, m.x, m.y, 20, "#65a30d", false);
        hurtPlayer(s, p, 10 * s.dmgScale);
        break;
      }
    }
    if (m.life <= 0 || m.x < -40) m.dead = true;
  }
  s.mines = s.mines.filter((m) => !m.dead);
}

export function stepFlares(s: GameState, dt: number): void {
  for (const f of s.flares) {
    f.t += dt;
    f.life -= dt;
    f.vy += 60 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (rndOf(s) < 0.7) addPart(s, f.x, f.y, rr(s, -20, 20), rr(s, -20, 20), 0.3, "#fde047", 1.6, "flame");
  }
  s.flares = s.flares.filter((f) => f.life > 0);
}

export function collide(s: GameState): void {
  for (const b of s.shots) {
    if (b.dead) continue;
    for (const m of s.mines) {
      if (m.dead) continue;
      if (Math.hypot(m.x - b.x, m.y - b.y) < 12) {
        m.dead = true;
        b.dead = true;
        boom(s, m.x, m.y, 14, "#65a30d", false);
        s.score += 30;
        break;
      }
    }
    if (b.dead) continue;
    for (const f of s.foes) {
      if (f.dead) continue;
      const d = enemyOf(f.kind);
      if (Math.hypot(f.x - b.x, foeCenterY(f) - b.y) < d.r) {
        b.dead = true;
        addFx(s, b.x, b.y, "muzzle", b.crit ? "#a21caf" : "#f59e0b", 0.12, 3);
        hurtFoe(s, f, b.dmg, d.boss ? 6 : d.air ? 2 : 4, b.own);
        break;
      }
    }
  }
  for (const b of s.eshots) {
    if (b.dead) continue;
    for (const p of s.players) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) < 15) {
        b.dead = true;
        hurtPlayer(s, p, b.dmg);
        break;
      }
    }
  }
  for (const f of s.foes) {
    const d = enemyOf(f.kind);
    if (f.dead || !d.ram) continue;
    for (const p of s.players) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - f.x, p.y - f.y) < d.r + 13) {
        f.dead = true;
        boom(s, f.x, f.y, 18, d.col, false);
        hurtPlayer(s, p, d.dmg * s.dmgScale);
        break;
      }
    }
  }
  for (const u of s.pickups) {
    if (u.dead) continue;
    for (const p of s.players) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - u.x, p.y - u.y) < 26) {
        u.dead = true;
        if (u.kind === "hp") {
          p.hp = Math.min(p.maxHp, p.hp + 25);
          addFx(s, p.x, p.y, "text", "#047857", 0.8, 0, "+HULL");
        } else if (u.kind === "ammo") {
          p.ammo = Math.min(p.maxAmmo, p.ammo + Math.ceil(p.maxAmmo * 0.4));
          addFx(s, p.x, p.y, "text", "#0284c7", 0.8, 0, "+AMMO");
        } else if (u.kind === "pow") {
          p.pow = Math.min(2, p.pow + 1);
          addFx(s, p.x, p.y, "text", "#dc2626", 0.8, 0, `POWER ${p.pow + 1}`);
          addFx(s, p.x, p.y, "ring", "#dc2626", 0.4, 18);
        } else if (u.kind === "shield") {
          p.shield = 6;
          addFx(s, p.x, p.y, "text", "#0284c7", 0.8, 0, "SHIELD");
          addFx(s, p.x, p.y, "ring", "#38bdf8", 0.5, 22);
        } else {
          s.score += 200;
          p.score += 200;
          addFx(s, p.x, p.y, "text", "#b45309", 0.8, 0, "+200");
        }
        break;
      }
    }
  }
}

/** Ported clearLevel: mission bonus, banner, repair. Progress is saved by session.ts. */
export function clearLevel(s: GameState): void {
  s.phase = "clear";
  let hpFrac = 0;
  for (const p of s.players) hpFrac += p.hp / p.maxHp;
  hpFrac /= Math.max(1, s.players.length);
  s.bonus = 250 + s.level * 60 + Math.round(hpFrac * 150) + (s.boss ? 500 : 0);
  s.score += s.bonus;
  s.best = Math.max(s.best, s.score);
  s.banner = {
    txt: s.level <= CAMPAIGN_TOTAL ? "MISSION CLEAR" : "SECTOR CLEAR",
    sub: `+${s.bonus} BONUS`,
    t: 0,
    life: 2.2,
    col: "#16a34a",
  };
  for (const p of s.players) {
    const a = craftOf(p.veh);
    p.hp = Math.min(p.maxHp, p.hp + Math.round(a.hp * 0.35));
    p.ammo = p.maxAmmo;
  }
}

export function checkPhase(s: GameState): void {
  if (s.phase !== "play") return;
  if (!s.players.some((p) => p.alive)) {
    s.phase = "over";
    s.best = Math.max(s.best, s.score);
    return;
  }
  if (!s.plan.length && !s.foes.length) clearLevel(s);
}

/** Ported stepWorld: one simulation tick. `inputs` holds one entry per seat. */
export function stepWorld(s: GameState, dtReal: number, inputs: ReadonlyArray<InputState | null>): GameState {
  const dt = clamp(num(dtReal, 0), 0, 0.05);
  if (dt <= 0 || s.paused) return s;
  stepFx(s, dt);
  s.shake = Math.max(0, s.shake - dt * 30);
  s.flash = Math.max(0, s.flash - dt * 2);
  if (s.banner) {
    s.banner.t += dt;
    if (s.banner.t > s.banner.life) s.banner = null;
  }
  if (s.phase === "select" || s.phase === "clear" || s.phase === "over") return s;
  const edt = dt * (s.cheats.slow ? 0.55 : 1);
  s.t += dt;
  if (s.sead > 0) s.sead -= dt;
  /* Storm lightning. */
  const theme = THEMES[s.theme];
  if (theme && theme.rain) {
    s.boltT -= dt;
    if (s.boltT <= 0) {
      s.boltT = rr(s, 4, 9);
      s.bolt = 0.35;
      s.flash = Math.max(s.flash, 0.15);
    }
    s.bolt = Math.max(0, s.bolt - dt);
  }
  if (s.phase === "takeoff") stepTakeoff(s, dt);
  else s.scroll += s.speed * dt;
  for (const p of s.players) stepPlayer(s, p, dt, inputs[p.i] ?? null);
  if (s.phase === "play") {
    if (s.grace > 0) s.grace -= dt;
    else {
      s.spawnT += dt;
      while (s.plan.length && s.spawnT >= (s.plan[0]?.t ?? 0)) {
        const next = s.plan.shift();
        if (next) spawnAir(s, next.kind);
      }
    }
  }
  for (const f of s.foes) if (!f.dead) stepFoe(s, f, edt, s.phase === "play");
  stepShots(s, dt);
  stepEShots(s, edt);
  stepSpecials(s, dt);
  stepDrones(s, dt);
  stepPickups(s, dt);
  stepBeams(s, edt);
  stepMines(s, edt);
  stepFlares(s, dt);
  collide(s);
  s.foes = s.foes.filter((f) => !f.dead);
  s.shots = s.shots.filter((b) => !b.dead);
  s.eshots = s.eshots.filter((b) => !b.dead);
  s.specials = s.specials.filter((b) => !b.dead);
  s.pickups = s.pickups.filter((u) => !u.dead);
  if (s.comboT > 0) {
    s.comboT -= dt;
    if (s.comboT <= 0) s.combo = 1;
  }
  s.left = s.plan.length + s.foes.length;
  checkPhase(s);
  return s;
}
