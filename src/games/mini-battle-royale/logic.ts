/*
 * Pure Mini Battle Royale rules: a top-down 12-player battle royale with a
 * shrinking neon zone, bot AI, loot, in-match leveling and hero skills.
 * Ported 1:1 from Gaming/mini-battle-royale.js (offline "ai" mode).
 *
 * No Phaser, no DOM: shared by session.ts, the Phaser scene, campaign
 * validation and unit tests. Rendering-only concerns (particles, banners,
 * audio) are emitted as data through MatchState.events/banners instead of
 * being drawn here.
 */

/* ------------------------------- constants ------------------------------- */

export const WORLD = 1200;
/** Player radius, in world units. */
export const PR = 14;
export const TAU = Math.PI * 2;
/** Inventory limit: 2 potion slots TOTAL (HP + energy combined), 1 weapon. */
export const POTION_CAP = 2;
export const MATCH_LENGTH = 300;
export const PLAYER_COUNT = 12;
export const MAX_PLAYER_LEVEL = 15;
export const STEP = 1 / 60;

export type RandomFn = () => number;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function angTo(ax: number, ay: number, bx: number, by: number): number {
  return Math.atan2(by - ay, bx - ax);
}

export function angDiff(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Legacy seeded RNG (mulberry32). Never Math.random in level data. */
export function mulberry32(seed: number): RandomFn {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function levelSeed(n: number): number {
  return (Math.imul(n | 0, 2654435761) ^ 0x9e3779b1) >>> 0;
}

export function fmtTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/* --------------------------------- heroes -------------------------------- */

export type HeroId = "max" | "ted" | "tani";

export type WeaponId = "pistol" | "claws" | "burst" | "smg" | "shotgun" | "dmr";

export interface SkillDef {
  name: string;
  cd: number;
  ico: string;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  emoji: string;
  role: string;
  hp: number;
  spd: number;
  wpn: WeaponId;
  color: string;
  s1: SkillDef;
  s2: SkillDef;
  ult: { name: string; ico: string; dur: number };
  cost?: number;
}

export const HEROES: Record<HeroId, HeroDef> = {
  max: {
    id: "max",
    name: "Bear Max",
    emoji: "🤖",
    role: "Ranged / DPS",
    hp: 110,
    spd: 52,
    wpn: "pistol",
    color: "#38bdf8",
    s1: { name: "Dash", cd: 6, ico: "💨" },
    s2: { name: "Shield Burst", cd: 11, ico: "🛡️" },
    ult: { name: "Overcharge", ico: "⚡", dur: 6 },
  },
  ted: {
    id: "ted",
    name: "Agent Ted",
    emoji: "🐻",
    role: "Melee / Assassin",
    hp: 135,
    spd: 56,
    wpn: "claws",
    color: "#f97316",
    s1: { name: "Claw Leap", cd: 7, ico: "🐾" },
    s2: { name: "Bleed Strike", cd: 9, ico: "🩸" },
    ult: { name: "Rampage", ico: "😡", dur: 6 },
  },
  tani: {
    id: "tani",
    name: "Tani",
    emoji: "🎯",
    role: "Ranged / Control",
    hp: 100,
    spd: 53,
    wpn: "burst",
    color: "#a78bfa",
    s1: { name: "Slow Portal", cd: 9, ico: "🌀" },
    s2: { name: "Smoke Bomb", cd: 11, ico: "💣" },
    ult: { name: "Gravity Well", ico: "🕳️", dur: 4 },
    cost: 250,
  },
};

export const HERO_IDS: readonly HeroId[] = ["max", "ted", "tani"];

/* -------------------------------- weapons -------------------------------- */

export interface WeaponDef {
  n: string;
  tier: number;
  kind: "gun" | "melee";
  dmg: number;
  rof: number;
  range: number;
  spd?: number;
  spread?: number;
  pellets?: number;
  arc?: number;
  burst?: number;
  gap?: number;
  crit?: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: { n: "Pistol", tier: 0, kind: "gun", dmg: 8, rof: 0.16, range: 270, spd: 560, spread: 0.05, pellets: 1 },
  claws: { n: "Dual Claws", tier: 0, kind: "melee", dmg: 15, rof: 0.38, range: 82, arc: 1.9 },
  burst: { n: "Burst Rifle", tier: 0, kind: "gun", dmg: 7, rof: 0.13, range: 320, spd: 620, spread: 0.03, pellets: 1, burst: 3, gap: 0.62 },
  smg: { n: "SMG Tawon", tier: 1, kind: "gun", dmg: 6, rof: 0.09, range: 250, spd: 560, spread: 0.11, pellets: 1 },
  shotgun: { n: "Shotgun Boomer", tier: 2, kind: "gun", dmg: 6, rof: 0.85, range: 200, spd: 520, spread: 0.34, pellets: 5 },
  dmr: { n: "DMR Elang", tier: 3, kind: "gun", dmg: 26, rof: 0.9, range: 410, spd: 780, spread: 0.012, pellets: 1, crit: 0.2 },
};

export const WEAPON_TIER_COLORS: Record<number, string> = {
  0: "#94a3b8",
  1: "#4ade80",
  2: "#60a5fa",
  3: "#c084fc",
};

export const BOT_NAMES: readonly string[] = [
  "Raka", "Bintang", "Sari", "Dimas", "Putri", "Bagas", "Naya", "Fajar", "Citra", "Yoga", "Lala", "Rico",
];

export const EMOTES: readonly string[] = ["😄", "👍", "🔥", "😱"];

/* ------------------------------ world map -------------------------------- */

export interface MapRect {
  x: number;
  y: number;
  w: number;
  h: number;
  c: string;
  neon?: boolean;
  car?: boolean;
  bar?: boolean;
}

export interface MapCircle {
  x: number;
  y: number;
  r: number;
}

/** 5 POI buildings (legacy RECTS). */
export const RECTS: readonly MapRect[] = [
  { x: 50, y: 50, w: 180, h: 160, c: "#31456e", neon: true },
  { x: 420, y: 60, w: 150, h: 130, c: "#5d6b85" },
  { x: 640, y: 80, w: 130, h: 120, c: "#6d5f95" },
  { x: 1110, y: 70, w: 70, h: 150, c: "#475569" },
  { x: 70, y: 420, w: 150, h: 130, c: "#8b6f47" },
  { x: 80, y: 620, w: 140, h: 140, c: "#5b7553" },
  { x: 970, y: 420, w: 160, h: 130, c: "#6b7280" },
  { x: 990, y: 620, w: 150, h: 130, c: "#6d55b0" },
  { x: 430, y: 980, w: 170, h: 140, c: "#8a63c9" },
];

function car(x: number, y: number, c: string, vertical = false): MapRect {
  return { x, y, w: vertical ? 32 : 60, h: vertical ? 60 : 32, c, car: true };
}

export const CARS: readonly MapRect[] = [
  car(960, 90, "#ef4444"), car(1022, 90, "#3b82f6"), car(1084, 90, "#eab308"),
  car(960, 190, "#10b981"), car(1022, 190, "#ec4899"), car(1084, 190, "#94a3b8"),
  car(288, 150, "#ef4444", true), car(288, 700, "#3b82f6", true),
  car(878, 480, "#f59e0b", true), car(878, 1010, "#10b981", true),
  car(150, 288, "#eab308"), car(700, 288, "#ec4899"), car(480, 878, "#22d3ee"),
  car(1020, 878, "#f97316"), car(660, 1000, "#f43f5e"), car(740, 1060, "#84cc16"),
];

function barrier(x: number, y: number, w: number, h: number): MapRect {
  return { x, y, w, h, c: "#d9a520", bar: true };
}

export const BARRIERS: readonly MapRect[] = [
  barrier(480, 470, 70, 16), barrier(650, 470, 70, 16),
  barrier(480, 714, 70, 16), barrier(650, 714, 70, 16),
  barrier(390, 330, 60, 14), barrier(750, 850, 60, 14),
  barrier(950, 950, 100, 14), barrier(1090, 950, 80, 14),
  barrier(950, 1156, 80, 14), barrier(1090, 1156, 80, 14),
  barrier(950, 964, 14, 80), barrier(950, 1090, 14, 66),
  barrier(1156, 964, 14, 80), barrier(1156, 1090, 14, 66),
];

export const TREES: readonly MapCircle[] = [
  { x: 400, y: 400, r: 14 }, { x: 800, y: 400, r: 14 },
  { x: 400, y: 800, r: 14 }, { x: 800, y: 800, r: 14 },
  { x: 110, y: 990, r: 14 }, { x: 190, y: 1050, r: 14 },
  { x: 100, y: 1110, r: 14 }, { x: 220, y: 1140, r: 14 },
  { x: 600, y: 230, r: 14 }, { x: 820, y: 230, r: 14 },
];

export const FOUNTAIN: MapCircle = { x: 600, y: 600, r: 40 };

export const BUSHES: readonly MapCircle[] = [
  { x: 140, y: 1020, r: 30 }, { x: 210, y: 1090, r: 28 }, { x: 90, y: 1160, r: 26 },
  { x: 250, y: 980, r: 24 }, { x: 520, y: 600, r: 26 }, { x: 680, y: 600, r: 26 },
  { x: 960, y: 580, r: 26 },
];

export const POIS: readonly { x: number; y: number; name: string }[] = [
  { x: 600, y: 560, name: "PLAZA" },
  { x: 1040, y: 160, name: "PARKIRAN" },
  { x: 140, y: 130, name: "TECH GRID" },
  { x: 160, y: 1075, name: "TAMAN" },
  { x: 1060, y: 1060, name: "ROOFTOP" },
];

export const CRATE_SPOTS: readonly { x: number; y: number }[] = [
  { x: 520, y: 520 }, { x: 680, y: 680 }, { x: 600, y: 460 },
  { x: 140, y: 250 }, { x: 1050, y: 260 }, { x: 1060, y: 1060 },
];

const SOLIDS_R: readonly MapRect[] = [...RECTS, ...CARS, ...BARRIERS];
const SOLIDS_C: readonly MapCircle[] = [...TREES, FOUNTAIN];

/* ------------------------------ geometry --------------------------------- */

export interface Point {
  x: number;
  y: number;
}

/** Pushes a circle of radius PR out of every solid and back into the map. */
export function circleRectPush(p: Point): void {
  for (const b of SOLIDS_R) {
    const nx = clamp(p.x, b.x, b.x + b.w);
    const ny = clamp(p.y, b.y, b.y + b.h);
    const dx = p.x - nx;
    const dy = p.y - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 < PR * PR) {
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        p.x = nx + (dx / d) * PR;
        p.y = ny + (dy / d) * PR;
      } else {
        const l = p.x - b.x;
        const r = b.x + b.w - p.x;
        const t = p.y - b.y;
        const bo = b.y + b.h - p.y;
        const m = Math.min(l, r, t, bo);
        if (m === l) p.x = b.x - PR;
        else if (m === r) p.x = b.x + b.w + PR;
        else if (m === t) p.y = b.y - PR;
        else p.y = b.y + b.h + PR;
      }
    }
  }
  for (const t of SOLIDS_C) {
    const dx = p.x - t.x;
    const dy = p.y - t.y;
    const rr = PR + t.r;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      p.x = t.x + (dx / d) * rr;
      p.y = t.y + (dy / d) * rr;
    }
  }
  p.x = clamp(p.x, PR, WORLD - PR);
  p.y = clamp(p.y, PR, WORLD - PR);
}

export function pointSolid(x: number, y: number): boolean {
  for (const b of SOLIDS_R) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return true;
  }
  for (const t of SOLIDS_C) {
    if (dist(x, y, t.x, t.y) < t.r) return true;
  }
  return false;
}

export function lineOfSight(ax: number, ay: number, bx: number, by: number): boolean {
  const d = dist(ax, ay, bx, by);
  const n = Math.max(1, Math.ceil(d / 14));
  for (let i = 1; i < n; i += 1) {
    const t = i / n;
    if (pointSolid(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

export function freeSpot(x: number, y: number): Point {
  const p = { x, y };
  circleRectPush(p);
  return p;
}

/* --------------------------------- zone ---------------------------------- */

export interface ZonePhase {
  t: number;
  r: number;
  d: number;
  cx: number;
  cy: number;
}

export interface Zone {
  cx: number;
  cy: number;
  r: number;
  dmg: number;
  phase: number;
  next: ZonePhase | null;
  warn: number;
}

const ZONE_PHASES: readonly (readonly [number, number, number])[] = [
  [0, 1, 0],
  [60, 0.7, 0.03],
  [120, 0.45, 0.05],
  [180, 0.25, 0.08],
  [240, 0.1, 0.12],
];

/** Deterministic zone plan: center drifts inside the previous circle. */
export function makeZonePlan(scale = 1, seed: number): ZonePhase[] {
  const q = mulberry32(seed);
  const radius = 850 * (scale || 1);
  let cx = 600;
  let cy = 600;
  let prevR = radius;
  return ZONE_PHASES.map(([t, shrink, dmg], i) => {
    const r = radius * shrink;
    if (i > 0) {
      const maxOff = (prevR - r) * 0.5;
      const a = q() * TAU;
      const off = q() * maxOff;
      cx = clamp(cx + Math.cos(a) * off, 300, 900);
      cy = clamp(cy + Math.sin(a) * off, 300, 900);
    }
    prevR = r;
    return { t, r, d: dmg, cx, cy };
  });
}

export function zoneAt(plan: readonly ZonePhase[], t: number): Zone {
  let i = 0;
  for (let k = 0; k < plan.length; k += 1) {
    const ph = plan[k];
    if (ph && t >= ph.t) i = k;
  }
  const cur = plan[i] ?? plan[0];
  if (!cur) return { cx: 600, cy: 600, r: 0, dmg: 0, phase: 1, next: null, warn: 0 };
  const prev = i > 0 ? plan[i - 1] ?? cur : cur;
  // Shrinks during the first 25 s of each phase.
  const shrink = i > 0 ? clamp((t - cur.t) / 25, 0, 1) : 1;
  const next = i + 1 < plan.length ? plan[i + 1] ?? null : null;
  return {
    cx: lerp(prev.cx, cur.cx, shrink),
    cy: lerp(prev.cy, cur.cy, shrink),
    r: lerp(prev.r, cur.r, shrink),
    dmg: cur.d,
    phase: i + 1,
    next,
    warn: next && next.t - t <= 10 ? Math.ceil(next.t - t) : 0,
  };
}

/* ------------------------------- match data ------------------------------ */

export type LootType = "coin" | "hp" | "en" | "wpn" | "key" | "orb" | "crate";

export interface BotAi {
  dec: number;
  mx: number;
  my: number;
  fire: boolean;
  aim: number | null;
  wx: number;
  wy: number;
  wt: number;
  strafe: number;
  skill: number;
}

export interface Player {
  id: number;
  name: string;
  hero: HeroId;
  bot: boolean;
  x: number;
  y: number;
  dir: number;
  mvx: number;
  mvy: number;
  hp: number;
  mhp: number;
  sh: number;
  shT: number;
  spawnT: number;
  invT: number;
  dashT: number;
  dashA: number;
  dashSpd: number;
  ivx: number;
  ivy: number;
  lv: number;
  exp: number;
  kills: number;
  kb: number;
  dmg: number;
  coins: number;
  keys: number;
  ph: number;
  pe: number;
  wpn: WeaponId;
  burst: number;
  cd: { atk: number; s1: number; s2: number; dodge: number };
  ult: number;
  ultT: number;
  bladesT: number;
  hot: { t: number; ps: number } | null;
  bleed: { t: number; src: number; acc: number } | null;
  slowT: number;
  stealth: boolean;
  zoneAcc: number;
  alive: boolean;
  deathT: number;
  place: number;
  emote: number;
  emoteT: number;
  lastAct: number;
  ai: BotAi | null;
}

export interface Loot {
  id: number;
  type: LootType;
  x: number;
  y: number;
  lock: number;
  bob: number;
  wpn?: WeaponId;
  val?: number;
  hint?: number;
}

export interface Bullet {
  x: number;
  y: number;
  a: number;
  spd: number;
  dmg: number;
  rng: number;
  tr: number;
  own: number;
  crit: number;
}

export interface Effect {
  type: "slow" | "smoke" | "gravity";
  x: number;
  y: number;
  r: number;
  t: number;
  own: number;
  acc: number;
}

export interface FeedEntry {
  a: string;
  b: string;
  t: number;
}

export interface MatchResultRow {
  id: number;
  name: string;
  hero: HeroId;
  bot: boolean;
  place: number;
  kills: number;
  kb: number;
  dmg: number;
  time: number;
  coins: number;
}

export interface MissionSummary {
  id: number;
  name: string;
  place: number;
  kills: number;
  survive: number;
  endless: boolean;
}

export interface MatchMods {
  botSkill: number;
  botDmg: number;
  botHp: number;
}

export type FxEvent =
  | { k: "hit"; x: number; y: number; d: number; crit: boolean; victim: number; attacker: number; dot: boolean }
  | { k: "block"; x: number; y: number; text: string }
  | { k: "die"; x: number; y: number; victim: number; killer: number }
  | { k: "lvl"; x: number; y: number; player: number; level: number }
  | { k: "pick"; x: number; y: number; player: number; item: LootType }
  | { k: "crate"; x: number; y: number; player: number }
  | { k: "pot"; x: number; y: number; player: number; kind: "ph" | "pe" }
  | { k: "skill"; x: number; y: number; player: number }
  | { k: "ult"; x: number; y: number; player: number }
  | { k: "dodge"; x: number; y: number; player: number }
  | { k: "shot"; x: number; y: number; player: number }
  | { k: "slash"; x: number; y: number; a: number; arc: number; r: number }
  | { k: "note"; x: number; y: number; text: string }
  | { k: "end"; winner: number };

export interface Banner {
  txt: string;
  cls: string;
  t: number;
}

export interface MatchState {
  t: number;
  cd: number;
  over: boolean;
  endT: number;
  alive: number;
  zonePlan: ZonePhase[];
  zone: Zone;
  warned: boolean;
  players: Player[];
  bullets: Bullet[];
  loot: Loot[];
  effects: Effect[];
  feed: FeedEntry[];
  events: FxEvent[];
  banners: Banner[];
  results: MatchResultRow[] | null;
  lootT: number;
  nextId: number;
  winner: number;
  mods: MatchMods | null;
  mission: MissionSummary | null;
  campaignEndAt: number;
  rnd: RandomFn;
}

export interface MatchConfig {
  seed: number;
  hero: HeroId;
  playerName?: string;
  zoneScale?: number;
  lootScale?: number;
  mods?: MatchMods | null;
  mission?: MissionSummary | null;
}

export interface InputState {
  moveX: number;
  moveY: number;
  fire: boolean;
  aim: number | null;
}

export const EMPTY_INPUT: InputState = { moveX: 0, moveY: 0, fire: false, aim: null };

/* ------------------------------- campaign -------------------------------- */

/** One campaign match scenario (legacy LEVELS entry + generator fields). */
export interface CampaignLevel {
  id: number;
  name: string;
  place: number;
  kills: number;
  survive: number;
  skill: number;
  dmg: number;
  hp: number;
  loot: number;
  zone: number;
  endless: boolean;
  seed: number;
}

export function missionFor(level: CampaignLevel): MissionSummary {
  return {
    id: level.id,
    name: level.name,
    place: level.place,
    kills: level.kills,
    survive: level.survive,
    endless: level.endless,
  };
}

export function levelProblems(level: CampaignLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.place) || level.place < 1 || level.place > PLAYER_COUNT) {
    problems.push(`Place target must be 1-${PLAYER_COUNT}.`);
  }
  if (!Number.isInteger(level.kills) || level.kills < 0 || level.kills > PLAYER_COUNT - 1) {
    problems.push(`Kill target must be 0-${PLAYER_COUNT - 1}.`);
  }
  if (!Number.isFinite(level.survive) || level.survive < 1 || level.survive > MATCH_LENGTH) {
    problems.push(`Survive target must be 1-${MATCH_LENGTH} seconds.`);
  }
  const tuning: readonly (readonly [string, number])[] = [
    ["skill", level.skill],
    ["dmg", level.dmg],
    ["hp", level.hp],
    ["loot", level.loot],
    ["zone", level.zone],
  ];
  for (const [key, value] of tuning) {
    if (!Number.isFinite(value) || value <= 0) problems.push(`Tuning "${key}" must be a positive number.`);
  }
  if (level.zone > 2) problems.push('Tuning "zone" cannot exceed 2.');
  if (!Number.isInteger(level.seed) || level.seed < 0) problems.push("Seed must be a non-negative integer.");
  return problems;
}

export function isLevelPlayable(level: CampaignLevel): boolean {
  return levelProblems(level).length === 0;
}

/* ------------------------------ match setup ------------------------------ */

function rndi(S: MatchState, a: number, b: number): number {
  return a + Math.floor(S.rnd() * (b - a + 1));
}

function pick<T>(S: MatchState, arr: readonly T[]): T | undefined {
  return arr[Math.floor(S.rnd() * arr.length)];
}

function emit(S: MatchState, event: FxEvent): void {
  S.events.push(event);
  if (S.events.length > 200) S.events.shift();
}

function banner(S: MatchState, txt: string, cls = ""): void {
  S.banners.push({ txt, cls, t: 2.6 });
  if (S.banners.length > 3) S.banners.shift();
}

export function potionCap(p: Player): boolean {
  return p.ph + p.pe < POTION_CAP;
}

export function expNext(l: number): number {
  return 50 + (l - 1) * 35;
}

export function cdr(p: Player): number {
  return Math.min(0.3, 0.02 * (p.lv - 1));
}

export function dmgMult(S: MatchState, p: Player): number {
  return (
    (1 + 0.05 * (p.lv - 1)) *
    (p.ultT > 0 && p.hero === "max" ? 1.6 : 1) *
    (p.bot ? 0.85 * (S.mods ? S.mods.botDmg : 1) : 1)
  );
}

function scoreOf(S: MatchState, p: Player): number {
  return p.kills * 100 + Math.round(p.dmg) + Math.floor(p.alive ? S.t : p.deathT);
}

function newPlayer(
  S: MatchState,
  id: number,
  name: string,
  hero: HeroId,
  bot: boolean,
  x: number,
  y: number,
): Player {
  const h = HEROES[hero];
  const mods = S.mods;
  const mhp = Math.round(h.hp * (bot && mods ? mods.botHp : 1));
  return {
    id,
    name,
    hero,
    bot,
    x,
    y,
    dir: angTo(x, y, 600, 600),
    mvx: 0,
    mvy: 0,
    hp: mhp,
    mhp,
    sh: 0,
    shT: 0,
    spawnT: 3,
    invT: 0,
    dashT: 0,
    dashA: 0,
    dashSpd: 0,
    ivx: 0,
    ivy: 0,
    lv: 1,
    exp: 0,
    kills: 0,
    kb: 0,
    dmg: 0,
    coins: 0,
    keys: 0,
    ph: 1,
    pe: 0,
    wpn: h.wpn,
    burst: 0,
    cd: { atk: 0, s1: 0, s2: 0, dodge: 0 },
    ult: 0,
    ultT: 0,
    bladesT: 0,
    hot: null,
    bleed: null,
    slowT: 0,
    stealth: false,
    zoneAcc: 0,
    alive: true,
    deathT: 0,
    place: 0,
    emote: -1,
    emoteT: 0,
    lastAct: 0,
    ai: bot
      ? {
          dec: S.rnd() * 0.3,
          mx: 0,
          my: 0,
          fire: false,
          aim: null,
          wx: x,
          wy: y,
          wt: 0,
          strafe: S.rnd() < 0.5 ? 1 : -1,
          skill: clamp((0.55 + S.rnd() * 0.45) * (mods ? mods.botSkill : 1), 0.2, 1.35),
        }
      : null,
  };
}

function addLoot(S: MatchState, type: LootType, x: number, y: number, extra: Partial<Loot> = {}): Loot {
  const it: Loot = {
    id: S.nextId++,
    type,
    x: clamp(x, 20, WORLD - 20),
    y: clamp(y, 20, WORLD - 20),
    lock: 0,
    bob: S.rnd() * TAU,
    ...extra,
  };
  S.loot.push(it);
  return it;
}

function randLootType(S: MatchState): LootType {
  const r = S.rnd();
  return r < 0.32 ? "coin" : r < 0.5 ? "hp" : r < 0.64 ? "en" : r < 0.82 ? "wpn" : "key";
}

function randWpn(S: MatchState): WeaponId {
  const r = S.rnd();
  return r < 0.5 ? "smg" : r < 0.8 ? "shotgun" : "dmr";
}

function randSpot(S: MatchState): Point {
  for (let i = 0; i < 10; i += 1) {
    let x: number;
    let y: number;
    if (S.rnd() < 0.6) {
      const a = S.rnd() * TAU;
      const d = S.rnd() * 420;
      x = 600 + Math.cos(a) * d;
      y = 600 + Math.sin(a) * d;
    } else {
      x = 40 + S.rnd() * (WORLD - 80);
      y = 40 + S.rnd() * (WORLD - 80);
    }
    if (!pointSolid(x, y)) return { x, y };
  }
  return { x: 600, y: 430 };
}

function spawnLoot(S: MatchState, type: LootType, x: number, y: number): void {
  if (type === "wpn") addLoot(S, "wpn", x, y, { wpn: randWpn(S) });
  else if (type === "coin") addLoot(S, "coin", x, y, { val: 5 });
  else addLoot(S, type, x, y);
}

export function createMatch(config: MatchConfig): MatchState {
  const seed = config.seed >>> 0;
  const S: MatchState = {
    t: 0,
    cd: 3.2,
    over: false,
    endT: 0,
    alive: PLAYER_COUNT,
    zonePlan: makeZonePlan(config.zoneScale ?? 1, seed),
    zone: { cx: 600, cy: 600, r: 0, dmg: 0, phase: 1, next: null, warn: 0 },
    warned: false,
    players: [],
    bullets: [],
    loot: [],
    effects: [],
    feed: [],
    events: [],
    banners: [],
    results: null,
    lootT: 0,
    nextId: 1,
    winner: -1,
    mods: config.mods ?? null,
    mission: config.mission ?? null,
    campaignEndAt: 0,
    rnd: mulberry32(seed),
  };
  S.zone = zoneAt(S.zonePlan, 0);

  const names = [...BOT_NAMES];
  const heroes: readonly HeroId[] = HERO_IDS;
  const a0 = S.rnd() * TAU;
  for (let i = 0; i < PLAYER_COUNT; i += 1) {
    const a = a0 + (i / PLAYER_COUNT) * TAU;
    const r = 470 + S.rnd() * 60;
    const pos = freeSpot(
      clamp(600 + Math.cos(a) * r, 40, WORLD - 40),
      clamp(600 + Math.sin(a) * r, 40, WORLD - 40),
    );
    let p: Player;
    if (i === 0) p = newPlayer(S, 0, config.playerName || "You", config.hero, false, pos.x, pos.y);
    else {
      const nameIndex = rndi(S, 0, names.length - 1);
      const name = names.splice(nameIndex, 1)[0] ?? `Bot${i}`;
      p = newPlayer(S, i, name, pick(S, heroes) ?? "max", true, pos.x, pos.y);
    }
    p.lastAct = 0;
    S.players.push(p);
  }

  for (const spot of CRATE_SPOTS) addLoot(S, "crate", spot.x, spot.y);
  const lootN = Math.max(12, Math.round(40 * (config.lootScale ?? 1)));
  for (let i = 0; i < lootN; i += 1) {
    const spot = randSpot(S);
    spawnLoot(S, randLootType(S), spot.x, spot.y);
  }

  banner(S, "🛡️ DROP IN! Spawn shield 3 detik", "gold");
  if (S.mission) {
    banner(
      S,
      `🎯 Lv.${S.mission.id}: peringkat ≤ #${S.mission.place} • ${S.mission.kills} elim • ${fmtTime(S.mission.survive)}`,
      "gold",
    );
  }
  return S;
}

/* ----------------------------- exp & combat ------------------------------ */

export function gainExp(S: MatchState, p: Player, n: number): void {
  if (!p.alive || p.lv >= MAX_PLAYER_LEVEL) return;
  p.exp += n;
  while (p.lv < MAX_PLAYER_LEVEL && p.exp >= expNext(p.lv)) {
    p.exp -= expNext(p.lv);
    p.lv += 1;
    const old = p.mhp;
    p.mhp = Math.round(
      HEROES[p.hero].hp * (1 + 0.08 * (p.lv - 1)) * (p.bot && S.mods ? S.mods.botHp : 1),
    );
    p.hp = Math.min(p.mhp, p.hp + (p.mhp - old) + p.mhp * 0.1);
    emit(S, { k: "lvl", x: p.x, y: p.y, player: p.id, level: p.lv });
    if (p.id === 0) banner(S, `⬆️ LEVEL UP! LV.${p.lv} — HP & damage naik`, "gold");
  }
  if (p.lv >= MAX_PLAYER_LEVEL) p.exp = 0;
}

export interface DamageOptions {
  crit?: boolean;
  dot?: boolean;
  zone?: boolean;
}

export function damage(
  S: MatchState,
  att: Player | null,
  vic: Player,
  amt: number,
  o: DamageOptions = {},
): void {
  if (!vic.alive || amt <= 0) return;
  if (vic.invT > 0 || vic.spawnT > 0) {
    if (!o.dot) emit(S, { k: "block", x: vic.x, y: vic.y, text: vic.spawnT > 0 ? "🛡" : "IMMUNE" });
    return;
  }
  if (vic.sh > 0) {
    const absorbed = Math.min(vic.sh, amt);
    vic.sh -= absorbed;
    amt -= absorbed;
    if (!o.dot) emit(S, { k: "block", x: vic.x, y: vic.y, text: `-${Math.round(absorbed)}` });
    if (amt <= 0) return;
  }
  vic.hp -= amt;
  vic.hot = null; // potion heal is interrupted by damage
  if (!o.dot) {
    emit(S, {
      k: "hit",
      x: vic.x,
      y: vic.y,
      d: amt,
      crit: Boolean(o.crit),
      victim: vic.id,
      attacker: att ? att.id : -1,
      dot: false,
    });
  }
  if (att && att !== vic && att.alive) {
    att.dmg += amt;
    gainExp(S, att, amt * 0.5);
    att.ult = Math.min(100, att.ult + amt * 0.35);
    if (att.ultT > 0 && att.hero === "ted") att.hp = Math.min(att.mhp, att.hp + amt * 0.5);
  }
  if (vic.hp <= 0) eliminate(S, vic, att, o.zone ? "zone" : "hit");
}

function dropLoot(S: MatchState, v: Player): void {
  let dropPot = Math.min(POTION_CAP, v.ph + v.pe);
  for (let i = 0; i < Math.min(dropPot, v.ph); i += 1) addLoot(S, "hp", v.x + rndi(S, -30, 30), v.y + rndi(S, -30, 30));
  dropPot -= Math.min(dropPot, v.ph);
  for (let i = 0; i < Math.min(dropPot, v.pe); i += 1) addLoot(S, "en", v.x + rndi(S, -30, 30), v.y + rndi(S, -30, 30));
  const c = Math.min(24, v.coins);
  for (let i = 0; i < Math.floor(c / 6); i += 1) addLoot(S, "coin", v.x + rndi(S, -36, 36), v.y + rndi(S, -36, 36), { val: 6 });
  for (let i = 0; i < v.keys; i += 1) addLoot(S, "key", v.x + rndi(S, -24, 24), v.y + rndi(S, -24, 24));
  addLoot(S, "wpn", v.x + rndi(S, -20, 20), v.y + rndi(S, -20, 20), { wpn: v.wpn, lock: 1.5 });
  addLoot(S, "orb", v.x + rndi(S, -26, 26), v.y + rndi(S, -26, 26), { val: 25 });
  addLoot(S, "orb", v.x + rndi(S, -26, 26), v.y + rndi(S, -26, 26), { val: 25 });
}

function firstAlive(S: MatchState, not: number): number {
  const a = S.players.filter((p) => p.alive && p.id !== not);
  return a.length > 0 ? (a[0]?.id ?? -1) : -1;
}

export type EliminateCause = "hit" | "zone" | "afk" | "surrender";

export function eliminate(S: MatchState, v: Player, killer: Player | null, cause: EliminateCause): void {
  if (!v.alive) return;
  v.alive = false;
  v.deathT = S.t;
  v.place = S.alive;
  S.alive -= 1;
  v.hp = 0;
  dropLoot(S, v);
  if (killer && killer !== v && killer.alive) {
    killer.kills += 1;
    if (v.bot) killer.kb += 1;
    gainExp(S, killer, 60 + v.lv * 4);
    killer.ult = Math.min(100, killer.ult + 25);
    S.feed.push({ a: killer.name, b: v.name, t: S.t });
    if (killer.id === 0) banner(S, `💥 ELIMINASI! +${60 + v.lv * 4} EXP`, "gold");
    if (killer.bot && S.rnd() < 0.3) {
      killer.emote = rndi(S, 0, EMOTES.length - 1);
      killer.emoteT = 2;
    }
  } else {
    const tag = cause === "zone" ? "🌐 ZONA" : cause === "afk" ? "💤 AFK" : cause === "surrender" ? "🏳️" : "⚔️";
    S.feed.push({ a: tag, b: v.name, t: S.t });
  }
  while (S.feed.length > 6) S.feed.shift();
  emit(S, { k: "die", x: v.x, y: v.y, victim: v.id, killer: killer ? killer.id : -1 });
  if (v.id === 0) {
    banner(S, `☠️ TERELIMINASI — Peringkat #${v.place}`, "red");
    if (S.mission) S.campaignEndAt = S.t + 2.2;
  }
  if (S.alive <= 1) finishMatch(S);
}

export function finishMatch(S: MatchState): void {
  if (S.over) return;
  S.over = true;
  S.endT = S.t;
  const alive = S.players.filter((p) => p.alive).sort((a, b) => scoreOf(S, b) - scoreOf(S, a));
  alive.forEach((p, i) => {
    p.place = i + 1;
  });
  if (alive.length === 0) {
    const all = S.players.slice().sort((a, b) => scoreOf(S, b) - scoreOf(S, a));
    all.forEach((p, i) => {
      p.place = i + 1;
    });
  }
  S.results = S.players.map((p) => ({
    id: p.id,
    name: p.name,
    hero: p.hero,
    bot: p.bot,
    place: p.place,
    kills: p.kills,
    kb: p.kb,
    dmg: Math.round(p.dmg),
    time: Math.floor(p.alive ? S.t : p.deathT),
    coins: p.coins,
  }));
  S.winner = S.results.find((r) => r.place === 1)?.id ?? -1;
  if (S.winner === 0) banner(S, "🏆 VICTORY! Peringkat #1", "gold");
  emit(S, { k: "end", winner: S.winner });
}

/* ----------------------------- attacks & skills --------------------------- */

function inBush(p: Player): boolean {
  for (const b of BUSHES) if (dist(p.x, p.y, b.x, b.y) < b.r) return true;
  return false;
}

function inSmoke(S: MatchState, p: Player): boolean {
  for (const e of S.effects) if (e.type === "smoke" && dist(p.x, p.y, e.x, e.y) < e.r) return true;
  return false;
}

function visibleTo(hunter: Player, prey: Player): boolean {
  return !prey.stealth || dist(hunter.x, hunter.y, prey.x, prey.y) < 70;
}

export function autoTarget(S: MatchState, p: Player, range: number): Player | null {
  let best: Player | null = null;
  let bd = range;
  for (const q of S.players) {
    if (!q.alive || q.id === p.id || !visibleTo(p, q)) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bd && lineOfSight(p.x, p.y, q.x, q.y)) {
      bd = d;
      best = q;
    }
  }
  return best;
}

function startDash(p: Player, a: number, spd: number, dur: number, inv: number): void {
  p.dashT = dur;
  p.dashA = a;
  p.dashSpd = spd;
  p.invT = Math.max(p.invT, inv);
}

export function doAttack(S: MatchState, p: Player, manualAim: number | null): void {
  const w = WEAPONS[p.wpn];
  if (p.spawnT > 0) p.spawnT = 0; // attacking cancels the spawn shield
  let aim = manualAim;
  if (aim === null) {
    const target = autoTarget(S, p, w.range * 1.2);
    aim = target ? angTo(p.x, p.y, target.x + target.mvx * 0.12, target.y + target.mvy * 0.12) : p.dir;
  }
  p.dir = aim;
  const mult = dmgMult(S, p);
  const overcharged = p.ultT > 0 && p.hero === "max";
  if (w.kind === "melee") {
    const rng = w.range + (p.ultT > 0 && p.hero === "ted" ? 14 : 0);
    emit(S, { k: "slash", x: p.x, y: p.y, a: aim, arc: w.arc ?? 0, r: rng });
    for (const q of S.players) {
      if (!q.alive || q.id === p.id) continue;
      const d = dist(p.x, p.y, q.x, q.y);
      if (
        d < rng + PR &&
        Math.abs(angDiff(aim, angTo(p.x, p.y, q.x, q.y))) < (w.arc ?? 0) / 2 &&
        lineOfSight(p.x, p.y, q.x, q.y)
      ) {
        const crit = S.rnd() < 0.1;
        damage(S, p, q, w.dmg * mult * (crit ? 1.6 : 1), { crit });
        if (p.bladesT > 0 && q.alive) q.bleed = { t: 3, src: p.id, acc: 0 };
      }
    }
    p.cd.atk = w.rof * (p.ultT > 0 && p.hero === "ted" ? 0.7 : 1);
  } else {
    const n = w.pellets ?? 1;
    for (let i = 0; i < n; i += 1) {
      const a = aim + (S.rnd() - 0.5) * 2 * (w.spread ?? 0);
      S.bullets.push({
        x: p.x + Math.cos(a) * (PR + 4),
        y: p.y + Math.sin(a) * (PR + 4),
        a,
        spd: w.spd ?? 560,
        dmg: w.dmg * mult,
        rng: w.range,
        tr: 0,
        own: p.id,
        crit: w.crit ?? 0.1,
      });
    }
    if (p.id === 0) emit(S, { k: "shot", x: p.x, y: p.y, player: p.id });
    const rof = w.rof * (overcharged ? 0.6 : 1);
    if (w.burst) {
      if (p.burst <= 0) p.burst = w.burst;
      p.burst -= 1;
      p.cd.atk = p.burst > 0 ? rof : (w.gap ?? 0.6) * (overcharged ? 0.6 : 1);
    } else {
      p.cd.atk = rof;
    }
  }
}

function skillTarget(S: MatchState, p: Player, range: number): Point {
  const target = autoTarget(S, p, range);
  if (target) return { x: target.x, y: target.y };
  return {
    x: clamp(p.x + Math.cos(p.dir) * range * 0.65, 20, WORLD - 20),
    y: clamp(p.y + Math.sin(p.dir) * range * 0.65, 20, WORLD - 20),
  };
}

export type SkillKey = "s1" | "s2" | "ult";

export function castSkill(S: MatchState, p: Player, key: SkillKey): void {
  if (!p.alive || S.cd > 0 || S.over) return;
  const h = HEROES[p.hero];
  if (key === "ult") {
    if (p.ult < 100) return;
    p.ult = 0;
    p.ultT = h.ult.dur;
    if (p.hero === "tani") {
      const target = skillTarget(S, p, 300);
      S.effects.push({ type: "gravity", x: target.x, y: target.y, r: 130, t: 4, own: p.id, acc: 0 });
    }
    if (p.id === 0) banner(S, `${h.ult.ico} ${h.ult.name.toUpperCase()}!`, "gold");
    emit(S, { k: "ult", x: p.x, y: p.y, player: p.id });
    return;
  }
  if (p.cd[key] > 0) return;
  p.cd[key] = h[key].cd * (1 - cdr(p));

  if (p.hero === "max" && key === "s1") {
    const a = p.mvx !== 0 || p.mvy !== 0 ? Math.atan2(p.mvy, p.mvx) : p.dir;
    startDash(p, a, 480, 0.22, 0.25);
  } else if (p.hero === "max" && key === "s2") {
    p.sh = Math.round(p.mhp * 0.35);
    p.shT = 4;
    for (const q of S.players) {
      if (!q.alive || q.id === p.id || dist(p.x, p.y, q.x, q.y) >= 110) continue;
      const a = angTo(p.x, p.y, q.x, q.y);
      q.ivx += Math.cos(a) * 260;
      q.ivy += Math.sin(a) * 260;
      damage(S, p, q, 10 * dmgMult(S, p));
    }
  } else if (p.hero === "ted" && key === "s1") {
    const target = skillTarget(S, p, 240);
    const d = Math.min(190, dist(p.x, p.y, target.x, target.y));
    const a = angTo(p.x, p.y, target.x, target.y);
    p.x += Math.cos(a) * d;
    p.y += Math.sin(a) * d;
    circleRectPush(p);
    p.dir = a;
    for (const q of S.players) {
      if (!q.alive || q.id === p.id || dist(p.x, p.y, q.x, q.y) >= 75 + PR) continue;
      damage(S, p, q, 22 * dmgMult(S, p));
    }
  } else if (p.hero === "ted" && key === "s2") {
    p.bladesT = 4;
    const target = autoTarget(S, p, 95);
    if (target) {
      damage(S, p, target, 24 * dmgMult(S, p));
      if (target.alive) target.bleed = { t: 3, src: p.id, acc: 0 };
    }
  } else if (p.hero === "tani" && key === "s1") {
    const target = skillTarget(S, p, 260);
    S.effects.push({ type: "slow", x: target.x, y: target.y, r: 95, t: 4, own: p.id, acc: 0 });
  } else if (p.hero === "tani" && key === "s2") {
    S.effects.push({ type: "smoke", x: p.x, y: p.y, r: 110, t: 4.5, own: p.id, acc: 0 });
  }
  emit(S, { k: "skill", x: p.x, y: p.y, player: p.id });
}

export function doDodge(S: MatchState, p: Player): void {
  if (!p.alive || p.cd.dodge > 0 || S.cd > 0 || S.over) return;
  const a = p.mvx !== 0 || p.mvy !== 0 ? Math.atan2(p.mvy, p.mvx) : p.dir;
  startDash(p, a, 400, 0.18, 0.3);
  p.cd.dodge = 3.5 * (1 - cdr(p));
  emit(S, { k: "dodge", x: p.x, y: p.y, player: p.id });
}

export function usePotion(S: MatchState, p: Player, kind: "ph" | "pe"): void {
  if (!p.alive || S.over) return;
  if (kind === "ph") {
    if (p.ph <= 0 || p.hp >= p.mhp || p.hot) return;
    p.ph -= 1;
    p.hot = { t: 2, ps: p.mhp * 0.2 }; // 40% max HP over 2 s
  } else {
    if (p.pe <= 0) return;
    p.pe -= 1;
    p.cd.s1 *= 0.5;
    p.cd.s2 *= 0.5;
    p.cd.dodge *= 0.5;
  }
  emit(S, { k: "pot", x: p.x, y: p.y, player: p.id, kind });
}

export type CheatKind = "hp" | "coins" | "exp" | "crate";

export function applyCheat(S: MatchState, p: Player, kind: CheatKind): void {
  if (!p.alive) return;
  if (kind === "hp") {
    p.hp = p.mhp;
    p.hot = null;
  } else if (kind === "coins") {
    p.coins += 200;
  } else if (kind === "exp") {
    gainExp(S, p, 50);
  } else {
    addLoot(S, "crate", clamp(p.x + 30, 20, WORLD - 20), clamp(p.y + 30, 20, WORLD - 20));
  }
}

/* --------------------------------- bot AI -------------------------------- */

function botThink(S: MatchState, p: Player, dt: number): void {
  const ai = p.ai;
  if (!ai) return;
  ai.dec -= dt;
  ai.wt -= dt;
  if (ai.dec > 0) return;
  ai.dec = 0.12 + S.rnd() * 0.08;
  const z = S.zone;
  const dz = dist(p.x, p.y, z.cx, z.cy);
  const w = WEAPONS[p.wpn];
  const e = autoTarget(S, p, 340);
  ai.fire = false;
  ai.aim = null;
  let mx = 0;
  let my = 0;

  if (dz > z.r - 70) {
    // Priority: get inside the zone.
    const a = angTo(p.x, p.y, z.cx, z.cy) + (S.rnd() - 0.5) * 0.5;
    mx = Math.cos(a);
    my = Math.sin(a);
    if (e && dist(p.x, p.y, e.x, e.y) < w.range * 0.8) {
      ai.fire = true;
      ai.aim = angTo(p.x, p.y, e.x, e.y) + (S.rnd() - 0.5) * 0.2;
    }
  } else if (p.hp < p.mhp * 0.35 && p.ph > 0 && (!e || dist(p.x, p.y, e.x, e.y) > 150)) {
    usePotion(S, p, "ph");
    if (e) {
      const a = angTo(e.x, e.y, p.x, p.y);
      mx = Math.cos(a);
      my = Math.sin(a);
    }
  } else if (e) {
    const d = dist(p.x, p.y, e.x, e.y);
    const want = w.kind === "melee" ? 42 : w.range * 0.62;
    const a = angTo(p.x, p.y, e.x, e.y);
    const perp = a + (Math.PI / 2) * ai.strafe;
    const radial = clamp((d - want) / 60, -1, 1);
    mx = Math.cos(a) * radial + Math.cos(perp) * 0.7;
    my = Math.sin(a) * radial + Math.sin(perp) * 0.7;
    if (S.rnd() < 0.06) ai.strafe *= -1;
    ai.aim = a + (S.rnd() - 0.5) * 0.24 * (1.1 - ai.skill);
    ai.fire = d < w.range * 0.95 && lineOfSight(p.x, p.y, e.x, e.y);
    const sk = ai.skill;
    if (p.hero === "max") {
      if (d > 210 && S.rnd() < 0.25 * sk) castSkill(S, p, "s1");
      if ((p.hp < p.mhp * 0.5 || d < 100) && S.rnd() < 0.3 * sk) castSkill(S, p, "s2");
    } else if (p.hero === "ted") {
      if (d > 90 && d < 230 && S.rnd() < 0.35 * sk) castSkill(S, p, "s1");
      if (d < 95 && S.rnd() < 0.4 * sk) castSkill(S, p, "s2");
    } else {
      if (d < 240 && S.rnd() < 0.3 * sk) castSkill(S, p, "s1");
      if ((p.hp < p.mhp * 0.45 || d < 110) && S.rnd() < 0.25 * sk) castSkill(S, p, "s2");
    }
    if (p.ult >= 100 && d < 260 && S.rnd() < 0.3) castSkill(S, p, "ult");
    if (p.pe > 0 && p.cd.s1 > 3 && p.cd.s2 > 3 && S.rnd() < 0.2) usePotion(S, p, "pe");
    for (const b of S.bullets) {
      if (b.own === p.id) continue;
      const db = dist(p.x, p.y, b.x, b.y);
      const ahead = Math.cos(b.a) * (p.x - b.x) + Math.sin(b.a) * (p.y - b.y) > 0;
      if (db < 75 && ahead && S.rnd() < 0.35 * sk) {
        doDodge(S, p);
        break;
      }
    }
  } else {
    // Seek loot, otherwise wander inside the zone.
    let best: Loot | null = null;
    let bs = -1;
    for (const it of S.loot) {
      const d = dist(p.x, p.y, it.x, it.y);
      if (d > 450) continue;
      let wgt: number;
      if (it.type === "crate") wgt = p.keys > 0 ? 3 : 0.2;
      else if (it.type === "key") wgt = p.keys < 1 ? 1.6 : 0.3;
      else if (it.type === "wpn") wgt = it.wpn && WEAPONS[it.wpn].tier > WEAPONS[p.wpn].tier ? 2 : 0.2;
      else if (it.type === "hp") wgt = potionCap(p) ? 1.5 : 0.3;
      else if (it.type === "en") wgt = potionCap(p) ? 1.1 : 0.3;
      else if (it.type === "orb") wgt = 1.8;
      else wgt = 0.8;
      const sc = (wgt * 200) / (d + 40);
      if (sc > bs) {
        bs = sc;
        best = it;
      }
    }
    if (best) {
      ai.wx = best.x;
      ai.wy = best.y;
    } else if (ai.wt <= 0 || dist(p.x, p.y, ai.wx, ai.wy) < 30) {
      const a = S.rnd() * TAU;
      const d = S.rnd() * z.r * 0.7;
      ai.wx = clamp(z.cx + Math.cos(a) * d, 40, WORLD - 40);
      ai.wy = clamp(z.cy + Math.sin(a) * d, 40, WORLD - 40);
      ai.wt = 3 + S.rnd() * 3;
    }
    const a = angTo(p.x, p.y, ai.wx, ai.wy);
    mx = Math.cos(a);
    my = Math.sin(a);
    if (S.rnd() < 0.004) {
      p.emote = rndi(S, 0, EMOTES.length - 1);
      p.emoteT = 2;
    }
  }
  const m = Math.hypot(mx, my) || 1;
  ai.mx = mx / m;
  ai.my = my / m;
}

/* ------------------------------ match step ------------------------------- */

export function stepMatch(S: MatchState, dt: number, input: InputState = EMPTY_INPUT): void {
  for (let i = S.banners.length - 1; i >= 0; i -= 1) {
    const b = S.banners[i];
    if (!b) continue;
    b.t -= dt;
    if (b.t <= 0) S.banners.splice(i, 1);
  }
  if (S.over && S.t > S.endT + 2) return;
  if (S.cd > 0) {
    S.cd -= dt;
    return;
  }
  if (S.over) {
    S.t += dt;
    return;
  }
  S.t += dt;
  const z = zoneAt(S.zonePlan, S.t);
  const prevPhase = S.zone.phase;
  S.zone = z;
  if (z.phase !== prevPhase) {
    for (const p of S.players) if (p.alive) gainExp(S, p, 30);
    banner(S, `🌐 ZONA MENYUSUT! Fase ${z.phase}`, "red");
    S.warned = false;
  }
  if (z.warn && !S.warned) {
    S.warned = true;
    banner(S, `⚠️ Zona menyusut dalam ${z.warn}s!`, "red");
  }

  for (const p of S.players) {
    if (!p.alive) continue;
    p.spawnT = Math.max(0, p.spawnT - dt);
    p.invT = Math.max(0, p.invT - dt);
    if (p.shT > 0) {
      p.shT -= dt;
      if (p.shT <= 0) p.sh = 0;
    }
    p.emoteT = Math.max(0, p.emoteT - dt);
    p.bladesT = Math.max(0, p.bladesT - dt);
    p.slowT = Math.max(0, p.slowT - dt);
    p.ultT = Math.max(0, p.ultT - dt);
    p.cd.atk = Math.max(0, p.cd.atk - dt);
    p.cd.s1 = Math.max(0, p.cd.s1 - dt);
    p.cd.s2 = Math.max(0, p.cd.s2 - dt);
    p.cd.dodge = Math.max(0, p.cd.dodge - dt);
    p.ult = Math.min(100, p.ult + 1.5 * dt);
    if (p.hot) {
      p.hot.t -= dt;
      p.hp = Math.min(p.mhp, p.hp + p.hot.ps * dt);
      if (p.hot.t <= 0) p.hot = null;
    }
    if (p.bleed) {
      p.bleed.t -= dt;
      const src = S.players[p.bleed.src];
      damage(S, src && src.alive ? src : null, p, 4 * dt, { dot: true });
      if (p.alive) {
        p.bleed.acc += 4 * dt;
        if (p.bleed.acc > 6) {
          emit(S, { k: "hit", x: p.x, y: p.y, d: p.bleed.acc, crit: false, victim: p.id, attacker: -1, dot: true });
          p.bleed.acc = 0;
        }
        if (p.bleed.t <= 0) p.bleed = null;
      }
    }
    if (!p.alive) continue;

    let mv: Point;
    let fire: boolean;
    let aim: number | null;
    if (p.bot) {
      botThink(S, p, dt);
      const ai = p.ai;
      mv = { x: ai ? ai.mx : 0, y: ai ? ai.my : 0 };
      fire = ai ? ai.fire : false;
      aim = ai ? ai.aim : null;
    } else {
      mv = { x: input.moveX, y: input.moveY };
      fire = input.fire;
      aim = input.aim;
    }
    p.mvx = mv.x * HEROES[p.hero].spd;
    p.mvy = mv.y * HEROES[p.hero].spd;
    if (mv.x !== 0 || mv.y !== 0 || fire) {
      p.lastAct = S.t;
      if (aim === null && (mv.x !== 0 || mv.y !== 0)) p.dir = Math.atan2(mv.y, mv.x);
    }
    if (aim !== null) p.dir = aim;
    const spd =
      HEROES[p.hero].spd *
      (p.ultT > 0 && p.hero === "ted" ? 1.4 : 1) *
      (p.slowT > 0 ? 0.55 : 1);
    let vx: number;
    let vy: number;
    if (p.dashT > 0) {
      p.dashT -= dt;
      vx = Math.cos(p.dashA) * p.dashSpd;
      vy = Math.sin(p.dashA) * p.dashSpd;
    } else {
      vx = mv.x * spd;
      vy = mv.y * spd;
    }
    const ox = p.x;
    const oy = p.y;
    p.x += (vx + p.ivx) * dt;
    p.y += (vy + p.ivy) * dt;
    circleRectPush(p);
    p.ivx *= Math.max(0, 1 - 6 * dt);
    p.ivy *= Math.max(0, 1 - 6 * dt);
    if (
      p.bot &&
      p.ai &&
      (vx !== 0 || vy !== 0) &&
      dist(ox, oy, p.x, p.y) < Math.hypot(vx, vy) * dt * 0.25
    ) {
      // Stuck against geometry: sidestep.
      const a = Math.atan2(p.ai.my, p.ai.mx) + (S.rnd() < 0.5 ? 1 : -1) * (1.2 + S.rnd());
      p.ai.mx = Math.cos(a);
      p.ai.my = Math.sin(a);
    }
    p.stealth = inBush(p) || inSmoke(S, p);
    if (fire && p.cd.atk <= 0) doAttack(S, p, aim);
    const dz = dist(p.x, p.y, z.cx, z.cy);
    if (dz > z.r && z.dmg > 0 && p.spawnT <= 0) {
      const dd = p.mhp * z.dmg * dt;
      p.hp -= dd;
      p.zoneAcc += dd;
      if (p.zoneAcc > p.mhp * 0.04) {
        if (p.id === 0) emit(S, { k: "hit", x: p.x, y: p.y, d: p.zoneAcc, crit: false, victim: p.id, attacker: -1, dot: true });
        p.zoneAcc = 0;
      }
      if (p.hp <= 0) {
        eliminate(S, p, null, "zone");
        continue;
      }
    }
    if (!p.bot && S.t - p.lastAct > 20) {
      eliminate(S, p, null, "afk");
      banner(S, `💤 ${p.name} dikeluarkan (AFK)`, "red");
      continue;
    }
  }

  for (let i = S.effects.length - 1; i >= 0; i -= 1) {
    const e = S.effects[i];
    if (!e) continue;
    e.t -= dt;
    if (e.t <= 0) {
      S.effects.splice(i, 1);
      continue;
    }
    if (e.type === "slow") {
      for (const p of S.players) {
        if (p.alive && p.id !== e.own && dist(p.x, p.y, e.x, e.y) < e.r) p.slowT = Math.max(p.slowT, 0.15);
      }
    } else if (e.type === "gravity") {
      for (const p of S.players) {
        if (!p.alive || p.id === e.own) continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d < e.r && d > 6) {
          const a = angTo(p.x, p.y, e.x, e.y);
          p.x += Math.cos(a) * 120 * dt;
          p.y += Math.sin(a) * 120 * dt;
          circleRectPush(p);
          const src = S.players[e.own];
          damage(S, src && src.alive ? src : null, p, 8 * dt, { dot: true });
        }
      }
      e.acc += dt;
    }
  }

  for (let i = S.bullets.length - 1; i >= 0; i -= 1) {
    const b = S.bullets[i];
    if (!b) continue;
    const step = b.spd * dt;
    const n = Math.max(1, Math.ceil(step / 9));
    let dead = false;
    for (let s = 0; s < n && !dead; s += 1) {
      b.x += (Math.cos(b.a) * step) / n;
      b.y += (Math.sin(b.a) * step) / n;
      b.tr += step / n;
      if (b.x < 0 || b.x > WORLD || b.y < 0 || b.y > WORLD || b.tr > b.rng) {
        dead = true;
        break;
      }
      if (pointSolid(b.x, b.y)) {
        dead = true;
        break;
      }
      for (const p of S.players) {
        if (!p.alive || p.id === b.own) continue;
        if (dist(b.x, b.y, p.x, p.y) < PR + 4) {
          const crit = S.rnd() < b.crit;
          const owner = S.players[b.own] ?? null;
          damage(S, owner, p, b.dmg * (crit ? 1.6 : 1), { crit });
          dead = true;
          break;
        }
      }
    }
    if (dead) S.bullets.splice(i, 1);
  }

  for (let i = S.loot.length - 1; i >= 0; i -= 1) {
    const it = S.loot[i];
    if (!it) continue;
    if (it.lock > 0) it.lock -= dt;
    if (it.type === "orb") {
      for (const p of S.players) {
        if (!p.alive) continue;
        const d = dist(p.x, p.y, it.x, it.y);
        if (d < 70 && d > 4) {
          const a = angTo(it.x, it.y, p.x, p.y);
          it.x += Math.cos(a) * 150 * dt;
          it.y += Math.sin(a) * 150 * dt;
        }
      }
    }
    for (const p of S.players) {
      if (!p.alive) continue;
      const d = dist(p.x, p.y, it.x, it.y);
      const rad = it.type === "crate" ? 34 : 26;
      if (d > rad) continue;
      let taken = false;
      if (it.type === "crate") {
        if (p.keys > 0) {
          p.keys -= 1;
          taken = true;
          gainExp(S, p, 40);
          for (let c = 0; c < 3; c += 1) addLoot(S, "coin", it.x + rndi(S, -34, 34), it.y + rndi(S, -34, 34), { val: 8 });
          addLoot(S, "hp", it.x + rndi(S, -30, 30), it.y + rndi(S, -30, 30));
          addLoot(S, "en", it.x + rndi(S, -30, 30), it.y + rndi(S, -30, 30));
          addLoot(S, "wpn", it.x + rndi(S, -26, 26), it.y + rndi(S, -26, 26), { wpn: S.rnd() < 0.5 ? "shotgun" : "dmr" });
          addLoot(S, "orb", it.x + rndi(S, -30, 30), it.y + rndi(S, -30, 30), { val: 25 });
          S.feed.push({ a: "📦", b: `${p.name} membuka crate`, t: S.t });
          emit(S, { k: "crate", x: it.x, y: it.y, player: p.id });
          if (p.id === 0) banner(S, "📦 SUPPLY CRATE DIBUKA! +40 EXP", "gold");
        } else if (p.id === 0 && (!it.hint || S.t - it.hint > 2)) {
          it.hint = S.t;
          emit(S, { k: "note", x: it.x, y: it.y, text: "Butuh 🗝!" });
        }
      } else if (it.type === "coin") {
        p.coins += it.val ?? 5;
        gainExp(S, p, 5);
        taken = true;
      } else if (it.type === "hp") {
        if (potionCap(p)) {
          p.ph += 1;
          gainExp(S, p, 8);
          taken = true;
        }
      } else if (it.type === "en") {
        if (potionCap(p)) {
          p.pe += 1;
          gainExp(S, p, 8);
          taken = true;
        }
      } else if (it.type === "key") {
        if (p.keys < 3) {
          p.keys += 1;
          gainExp(S, p, 10);
          taken = true;
        }
      } else if (it.type === "orb") {
        gainExp(S, p, it.val ?? 25);
        taken = true;
      } else if (it.type === "wpn") {
        if (it.lock && it.lock > 0) continue;
        if (!it.wpn || it.wpn === p.wpn) continue;
        addLoot(S, "wpn", p.x + rndi(S, -18, 18), p.y + rndi(S, -18, 18), { wpn: p.wpn, lock: 1.5 });
        p.wpn = it.wpn;
        p.burst = 0;
        gainExp(S, p, 12);
        taken = true;
        emit(S, { k: "note", x: p.x, y: p.y - 30, text: `${WEAPONS[p.wpn].n}!` });
        if (p.id === 0) banner(S, `🔫 Senjata baru: ${WEAPONS[p.wpn].n}`, "gold");
      }
      if (taken) {
        S.loot.splice(i, 1);
        emit(S, { k: "pick", x: it.x, y: it.y, player: p.id, item: it.type });
        break;
      }
    }
  }

  S.lootT += dt;
  if (S.lootT > 6) {
    S.lootT = 0;
    if (S.loot.length < 52) {
      const spot = randSpot(S);
      spawnLoot(S, randLootType(S), spot.x, spot.y);
    }
  }

  if (S.mission && S.campaignEndAt > 0 && S.t >= S.campaignEndAt) {
    S.campaignEndAt = 0;
    finishMatch(S);
  }
  if (S.t >= MATCH_LENGTH) finishMatch(S);
}

/** Drains the render-event queue (the scene turns these into FX). */
export function takeEvents(S: MatchState): FxEvent[] {
  const out = S.events;
  S.events = [];
  return out;
}

/** First alive player other than `not`, used by the spectator camera. */
export function nextAlive(S: MatchState, not: number): Player | null {
  const id = firstAlive(S, not);
  return id >= 0 ? S.players[id] ?? null : null;
}
