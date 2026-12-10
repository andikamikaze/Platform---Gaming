/*
 * Pure Zombie Survival rules, ported from Gaming/zombie-survival.js.
 *
 * The legacy game is a roguelite arena: connected procedural arenas, zombie
 * waves with telegraphed strikes, stackable skill drafts, weapon/item drops
 * and a boss with stomp/charge/summon attacks. This module keeps the legacy
 * constants and simulation (combat, AI, waves, draft, cheats, hint) and the
 * seeded arena generator. No Phaser, no DOM: the scene, the session, the
 * campaign validator and the unit tests all share it.
 */

/* ------------------------------- helpers -------------------------------- */

export const TAU = Math.PI * 2;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export const hyp = Math.hypot;

/** Deterministic mulberry32 generator (same stream as the legacy game). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Serializable RNG holder used by the run state. */
export interface RngHolder {
  rngState: number;
}

/** Advances a serializable mulberry32 stream (`RunState` implements the shape). */
export function nextRandom(holder: RngHolder): number {
  holder.rngState = (holder.rngState + 0x6d2b79f5) | 0;
  let t = holder.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** One straight chase step (used when line of sight is clear). */
export function chaseStep(
  zx: number,
  zy: number,
  px: number,
  py: number,
  spd: number,
  dt: number,
): { x: number; y: number } {
  const dx = px - zx;
  const dy = py - zy;
  const d = hyp(dx, dy);
  if (d < 0.0001) return { x: zx, y: zy };
  return { x: zx + (dx / d) * spd * dt, y: zy + (dy / d) * spd * dt };
}

/** Is (tx,ty) inside a swing arc centred on (px,py) facing `f`? */
export function inSwingArc(
  px: number,
  py: number,
  f: number,
  tx: number,
  ty: number,
  radius: number,
  halfDeg: number,
): boolean {
  const dx = tx - px;
  const dy = ty - py;
  if (dx * dx + dy * dy > radius * radius) return false;
  let a = Math.atan2(dy, dx) - f;
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return Math.abs(a) <= (halfDeg * Math.PI) / 180;
}

/* ---------------------------- arena & levels ----------------------------- */

export const W = 600;
export const H = 480;
export const CELL = 40;
export const COLS = W / CELL;
export const ROWS = H / CELL;

export const PADS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [COLS - 2, 1],
  [1, ROWS - 2],
  [COLS - 2, ROWS - 2],
];
export const PAD_NAMES = ["NW", "NE", "SW", "SE"] as const;

/** Blocked/open cell indexes of one generated arena. Plain serialisable data. */
export interface ArenaMap {
  blocked: number[];
  open: number[];
}

/**
 * Legacy connected arena generator: the border ring and spawn pads always
 * stay open, a flood fill from the centre carves L corridors to disconnected
 * pads/ring cells and unreachable pockets become obstacles.
 */
export function generateLevel(seed: number): ArenaMap {
  const rnd = mulberry32(seed);
  const open = new Uint8Array(COLS * ROWS).fill(1);
  const idx = (c: number, r: number): number => r * COLS + c;
  const cc = COLS >> 1;
  const cr = ROWS >> 1;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const border = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
      const nearCenter = Math.abs(c - cc) <= 1 && Math.abs(r - cr) <= 1;
      const pad = PADS.some(([pc, pr]) => pc === c && pr === r);
      if (!border && !nearCenter && !pad && rnd() < 0.17) open[idx(c, r)] = 0;
    }
  }
  const bfs = (): Int16Array => {
    const d = new Int16Array(COLS * ROWS).fill(-1);
    const q = [idx(cc, cr)];
    d[q[0] ?? 0] = 0;
    for (let h = 0; h < q.length; h += 1) {
      const i = q[h] ?? 0;
      const c = i % COLS;
      const r = (i / COLS) | 0;
      const nb: ReadonlyArray<readonly [number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dc, dr] of nb) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = idx(nc, nr);
        if (open[ni] && (d[ni] ?? -1) < 0) {
          d[ni] = (d[i] ?? 0) + 1;
          q.push(ni);
        }
      }
    }
    return d;
  };
  const carve = (c: number, r: number): void => {
    let x = cc;
    let y = cr;
    while (x !== c) {
      open[idx(x, y)] = 1;
      x += Math.sign(c - x);
    }
    while (y !== r) {
      open[idx(x, y)] = 1;
      y += Math.sign(r - y);
    }
    open[idx(c, r)] = 1;
  };
  let d = bfs();
  for (const [pc, pr] of PADS) if ((d[idx(pc, pr)] ?? -1) < 0) carve(pc, pr);
  d = bfs();
  for (let c = 0; c < COLS; c += 1) {
    for (const r of [0, ROWS - 1]) if (open[idx(c, r)] && (d[idx(c, r)] ?? -1) < 0) carve(c, r);
  }
  for (let r = 0; r < ROWS; r += 1) {
    for (const c of [0, COLS - 1]) if (open[idx(c, r)] && (d[idx(c, r)] ?? -1) < 0) carve(c, r);
  }
  d = bfs();
  for (let i = 0; i < open.length; i += 1) if (open[i] && (d[i] ?? -1) < 0) open[i] = 0;
  const cells: number[] = [];
  for (let i = 0; i < open.length; i += 1) if (!open[i]) cells.push(i);
  return { blocked: cells, open: Array.from(open) };
}

/** True when every open cell and every spawn pad is reachable from the centre. */
export function arenaConnected(arena: ArenaMap): boolean {
  const start = (ROWS >> 1) * COLS + (COLS >> 1);
  if (!arena.open[start]) return false;
  const seen = new Uint8Array(COLS * ROWS);
  const q = [start];
  seen[start] = 1;
  let reached = 0;
  while (q.length) {
    const i = q.pop() ?? 0;
    reached += 1;
    const c = i % COLS;
    const r = (i / COLS) | 0;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (arena.open[ni] && !seen[ni]) {
        seen[ni] = 1;
        q.push(ni);
      }
    }
  }
  let total = 0;
  for (const value of arena.open) total += value;
  if (reached !== total) return false;
  return PADS.every(([pc, pr]) => arena.open[pr * COLS + pc] === 1);
}

/* ------------------------------ game data ------------------------------- */

export const PLAYER_BASE = { hp: 100, spd: 190, r: 12, dashCd: 2, dashDur: 0.16 } as const;
export const WAVE_HEAL = 12;

export const PLAYER_PALETTES: ReadonlyArray<{ body: string; edge: string; hood: string; name: string }> = [
  { body: "#3b82f6", edge: "#bfdbfe", hood: "#1d4ed8", name: "Blue" },
  { body: "#f97316", edge: "#fed7aa", hood: "#c2410c", name: "Orange" },
];

export type WeaponKey = "bat" | "katana" | "hammer" | "spear" | "pistol" | "shotgun" | "smg" | "rifle";

export interface WeaponDef {
  name: string;
  kind: "melee" | "gun";
  dmg: number;
  cd: number;
  range: number;
  half: number;
  kb: number;
  color: string;
  glyph: string;
  speed: number;
  ammo: number;
  spread: number;
  pellets: number;
  pierce: number;
}

export const WEAPONS: Record<WeaponKey, WeaponDef> = {
  bat: { name: "Bat", kind: "melee", dmg: 16, cd: 0.45, range: 46, half: 55, kb: 180, color: "#fbbf24", glyph: "B", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  katana: { name: "Katana", kind: "melee", dmg: 22, cd: 0.3, range: 58, half: 62, kb: 150, color: "#e2e8f0", glyph: "K", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  hammer: { name: "War Hammer", kind: "melee", dmg: 40, cd: 0.85, range: 52, half: 75, kb: 340, color: "#94a3b8", glyph: "H", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  spear: { name: "Spear", kind: "melee", dmg: 26, cd: 0.5, range: 86, half: 22, kb: 230, color: "#fb923c", glyph: "S", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  pistol: { name: "Pistol", kind: "gun", dmg: 14, cd: 0.26, range: 0, half: 0, kb: 120, color: "#60a5fa", glyph: "P", speed: 430, ammo: 48, spread: 0.05, pellets: 0, pierce: 0 },
  shotgun: { name: "Shotgun", kind: "gun", dmg: 9, cd: 0.85, range: 0, half: 0, kb: 260, color: "#f472b6", glyph: "G", speed: 400, ammo: 20, spread: 0.3, pellets: 5, pierce: 0 },
  smg: { name: "SMG", kind: "gun", dmg: 7, cd: 0.11, range: 0, half: 0, kb: 80, color: "#34d399", glyph: "M", speed: 460, ammo: 110, spread: 0.14, pellets: 0, pierce: 0 },
  rifle: { name: "Rail Rifle", kind: "gun", dmg: 34, cd: 0.7, range: 0, half: 0, kb: 200, color: "#a78bfa", glyph: "R", speed: 560, ammo: 14, spread: 0.01, pellets: 0, pierce: 3 },
};

export const WEAPON_KEYS = Object.keys(WEAPONS) as WeaponKey[];

export type Rarity = "common" | "rare" | "epic";

export const RARITY: Record<Rarity, { w: number; c: string; label: string }> = {
  common: { w: 6, c: "#a8a29e", label: "Common" },
  rare: { w: 3, c: "#38bdf8", label: "Rare" },
  epic: { w: 1.2, c: "#a78bfa", label: "Epic" },
};

export type SkillId =
  | "power"
  | "swift"
  | "wide"
  | "vital"
  | "frenzy"
  | "force"
  | "magnet"
  | "lucky"
  | "dash"
  | "gold"
  | "vamp"
  | "crit"
  | "thorns"
  | "burn"
  | "frost"
  | "regen"
  | "boom"
  | "wind"
  | "orbit";

export interface SkillDef {
  id: SkillId;
  name: string;
  icon: string;
  rarity: Rarity;
  desc: string;
}

/** Every skill is repeatable: stacks are unlimited. */
export const SKILLS: readonly SkillDef[] = [
  { id: "power", name: "Brutal Swings", icon: "\u2694\uFE0F", rarity: "common", desc: "+18% damage (stacks)." },
  { id: "swift", name: "Swift Feet", icon: "\u{1F45F}", rarity: "common", desc: "+8% move speed (stacks)." },
  { id: "wide", name: "Wide Arc", icon: "\u{1F319}", rarity: "common", desc: "+10\u00B0 swing arc & +5 reach." },
  { id: "vital", name: "Vitality", icon: "\u2764\uFE0F", rarity: "common", desc: "+20 max HP and heal 20." },
  { id: "frenzy", name: "Frenzy", icon: "\u{1F525}", rarity: "common", desc: "Attack cooldown \u00D70.90." },
  { id: "force", name: "Heavy Hands", icon: "\u{1F4A2}", rarity: "common", desc: "+35% knockback force." },
  { id: "magnet", name: "Magnet", icon: "\u{1F9F2}", rarity: "common", desc: "+50% pickup radius." },
  { id: "lucky", name: "Scavenger", icon: "\u{1F340}", rarity: "common", desc: "+10% loot drop chance." },
  { id: "dash", name: "Quickstep", icon: "\u{1F4A8}", rarity: "common", desc: "Dash cooldown \u00D70.85." },
  { id: "gold", name: "Bounty", icon: "\u{1FA99}", rarity: "common", desc: "+25% score gain." },
  { id: "vamp", name: "Vampirism", icon: "\u{1FA78}", rarity: "rare", desc: "+2 HP per kill." },
  { id: "crit", name: "Deadeye", icon: "\u{1F3AF}", rarity: "rare", desc: "+8% crit chance (\u00D72 damage)." },
  { id: "thorns", name: "Thorns", icon: "\u{1F335}", rarity: "rare", desc: "Attackers take 5 damage." },
  { id: "burn", name: "Ember Edge", icon: "\u{1F525}", rarity: "rare", desc: "Hits burn: +3 dps for 2s." },
  { id: "frost", name: "Frost Bite", icon: "\u2744\uFE0F", rarity: "rare", desc: "Hits slow +15% (max 60%)." },
  { id: "regen", name: "Adrenaline", icon: "\u{1F489}", rarity: "rare", desc: "+0.6 HP/s regen." },
  { id: "boom", name: "Corpse Bomb", icon: "\u{1F4A3}", rarity: "epic", desc: "Kills explode: 12 AoE damage." },
  { id: "wind", name: "Second Wind", icon: "\u{1F607}", rarity: "epic", desc: "+1 revive per run." },
  { id: "orbit", name: "Orbit Blade", icon: "\u{1F5E1}\uFE0F", rarity: "epic", desc: "+1 orbiting blade." },
];

export const SKILL_BY_ID: Record<SkillId, SkillDef> = Object.fromEntries(
  SKILLS.map((skill) => [skill.id, skill]),
) as Record<SkillId, SkillDef>;

export type SkillCounts = Partial<Record<SkillId, number>>;

export interface PlayerStats {
  dmgMul: number;
  spdMul: number;
  arcAdd: number;
  rangeAdd: number;
  maxHp: number;
  cdMul: number;
  vamp: number;
  crit: number;
  thorns: number;
  kbMul: number;
  pickup: number;
  boom: number;
  boomR: number;
  burnDps: number;
  slow: number;
  revives: number;
  orbits: number;
  dropBonus: number;
  dashCd: number;
  regen: number;
  scoreMul: number;
}

export function computeStats(sk: SkillCounts): PlayerStats {
  const n = (k: SkillId): number => sk[k] ?? 0;
  return {
    dmgMul: Math.pow(1.18, n("power")),
    spdMul: Math.min(2.2, Math.pow(1.08, n("swift"))),
    arcAdd: 10 * n("wide"),
    rangeAdd: 5 * n("wide"),
    maxHp: PLAYER_BASE.hp + 20 * n("vital"),
    cdMul: Math.max(0.25, Math.pow(0.9, n("frenzy"))),
    vamp: 2 * n("vamp"),
    crit: Math.min(1, 0.08 * n("crit")),
    thorns: 5 * n("thorns"),
    kbMul: 1 + 0.35 * n("force"),
    pickup: 30 * (1 + 0.5 * n("magnet")),
    boom: 12 * n("boom"),
    boomR: 40 + 4 * n("boom"),
    burnDps: 3 * n("burn"),
    slow: Math.min(0.6, 0.15 * n("frost")),
    revives: n("wind"),
    orbits: n("orbit"),
    dropBonus: 0.1 * n("lucky"),
    dashCd: Math.max(0.5, PLAYER_BASE.dashCd * Math.pow(0.85, n("dash"))),
    regen: 0.6 * n("regen"),
    scoreMul: 1 + 0.25 * n("gold"),
  };
}

/** Drafts three unique skills, weighted by rarity. */
export function pickDraft(rnd: () => number): SkillId[] {
  const pool = SKILLS.slice();
  const out: SkillId[] = [];
  while (out.length < 3 && pool.length) {
    let total = 0;
    for (const skill of pool) total += RARITY[skill.rarity].w;
    let roll = rnd() * total;
    let index = 0;
    for (; index < pool.length; index += 1) {
      roll -= RARITY[pool[index]?.rarity ?? "common"].w;
      if (roll <= 0) break;
    }
    index = Math.min(index, pool.length - 1);
    const picked = pool[index];
    if (!picked) break;
    out.push(picked.id);
    pool.splice(index, 1);
  }
  return out;
}

export type ZombieType = "walker" | "runner" | "brute" | "boss";

export interface ZombieTypeDef {
  r: number;
  hpMul: number;
  spdMul: number;
  dmg: number;
  fill: string;
  stroke: string;
  score: number;
  windup: number;
  kbRes: number;
}

export const ZTYPES: Record<ZombieType, ZombieTypeDef> = {
  walker: { r: 12, hpMul: 1, spdMul: 1, dmg: 9, fill: "#8fae4e", stroke: "#3f5222", score: 10, windup: 0.5, kbRes: 1 },
  runner: { r: 10, hpMul: 0.6, spdMul: 1.55, dmg: 7, fill: "#c9cf4a", stroke: "#5c5f1d", score: 12, windup: 0.34, kbRes: 1.15 },
  brute: { r: 17, hpMul: 2.4, spdMul: 0.68, dmg: 14, fill: "#5f7a3d", stroke: "#2c3a1c", score: 18, windup: 0.65, kbRes: 0.5 },
  boss: { r: 24, hpMul: 1, spdMul: 1, dmg: 22, fill: "#8b5cf6", stroke: "#ddd6fe", score: 250, windup: 0.7, kbRes: 0.85 },
};

export const BOSS_HP = 380;

export interface WaveSpec {
  count: number;
  hp: number;
  spd: number;
  mix: Partial<Record<ZombieType, number>>;
  boss: boolean;
  eliteChance: number;
  pace: number;
}

/** Clamps a wave definition into the legacy playable envelope. */
export function makeWaveSpec(
  count: number,
  hp: number,
  spd: number,
  mix: Partial<Record<ZombieType, number>>,
  boss: boolean,
  eliteChance: number,
  pace: number,
): WaveSpec {
  return {
    count: Math.max(1, Math.floor(count)),
    hp: Math.max(10, Math.floor(hp)),
    spd: Math.max(30, Math.floor(spd)),
    mix: { ...mix },
    boss: Boolean(boss),
    eliteChance: Math.max(0, Math.min(0.6, eliteChance || 0)),
    pace: Math.max(0.28, pace || 0.6),
  };
}

/** Legacy fallback wave table (also used by tests). */
export const WAVES: readonly WaveSpec[] = [
  { count: 5, hp: 30, spd: 56, mix: { walker: 1 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 7, hp: 34, spd: 60, mix: { walker: 0.7, runner: 0.3 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 9, hp: 38, spd: 64, mix: { walker: 0.55, runner: 0.3, brute: 0.15 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 11, hp: 44, spd: 68, mix: { walker: 0.45, runner: 0.35, brute: 0.2 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 8, hp: 46, spd: 70, mix: { walker: 0.5, runner: 0.3, brute: 0.2 }, boss: true, eliteChance: 0, pace: 0.6 },
];

export interface ZombieLevelData {
  id: number;
  name: string;
  arenaSeed: number;
  waves: WaveSpec[];
  target: { type: "clear"; kills: number };
  note?: string;
  endless?: boolean;
}

/** Total enemy spawns (boss included) for a level. */
export function levelKillTarget(waves: readonly WaveSpec[]): number {
  return waves.reduce((sum, wave) => sum + wave.count + (wave.boss ? 1 : 0), 0);
}

/* ------------------------------- validation ------------------------------ */

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: ZombieLevelData): string[] {
  const problems: string[] = [];
  const push = (message: string): void => {
    problems.push(message);
  };
  if (!Number.isInteger(level.id) || level.id < 1) push("Level id must be a positive integer.");
  if (!level.name.trim()) push("Level name is empty.");
  if (!Number.isInteger(level.arenaSeed) || level.arenaSeed < 0 || level.arenaSeed > 0xffffffff) {
    push(`Arena seed ${level.arenaSeed} must be a uint32.`);
  }
  if (!Array.isArray(level.waves) || level.waves.length < 1 || level.waves.length > 4) {
    push(`Level needs 1-4 waves, got ${level.waves?.length ?? 0}.`);
  } else {
    level.waves.forEach((wave, index) => {
      const tag = `Wave ${index + 1}`;
      if (!Number.isInteger(wave.count) || wave.count < 1 || wave.count > 24) {
        push(`${tag} count ${wave.count} must be 1-24.`);
      }
      if (!Number.isFinite(wave.hp) || wave.hp < 10 || wave.hp > 220) {
        push(`${tag} hp ${wave.hp} must be 10-220.`);
      }
      if (!Number.isFinite(wave.spd) || wave.spd < 30 || wave.spd > 140) {
        push(`${tag} speed ${wave.spd} must be 30-140.`);
      }
      const mixKeys = Object.keys(wave.mix);
      if (!mixKeys.length) push(`${tag} mix is empty.`);
      let mixTotal = 0;
      for (const key of mixKeys) {
        const weight = wave.mix[key as ZombieType];
        if (!(key in ZTYPES)) push(`${tag} mix has unknown zombie "${key}".`);
        if (typeof weight !== "number" || !Number.isFinite(weight) || weight <= 0) {
          push(`${tag} mix weight for "${key}" must be positive.`);
        } else {
          mixTotal += weight;
        }
      }
      if (mixKeys.length && mixTotal <= 0) push(`${tag} mix weights sum to zero.`);
      if (typeof wave.boss !== "boolean") push(`${tag} boss flag must be boolean.`);
      if (!Number.isFinite(wave.eliteChance) || wave.eliteChance < 0 || wave.eliteChance > 0.6) {
        push(`${tag} elite chance ${wave.eliteChance} must be 0-0.6.`);
      }
      if (!Number.isFinite(wave.pace) || wave.pace < 0.2 || wave.pace > 1.2) {
        push(`${tag} pace ${wave.pace} must be 0.2-1.2.`);
      }
    });
    if (level.target?.type !== "clear") {
      push("Target must be a clear objective.");
    } else if (level.target.kills !== levelKillTarget(level.waves)) {
      push(`Target kills ${level.target.kills} does not match the ${levelKillTarget(level.waves)} spawns.`);
    }
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid and its seeded arena keeps
 * the legacy generator guarantees: connected open space and reachable pads.
 */
export function isLevelSolvable(level: ZombieLevelData): boolean {
  if (levelProblems(level).length > 0) return false;
  return arenaConnected(generateLevel(level.arenaSeed));
}

/* ------------------------------- run state ------------------------------- */

export type AimMode = "auto" | "mouse";

export interface InputState {
  mx: number;
  my: number;
  aim: number | null;
  atk: boolean;
  aimMode: AimMode;
}

export const NO_INPUT: InputState = { mx: 0, my: 0, aim: null, atk: false, aimMode: "auto" };

export interface PlayerState {
  id: number;
  owner: number;
  corner: number;
  color: number;
  name: string;
  x: number;
  y: number;
  face: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** Collision radius (PLAYER_BASE.r). */
  r: number;
  weapon: WeaponKey;
  ammo: number;
  cd: number;
  swingT: number;
  dashCd: number;
  dashT: number;
  dashDx: number;
  dashDy: number;
  inv: number;
  shield: number;
  coffee: number;
  skills: SkillCounts;
  stats: PlayerStats;
  input: InputState;
}

export type ZombieStateName =
  | "rise"
  | "chase"
  | "windup"
  | "strike"
  | "recover"
  | "stompTele"
  | "chargeTele"
  | "charge";

export interface ZombieState {
  id: number;
  type: ZombieType;
  elite: boolean;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  spd: number;
  dmg: number;
  st: ZombieStateName;
  t: number;
  dir: number;
  kx: number;
  ky: number;
  stun: number;
  hitT: number;
  atkCd: number;
  orbitCd: number;
  burnT: number;
  burnDps: number;
  slowT: number;
  slowPct: number;
  didHit: boolean;
  chargeHit: boolean;
  lastHit: number;
  stompCd: number;
  chargeCd: number;
  summonCd: number;
  dead: boolean;
}

export type ItemKind = "weapon" | "medkit" | "ammo" | "gem" | "nuke" | "shield" | "coffee";

export interface ItemState {
  id: number;
  type: ItemKind;
  x: number;
  y: number;
  t: number;
  r: number;
  wkey: WeaponKey | null;
  dead: boolean;
}

export interface ShotState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  pierce: number;
  owner: number;
  life: number;
  hits: number[];
  c: string;
  kb: number;
  dead: boolean;
}

export interface PopState {
  id: number;
  x: number;
  y: number;
  txt: string;
  c: string;
  size: number;
  t: number;
}

export interface RingState {
  id: number;
  x: number;
  y: number;
  c: string;
  r0: number;
  r1: number;
  dur: number;
  w: number;
  fill: boolean;
  t: number;
}

export type DraftNextAction = { type: "nextWave" } | { type: "nextLevel"; levelNum: number };

export interface DraftState {
  options: SkillId[];
  picks: Record<number, SkillId>;
  timer: number;
  nextAction: DraftNextAction;
}

export type RunPhase = "fight" | "draft" | "over";

export interface CheatFlags {
  god: boolean;
  onehit: boolean;
  ammo: boolean;
  slowmo: boolean;
  freeze: boolean;
}

export interface RunOver {
  win: boolean;
  reason: string;
  score: number;
  kills: number;
  levelNum: number;
  skills: number;
  cheated: boolean;
}

export interface SpawnEntry {
  at: number;
  type: ZombieType;
  elite: boolean;
}

export interface RunState extends RngHolder {
  phase: RunPhase;
  seed: number;
  levelNum: number;
  levelDef: ZombieLevelData;
  waveIndex: number;
  wave: number;
  activeWaveCfg: WaveSpec | null;
  kills: number;
  /** Kills inside the current level (reset when a level starts). */
  levelKills: number;
  score: number;
  time: number;
  cheated: boolean;
  banner: { txt: string; sub: string; t: number; dur: number } | null;
  freezeP: number;
  freezeZ: number;
  waveT: number;
  players: PlayerState[];
  zombies: ZombieState[];
  items: ItemState[];
  shots: ShotState[];
  pops: PopState[];
  rings: RingState[];
  draft: DraftState | null;
  spawnQueue: SpawnEntry[];
  open: number[];
  blocked: number[];
  field: number[];
  fieldT: number;
  bossId: number | null;
  shake: number;
  nextId: number;
  cheats: CheatFlags;
  over: RunOver | null;
  /** Set when the current level is cleared so the session can persist progress. */
  clearedLevel: number | null;
  /** Set when the draft advances to the next level; the session starts it. */
  pendingLevel: number | null;
  /** Short-lived sound/notification events drained by the scene. */
  events: string[];
}

export interface RunOptions {
  level: ZombieLevelData;
  levelNum: number;
  seed: number;
  cheats?: Partial<CheatFlags>;
}

function pushEvent(run: RunState, kind: string): void {
  run.events.push(kind);
  if (run.events.length > 32) run.events.shift();
}

function pop(run: RunState, x: number, y: number, txt: string, c: string, size = 11): void {
  run.pops.push({ id: run.nextId++, x, y, txt, c, size, t: 0 });
}

function ring(
  run: RunState,
  x: number,
  y: number,
  c: string,
  r0: number,
  r1: number,
  dur: number,
  w: number,
  fill = false,
): void {
  run.rings.push({ id: run.nextId++, x, y, c, r0, r1, dur, w, fill, t: 0 });
}

function ageFx(run: RunState, dt: number): void {
  for (const p of run.pops) p.t += dt;
  run.pops = run.pops.filter((p) => p.t < 0.6);
  for (const r of run.rings) r.t += dt;
  run.rings = run.rings.filter((r) => r.t < r.dur);
}

function makePlayer(id: number, owner: number, corner: number, color: number): PlayerState {
  const pad = PADS[corner] ?? PADS[0]!;
  const stats = computeStats({});
  return {
    id,
    owner,
    corner,
    color,
    name: owner === 0 ? "P1" : "P2",
    x: pad[0] * CELL + CELL / 2,
    y: pad[1] * CELL + CELL / 2,
    face: -Math.PI / 2,
    hp: PLAYER_BASE.hp,
    maxHp: PLAYER_BASE.hp,
    alive: true,
    r: PLAYER_BASE.r,
    weapon: "bat",
    ammo: 0,
    cd: 0,
    swingT: 0,
    dashCd: 0,
    dashT: 0,
    dashDx: 0,
    dashDy: 0,
    inv: 0,
    shield: 0,
    coffee: 0,
    skills: {},
    stats,
    input: { ...NO_INPUT },
  };
}

/** Creates a fresh run at level 1 of the given level definition. */
export function createRun(options: RunOptions): RunState {
  const seed = options.seed >>> 0;
  const run: RunState = {
    phase: "fight",
    seed,
    rngState: seed,
    levelNum: Math.max(1, Math.floor(options.levelNum || 1)),
    levelDef: options.level,
    waveIndex: 0,
    wave: 0,
    activeWaveCfg: null,
    kills: 0,
    levelKills: 0,
    score: 0,
    time: 0,
    cheated: false,
    banner: null,
    freezeP: 0,
    freezeZ: 0,
    waveT: 0,
    players: [],
    zombies: [],
    items: [],
    shots: [],
    pops: [],
    rings: [],
    draft: null,
    spawnQueue: [],
    open: [],
    blocked: [],
    field: [],
    fieldT: 0,
    bossId: null,
    shake: 0,
    nextId: 1,
    cheats: {
      god: options.cheats?.god ?? false,
      onehit: options.cheats?.onehit ?? false,
      ammo: options.cheats?.ammo ?? false,
      slowmo: options.cheats?.slowmo ?? false,
      freeze: options.cheats?.freeze ?? false,
    },
    over: null,
    clearedLevel: null,
    pendingLevel: null,
    events: [],
  };
  const corner = Math.floor(nextRandom(run) * 4);
  run.players = [makePlayer(0, 0, corner, 0)];
  beginWave(run, 0);
  return run;
}

/** Switches the run to another level, keeping score, kills and drafted skills. */
export function startLevel(run: RunState, level: ZombieLevelData, levelNum: number): void {
  run.levelNum = Math.max(1, Math.floor(levelNum || 1));
  run.levelDef = level;
  run.levelKills = 0;
  run.pendingLevel = null;
  run.clearedLevel = null;
  beginWave(run, 0);
}

/** Starts one wave: new arena layout, reset entities, spawn queue and banner. */
export function beginWave(run: RunState, waveIndex: number): void {
  run.waveIndex = Math.max(0, Math.floor(waveIndex));
  run.wave = run.waveIndex + 1;
  const def = run.levelDef;
  const cfg = def.waves[Math.min(run.waveIndex, def.waves.length - 1)] ?? WAVES[0]!;
  run.activeWaveCfg = cfg;
  const arena = generateLevel((def.arenaSeed ^ ((run.waveIndex + 1) * 0x9e3779b9)) >>> 0);
  run.open = arena.open;
  run.blocked = arena.blocked;
  run.field = [];
  run.fieldT = 0;
  run.zombies = [];
  run.items = [];
  run.shots = [];
  run.spawnQueue = [];
  for (const p of run.players) {
    const pad = PADS[p.corner] ?? PADS[0]!;
    p.x = pad[0] * CELL + CELL / 2;
    p.y = pad[1] * CELL + CELL / 2;
    p.inv = 1;
    p.cd = 0;
    p.dashT = 0;
    if (!p.alive) {
      p.alive = true;
      p.hp = Math.round(p.maxHp * 0.45);
      pushEvent(run, "revive");
    } else if (run.waveIndex > 0 || run.levelNum > 1) {
      p.hp = Math.min(p.maxHp, p.hp + WAVE_HEAL);
    }
  }
  let delay = 1.2;
  for (let i = 0; i < cfg.count; i += 1) {
    const elite = cfg.eliteChance > 0 && nextRandom(run) < cfg.eliteChance;
    run.spawnQueue.push({ at: delay, type: pickType(cfg.mix, () => nextRandom(run)), elite });
    delay += cfg.pace + nextRandom(run) * cfg.pace * 0.6;
  }
  if (cfg.boss) run.spawnQueue.push({ at: delay + 0.8, type: "boss", elite: false });
  run.waveT = 0;
  run.phase = "fight";
  const totalWaves = def.waves.length;
  const waveLabel = totalWaves > 1 ? `WAVE ${run.waveIndex + 1}/${totalWaves}` : `LEVEL ${run.levelNum}`;
  const bossTxt = cfg.boss ? " \u00B7 BOSS" : "";
  run.banner = { txt: waveLabel + bossTxt, sub: cfg.boss ? "Defeat The Abomination" : def.name, t: 2.2, dur: 2.2 };
  pushEvent(run, "wave");
}

function pickType(mix: Partial<Record<ZombieType, number>>, rnd: () => number): ZombieType {
  const roll = rnd();
  let acc = 0;
  for (const key of Object.keys(mix) as ZombieType[]) {
    acc += mix[key] ?? 0;
    if (roll <= acc) return key;
  }
  return "walker";
}

function spawnZombie(run: RunState, type: ZombieType, elite: boolean, atX?: number, atY?: number): void {
  const def = ZTYPES[type];
  const cfg = run.activeWaveCfg ?? WAVES[0]!;
  let x = 0;
  let y = 0;
  if (atX !== undefined && atY !== undefined) {
    x = atX;
    y = atY;
  } else {
    let tries = 0;
    do {
      const side = Math.floor(nextRandom(run) * 4);
      if (side === 0) {
        x = 20 + nextRandom(run) * (W - 40);
        y = 20;
      } else if (side === 1) {
        x = W - 20;
        y = 20 + nextRandom(run) * (H - 40);
      } else if (side === 2) {
        x = 20 + nextRandom(run) * (W - 40);
        y = H - 20;
      } else {
        x = 20;
        y = 20 + nextRandom(run) * (H - 40);
      }
      tries += 1;
    } while (tries < 30 && run.players.some((p) => p.alive && hyp(p.x - x, p.y - y) < 130));
  }
  const hp =
    type === "boss"
      ? BOSS_HP + 70 * (run.players.length - 1)
      : Math.round(cfg.hp * def.hpMul * (elite ? 1.7 : 1));
  const zombie: ZombieState = {
    id: run.nextId++,
    type,
    elite,
    x,
    y,
    r: def.r + (elite ? 2 : 0),
    hp,
    maxHp: hp,
    spd: (type === "boss" ? 46 : cfg.spd * def.spdMul) * (elite ? 1.08 : 1) * (0.9 + nextRandom(run) * 0.2),
    dmg: def.dmg + (elite ? 2 : 0),
    st: "rise",
    t: 0,
    dir: 0,
    kx: 0,
    ky: 0,
    stun: 0,
    hitT: 0,
    atkCd: 0,
    orbitCd: 0,
    burnT: 0,
    burnDps: 0,
    slowT: 0,
    slowPct: 0,
    didHit: false,
    chargeHit: false,
    lastHit: 0,
    stompCd: 5,
    chargeCd: 8,
    summonCd: 6,
    dead: false,
  };
  if (type === "boss" && run.bossId === null) run.bossId = zombie.id;
  run.zombies.push(zombie);
  collideWorld(zombie, run.open);
  ring(run, zombie.x, zombie.y, "#a3e635", 4, zombie.r + 10, 0.4, 2);
}

function spawnItem(run: RunState, type: ItemKind, x: number, y: number, wkey?: WeaponKey): void {
  const item: ItemState = {
    id: run.nextId++,
    type,
    x: x + (nextRandom(run) - 0.5) * 12,
    y: y + (nextRandom(run) - 0.5) * 12,
    t: 0,
    r: 8,
    wkey: wkey ?? null,
    dead: false,
  };
  collideWorld(item, run.open);
  run.items.push(item);
}

function dropLoot(run: RunState, zombie: ZombieState): void {
  const player = playerById(run, zombie.lastHit) ?? run.players[0];
  if (zombie.type === "boss") {
    spawnItem(run, "nuke", zombie.x - 20, zombie.y);
    spawnItem(run, "medkit", zombie.x + 20, zombie.y);
    spawnItem(run, "gem", zombie.x, zombie.y - 20);
    spawnItem(run, "gem", zombie.x, zombie.y + 20);
    return;
  }
  const chance = Math.min(0.85, 0.22 + (player ? player.stats.dropBonus : 0)) + (zombie.elite ? 1 : 0);
  if (nextRandom(run) >= chance) return;
  if (nextRandom(run) < 0.3) {
    const key = WEAPON_KEYS[1 + Math.floor(nextRandom(run) * (WEAPON_KEYS.length - 1))] ?? "bat";
    spawnItem(run, "weapon", zombie.x, zombie.y, key);
  } else {
    const itemTypes: ReadonlyArray<{ id: Exclude<ItemKind, "weapon">; w: number }> = [
      { id: "gem", w: 32 },
      { id: "medkit", w: 22 },
      { id: "ammo", w: 16 },
      { id: "coffee", w: 12 },
      { id: "shield", w: 10 },
      { id: "nuke", w: 5 },
    ];
    let total = 0;
    for (const entry of itemTypes) total += entry.w;
    let roll = nextRandom(run) * total;
    let picked: Exclude<ItemKind, "weapon"> = "gem";
    for (const entry of itemTypes) {
      roll -= entry.w;
      if (roll <= 0) {
        picked = entry.id;
        break;
      }
    }
    spawnItem(run, picked, zombie.x, zombie.y);
  }
}

export function playerById(run: RunState, id: number): PlayerState | null {
  return run.players.find((p) => p.id === id) ?? null;
}

export function nearestZombie(run: RunState, x: number, y: number, maxD: number): ZombieState | null {
  let best: ZombieState | null = null;
  let bestD = maxD;
  for (const zombie of run.zombies) {
    if (zombie.dead) continue;
    const d = hyp(zombie.x - x, zombie.y - y);
    if (d < bestD) {
      bestD = d;
      best = zombie;
    }
  }
  return best;
}

function nearestAlivePlayer(run: RunState, x: number, y: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestD = 1e9;
  for (const player of run.players) {
    if (!player.alive) continue;
    const d = hyp(player.x - x, player.y - y);
    if (d < bestD) {
      bestD = d;
      best = player;
    }
  }
  return best;
}

/* -------------------------------- combat -------------------------------- */

export interface HitOptions {
  canCrit?: boolean;
  proc?: boolean;
}

export function hitZombie(
  run: RunState,
  zombie: ZombieState,
  base: number,
  dirx: number,
  diry: number,
  kb: number,
  attacker: PlayerState | null,
  options: HitOptions = {},
): void {
  if (zombie.dead) return;
  let dmg = base * (attacker ? attacker.stats.dmgMul : 1);
  let crit = false;
  if (options.canCrit && attacker && nextRandom(run) < attacker.stats.crit) {
    dmg *= 2;
    crit = true;
  }
  if (run.cheats.onehit) dmg = 99999;
  dmg = Math.max(1, Math.round(dmg));
  zombie.hp -= dmg;
  zombie.hitT = 0.12;
  if (attacker) zombie.lastHit = attacker.id;
  const km = (attacker ? attacker.stats.kbMul : 1) * ZTYPES[zombie.type].kbRes;
  zombie.kx += dirx * kb * km;
  zombie.ky += diry * kb * km;
  if (zombie.type !== "boss") {
    zombie.stun = Math.max(zombie.stun, 0.12);
    if (zombie.st === "windup") {
      zombie.st = "chase";
      zombie.atkCd = Math.max(zombie.atkCd, 0.3);
    }
  }
  if (options.proc !== false && attacker) {
    if (attacker.stats.burnDps > 0) {
      zombie.burnT = 2;
      zombie.burnDps = Math.max(zombie.burnDps, attacker.stats.burnDps);
    }
    if (attacker.stats.slow > 0) {
      zombie.slowT = 1.2;
      zombie.slowPct = Math.max(zombie.slowPct, attacker.stats.slow);
    }
  }
  pop(run, zombie.x, zombie.y - zombie.r - 6, `${dmg}${crit ? "!" : ""}`, crit ? "#fb923c" : "#ffffff", crit ? 14 : 11);
  if (zombie.hp <= 0) killZombie(run, zombie, attacker);
}

export function killZombie(run: RunState, zombie: ZombieState, attacker: PlayerState | null): void {
  if (zombie.dead) return;
  zombie.dead = true;
  const player = attacker ?? playerById(run, zombie.lastHit);
  const mul = player ? player.stats.scoreMul : 1;
  run.score += Math.round(ZTYPES[zombie.type].score * (zombie.elite ? 1.5 : 1) * mul);
  run.kills += 1;
  run.levelKills += 1;
  if (player && player.alive && player.stats.vamp > 0) {
    player.hp = Math.min(player.maxHp, player.hp + player.stats.vamp);
  }
  ring(run, zombie.x, zombie.y, "#a3e635", 4, zombie.r + 14, 0.35, 3);
  if (zombie.type === "boss") {
    ring(run, zombie.x, zombie.y, "#a78bfa", 10, 90, 0.6, 5);
    run.shake = Math.max(run.shake, 0.35);
    if (run.bossId === zombie.id) run.bossId = null;
    pushEvent(run, "boss");
  } else {
    pushEvent(run, "kill");
  }
  dropLoot(run, zombie);
  if (player && player.stats.boom > 0) explode(run, zombie.x, zombie.y, player.stats.boom, player.stats.boomR, player);
}

export function explode(
  run: RunState,
  x: number,
  y: number,
  dmg: number,
  r: number,
  attacker: PlayerState | null,
): void {
  ring(run, x, y, "#fb923c", 8, Math.min(r, 160), 0.4, 4, true);
  for (const zombie of run.zombies) {
    if (zombie.dead) continue;
    const d = hyp(zombie.x - x, zombie.y - y);
    if (d < r + zombie.r) {
      const dd = d || 1;
      hitZombie(run, zombie, dmg, (zombie.x - x) / dd, (zombie.y - y) / dd, 120, attacker, {
        canCrit: false,
        proc: false,
      });
    }
  }
}

export function damagePlayer(
  run: RunState,
  player: PlayerState,
  dmg: number,
  sx: number,
  sy: number,
  kb: number,
): void {
  if (!player.alive || player.inv > 0) return;
  if (run.cheats.god) {
    if (nextRandom(run) < 0.3) pop(run, player.x, player.y - 18, "IMMUNE", "#a3e635", 9);
    return;
  }
  if (player.shield > 0) {
    player.shield -= 1;
    player.inv = 0.3;
    pop(run, player.x, player.y - 18, "BLOCK", "#38bdf8", 10);
    pushEvent(run, "click");
    return;
  }
  player.hp -= dmg;
  player.inv = 0.4;
  run.shake = Math.max(run.shake, 0.25);
  pop(run, player.x, player.y - 18, `-${dmg}`, "#f87171", 12);
  ring(run, player.x, player.y, "#f87171", 4, 20, 0.3, 2.5);
  pushEvent(run, "hurt");
  const d = hyp(player.x - sx, player.y - sy) || 1;
  player.x += ((player.x - sx) / d) * kb;
  player.y += ((player.y - sy) / d) * kb;
  collideWorld(player, run.open);
  if (player.hp <= 0) {
    if (player.stats.revives > 0) {
      player.skills.wind = (player.skills.wind ?? 1) - 1;
      player.stats = computeStats(player.skills);
      player.hp = Math.round(player.maxHp * 0.5);
      player.inv = 2;
      pop(run, player.x, player.y - 24, "SECOND WIND", "#a3e635", 12);
      ring(run, player.x, player.y, "#a3e635", 8, 50, 0.5, 3);
      pushEvent(run, "wave");
    } else {
      player.hp = 0;
      player.alive = false;
      pushEvent(run, "hurt");
      if (!run.players.some((q) => q.alive)) endRun(run, false, "The zombies got you.");
    }
  }
}

export function tryDash(run: RunState, player: PlayerState | null): void {
  if (!run || !player || !player.alive || player.dashCd > 0 || run.phase !== "fight" || run.freezeP > 0) return;
  player.dashCd = player.stats.dashCd;
  player.dashT = PLAYER_BASE.dashDur;
  player.inv = Math.max(player.inv, 0.22);
  let dx = player.input.mx;
  let dy = player.input.my;
  const d = hyp(dx, dy);
  if (d < 0.01) {
    dx = Math.cos(player.face);
    dy = Math.sin(player.face);
  } else {
    dx /= d;
    dy /= d;
  }
  player.dashDx = dx;
  player.dashDy = dy;
  pushEvent(run, "dash");
}

export function doAttack(run: RunState, player: PlayerState): void {
  const weapon = WEAPONS[player.weapon];
  player.cd = Math.max(0.08, weapon.cd * player.stats.cdMul);
  player.swingT = weapon.kind === "melee" ? 0.16 : 0.1;
  if (player.input.aimMode !== "mouse") {
    const target = nearestZombie(
      run,
      player.x,
      player.y,
      weapon.kind === "melee" ? weapon.range + player.stats.rangeAdd + 28 : 340,
    );
    if (target) player.face = Math.atan2(target.y - player.y, target.x - player.x);
  }
  if (weapon.kind === "melee") {
    const range = weapon.range + player.stats.rangeAdd;
    const half = weapon.half + player.stats.arcAdd;
    let hit = false;
    for (const zombie of run.zombies) {
      if (zombie.dead) continue;
      if (inSwingArc(player.x, player.y, player.face, zombie.x, zombie.y, range + zombie.r, half)) {
        const d = hyp(zombie.x - player.x, zombie.y - player.y) || 1;
        hitZombie(run, zombie, weapon.dmg, (zombie.x - player.x) / d, (zombie.y - player.y) / d, weapon.kb, player, {
          canCrit: true,
        });
        hit = true;
      }
    }
    if (hit) pushEvent(run, "hit");
  } else {
    const pellets = weapon.pellets || 1;
    for (let i = 0; i < pellets; i += 1) {
      const a =
        player.face +
        (pellets > 1
          ? (i / (pellets - 1) - 0.5) * weapon.spread * 2
          : (nextRandom(run) - 0.5) * weapon.spread * 2);
      run.shots.push({
        id: run.nextId++,
        x: player.x + Math.cos(a) * 16,
        y: player.y + Math.sin(a) * 16,
        vx: Math.cos(a) * weapon.speed,
        vy: Math.sin(a) * weapon.speed,
        dmg: weapon.dmg,
        pierce: weapon.pierce,
        owner: player.id,
        life: 1.1,
        hits: [],
        c: weapon.color,
        kb: weapon.kb,
        dead: false,
      });
    }
    ring(run, player.x + Math.cos(player.face) * 20, player.y + Math.sin(player.face) * 20, "#fde68a", 1, 7, 0.12, 2);
    pushEvent(run, "shot");
    if (!run.cheats.ammo) {
      player.ammo -= 1;
      if (player.ammo <= 0) {
        player.weapon = "bat";
        player.ammo = 0;
        pushEvent(run, "click");
      }
    }
  }
}

function pickupItem(run: RunState, player: PlayerState, item: ItemState): void {
  if (item.type === "weapon" && item.wkey) {
    player.weapon = item.wkey;
    player.ammo = WEAPONS[item.wkey].ammo;
    ring(run, player.x, player.y, WEAPONS[item.wkey].color, 6, 26, 0.4, 2.5);
  } else if (item.type === "medkit") {
    player.hp = Math.min(player.maxHp, player.hp + 30);
    pop(run, player.x, player.y - 18, "+30", "#4ade80", 12);
  } else if (item.type === "ammo") {
    const weapon = WEAPONS[player.weapon];
    if (weapon.kind === "gun") {
      player.ammo = Math.min(Math.round(weapon.ammo * 1.5), player.ammo + Math.ceil(weapon.ammo * 0.5));
      pop(run, player.x, player.y - 18, "+AMMO", "#fbbf24", 10);
    } else {
      const value = Math.round(15 * player.stats.scoreMul);
      run.score += value;
      pop(run, player.x, player.y - 18, `+${value}`, "#fbbf24", 10);
    }
  } else if (item.type === "gem") {
    const value = Math.round(40 * player.stats.scoreMul);
    run.score += value;
    pop(run, player.x, player.y - 18, `+${value}`, "#22d3ee", 11);
  } else if (item.type === "nuke") {
    explode(run, item.x, item.y, 140, 9999, player);
    ring(run, item.x, item.y, "#ef4444", 20, 240, 0.6, 6, true);
    run.shake = 0.5;
    pushEvent(run, "boss");
  } else if (item.type === "shield") {
    player.shield = Math.min(4, player.shield + 2);
    pop(run, player.x, player.y - 18, "SHIELD", "#38bdf8", 10);
  } else if (item.type === "coffee") {
    player.coffee = 6;
    pop(run, player.x, player.y - 18, "SPEED!", "#a16207", 10);
  }
  pushEvent(run, "pick");
}

/* ------------------------------ world physics ---------------------------- */

export interface WorldEntity {
  x: number;
  y: number;
  r: number;
}

export function collideWorld(entity: WorldEntity, open: readonly number[]): void {
  const c0 = clamp(Math.floor((entity.x - entity.r) / CELL), 0, COLS - 1);
  const c1 = clamp(Math.floor((entity.x + entity.r) / CELL), 0, COLS - 1);
  const r0 = clamp(Math.floor((entity.y - entity.r) / CELL), 0, ROWS - 1);
  const r1 = clamp(Math.floor((entity.y + entity.r) / CELL), 0, ROWS - 1);
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      if (open[r * COLS + c]) continue;
      const rx = c * CELL + 3;
      const ry = r * CELL + 3;
      const rw = CELL - 6;
      const nx = clamp(entity.x, rx, rx + rw);
      const ny = clamp(entity.y, ry, ry + rw);
      const dx = entity.x - nx;
      const dy = entity.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 >= entity.r * entity.r) continue;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        entity.x = nx + (dx / d) * entity.r;
        entity.y = ny + (dy / d) * entity.r;
      } else {
        const left = entity.x - rx;
        const right = rx + rw - entity.x;
        const top = entity.y - ry;
        const bottom = ry + rw - entity.y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) entity.x = rx - entity.r;
        else if (m === right) entity.x = rx + rw + entity.r;
        else if (m === top) entity.y = ry - entity.r;
        else entity.y = ry + rw + entity.r;
      }
    }
  }
  entity.x = clamp(entity.x, entity.r + 2, W - entity.r - 2);
  entity.y = clamp(entity.y, entity.r + 2, H - entity.r - 2);
}

export function los(open: readonly number[], ax: number, ay: number, bx: number, by: number): boolean {
  const d = hyp(bx - ax, by - ay);
  const steps = Math.ceil(d / 10);
  for (let i = 1; i < steps; i += 1) {
    const x = ax + ((bx - ax) * i) / steps;
    const y = ay + ((by - ay) * i) / steps;
    const c = clamp(Math.floor(x / CELL), 0, COLS - 1);
    const r = clamp(Math.floor(y / CELL), 0, ROWS - 1);
    if (!open[r * COLS + c]) return false;
  }
  return true;
}

function buildField(run: RunState): void {
  const field = new Array<number>(COLS * ROWS).fill(-1);
  const q: number[] = [];
  for (const player of run.players) {
    if (!player.alive) continue;
    const c = clamp(Math.floor(player.x / CELL), 0, COLS - 1);
    const r = clamp(Math.floor(player.y / CELL), 0, ROWS - 1);
    const i = r * COLS + c;
    if ((field[i] ?? -1) < 0) {
      field[i] = 0;
      q.push(i);
    }
  }
  for (let h = 0; h < q.length; h += 1) {
    const i = q[h] ?? 0;
    const c = i % COLS;
    const r = (i / COLS) | 0;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (run.open[ni] && (field[ni] ?? -1) < 0) {
        field[ni] = (field[i] ?? 0) + 1;
        q.push(ni);
      }
    }
  }
  run.field = field;
}

function steer(run: RunState, zombie: ZombieState, target: { x: number; y: number }): { x: number; y: number } {
  const dx = target.x - zombie.x;
  const dy = target.y - zombie.y;
  const d = hyp(dx, dy) || 1;
  if (los(run.open, zombie.x, zombie.y, target.x, target.y)) return { x: dx / d, y: dy / d };
  const c = clamp(Math.floor(zombie.x / CELL), 0, COLS - 1);
  const r = clamp(Math.floor(zombie.y / CELL), 0, ROWS - 1);
  let bestD = run.field[r * COLS + c] ?? -1;
  let bc = c;
  let br = r;
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const nc = c + dc;
    const nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
    const ni = nr * COLS + nc;
    const value = run.field[ni] ?? -1;
    if (run.open[ni] && value >= 0 && (bestD < 0 || value < bestD)) {
      bestD = value;
      bc = nc;
      br = nr;
    }
  }
  const tx = bc * CELL + CELL / 2;
  const ty = br * CELL + CELL / 2;
  const td = hyp(tx - zombie.x, ty - zombie.y) || 1;
  return { x: (tx - zombie.x) / td, y: (ty - zombie.y) / td };
}

/* ------------------------------- simulation ------------------------------ */

function updatePlayers(run: RunState, dt: number): void {
  for (const player of run.players) {
    if (!player.alive) continue;
    player.cd = Math.max(0, player.cd - dt);
    player.dashCd = Math.max(0, player.dashCd - dt);
    player.inv = Math.max(0, player.inv - dt);
    player.swingT = Math.max(0, player.swingT - dt);
    player.coffee = Math.max(0, player.coffee - dt);
    if (player.stats.regen > 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + player.stats.regen * dt);
    }
    if (run.freezeP > 0) continue;
    const input = player.input;
    let mx = clamp(input.mx, -1, 1);
    let my = clamp(input.my, -1, 1);
    const ml = hyp(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }
    if (player.dashT > 0) {
      player.dashT -= dt;
      const ds = PLAYER_BASE.spd * player.stats.spdMul * 3.2 * dt;
      player.x += player.dashDx * ds;
      player.y += player.dashDy * ds;
      ring(run, player.x, player.y, PLAYER_PALETTES[player.color]?.body ?? "#3b82f6", 2, 10, 0.22, 1.5);
    } else if (ml > 0.01) {
      const sp = PLAYER_BASE.spd * player.stats.spdMul * (player.coffee > 0 ? 1.35 : 1);
      player.x += mx * sp * dt;
      player.y += my * sp * dt;
    }
    collideWorld(player, run.open);
    if (input.aimMode === "mouse" && input.aim !== null && Number.isFinite(input.aim)) {
      player.face = input.aim;
    } else if (ml > 0.01) {
      player.face = Math.atan2(my, mx);
    }
    if (input.atk && player.cd <= 0) doAttack(run, player);
  }
}

function updateZombies(run: RunState, dt: number): void {
  const frozen = run.freezeZ > 0 || run.cheats.freeze;
  for (const zombie of run.zombies) {
    if (zombie.dead || frozen) continue;
    zombie.hitT = Math.max(0, zombie.hitT - dt);
    zombie.orbitCd -= dt;
    zombie.atkCd -= dt;
    zombie.stun -= dt;
    if (zombie.burnT > 0) {
      zombie.burnT -= dt;
      zombie.hp -= zombie.burnDps * dt;
      if (zombie.hp <= 0) {
        killZombie(run, zombie, playerById(run, zombie.lastHit));
        continue;
      }
    }
    if (zombie.slowT > 0) zombie.slowT -= dt;
    if (Math.abs(zombie.kx) > 1 || Math.abs(zombie.ky) > 1) {
      zombie.x += zombie.kx * dt;
      zombie.y += zombie.ky * dt;
      const f = Math.exp(-dt * 9);
      zombie.kx *= f;
      zombie.ky *= f;
      collideWorld(zombie, run.open);
    }
    if (zombie.stun > 0) continue;
    const target = nearestAlivePlayer(run, zombie.x, zombie.y);
    if (!target) continue;
    const d = hyp(target.x - zombie.x, target.y - zombie.y);
    const slowMul = zombie.slowT > 0 ? 1 - zombie.slowPct : 1;
    if (zombie.st === "rise") {
      zombie.t += dt;
      if (zombie.t >= 0.5) {
        zombie.st = "chase";
        zombie.t = 0;
      }
    } else if (zombie.st === "chase") {
      if (zombie.type === "boss") {
        zombie.stompCd -= dt;
        zombie.chargeCd -= dt;
        zombie.summonCd -= dt;
        if (zombie.stompCd <= 0 && d < 170) {
          zombie.st = "stompTele";
          zombie.t = 0;
          zombie.stompCd = 8 + nextRandom(run) * 3;
          continue;
        }
        if (zombie.chargeCd <= 0 && d > 120) {
          zombie.st = "chargeTele";
          zombie.t = 0;
          zombie.dir = Math.atan2(target.y - zombie.y, target.x - zombie.x);
          zombie.chargeCd = 11 + nextRandom(run) * 4;
          continue;
        }
        if (zombie.summonCd <= 0 && run.zombies.length < 16) {
          zombie.summonCd = 9;
          spawnZombie(run, "walker", false, zombie.x - 30, zombie.y);
          spawnZombie(run, "walker", false, zombie.x + 30, zombie.y);
          ring(run, zombie.x, zombie.y, "#a78bfa", 10, 60, 0.5, 3);
          pushEvent(run, "boss");
        }
      }
      if (d < zombie.r + target.r + 13 && zombie.atkCd <= 0) {
        zombie.st = "windup";
        zombie.t = 0;
        zombie.dir = Math.atan2(target.y - zombie.y, target.x - zombie.x);
        continue;
      }
      const dir = steer(run, zombie, target);
      zombie.x += dir.x * zombie.spd * slowMul * dt;
      zombie.y += dir.y * zombie.spd * slowMul * dt;
      zombie.dir = Math.atan2(dir.y, dir.x);
      collideWorld(zombie, run.open);
      for (const player of run.players) {
        if (!player.alive) continue;
        const pd = hyp(zombie.x - player.x, zombie.y - player.y);
        const min = zombie.r + player.r;
        if (pd < min && pd > 0.01) {
          zombie.x = player.x + ((zombie.x - player.x) / pd) * min;
          zombie.y = player.y + ((zombie.y - player.y) / pd) * min;
          collideWorld(zombie, run.open);
        }
      }
    } else if (zombie.st === "windup") {
      zombie.t += dt;
      if (zombie.t >= ZTYPES[zombie.type].windup) {
        zombie.st = "strike";
        zombie.t = 0;
        zombie.didHit = false;
      }
    } else if (zombie.st === "strike") {
      zombie.t += dt;
      const ls = (zombie.type === "boss" ? 340 : 280) * dt;
      zombie.x += Math.cos(zombie.dir) * ls;
      zombie.y += Math.sin(zombie.dir) * ls;
      collideWorld(zombie, run.open);
      if (!zombie.didHit && zombie.t >= 0.05) {
        for (const player of run.players) {
          if (!player.alive) continue;
          if (hyp(player.x - zombie.x, player.y - zombie.y) < zombie.r + player.r + 7) {
            damagePlayer(run, player, zombie.dmg, zombie.x, zombie.y, 26);
            if (player.stats.thorns > 0 && !zombie.dead) {
              const td = hyp(zombie.x - player.x, zombie.y - player.y) || 1;
              hitZombie(run, zombie, player.stats.thorns, (zombie.x - player.x) / td, (zombie.y - player.y) / td, 80, player, {
                canCrit: false,
                proc: false,
              });
            }
          }
        }
        zombie.didHit = true;
      }
      if (zombie.t >= 0.14) {
        zombie.st = "recover";
        zombie.t = 0;
        zombie.atkCd = 0.9;
      }
    } else if (zombie.st === "recover") {
      zombie.t += dt;
      if (zombie.t >= 0.55) {
        zombie.st = "chase";
        zombie.t = 0;
      }
    } else if (zombie.st === "stompTele") {
      zombie.t += dt;
      if (zombie.t >= 0.8) {
        for (const player of run.players) {
          if (player.alive && hyp(player.x - zombie.x, player.y - zombie.y) < 95 + player.r) {
            damagePlayer(run, player, 25, zombie.x, zombie.y, 70);
          }
        }
        ring(run, zombie.x, zombie.y, "#ef4444", 20, 95, 0.35, 5, true);
        run.shake = 0.4;
        pushEvent(run, "boss");
        zombie.st = "recover";
        zombie.t = 0;
      }
    } else if (zombie.st === "chargeTele") {
      zombie.t += dt;
      if (zombie.t >= 0.6) {
        zombie.st = "charge";
        zombie.t = 0;
        zombie.chargeHit = false;
      }
    } else if (zombie.st === "charge") {
      zombie.t += dt;
      const ox = zombie.x;
      const oy = zombie.y;
      zombie.x += Math.cos(zombie.dir) * 330 * dt;
      zombie.y += Math.sin(zombie.dir) * 330 * dt;
      collideWorld(zombie, run.open);
      if (!zombie.chargeHit) {
        for (const player of run.players) {
          if (player.alive && hyp(player.x - zombie.x, player.y - zombie.y) < zombie.r + player.r + 4) {
            damagePlayer(run, player, 20, zombie.x, zombie.y, 50);
            zombie.chargeHit = true;
          }
        }
      }
      if (zombie.t >= 0.55 || hyp(zombie.x - ox, zombie.y - oy) < 330 * dt * 0.3) {
        zombie.st = "recover";
        zombie.t = 0;
        run.shake = Math.max(run.shake, 0.15);
      }
    }
  }
  /* separation so zombies do not stack */
  for (let i = 0; i < run.zombies.length; i += 1) {
    const a = run.zombies[i];
    if (!a || a.dead) continue;
    for (let j = i + 1; j < run.zombies.length; j += 1) {
      const b = run.zombies[j];
      if (!b || b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        collideWorld(a, run.open);
        collideWorld(b, run.open);
      }
    }
  }
}

function updateOrbits(run: RunState): void {
  for (const player of run.players) {
    if (!player.alive || player.stats.orbits <= 0) continue;
    const n = player.stats.orbits;
    for (let i = 0; i < n; i += 1) {
      const a = run.time * 3.2 + (i * TAU) / n;
      const bx = player.x + Math.cos(a) * 34;
      const by = player.y + Math.sin(a) * 34;
      for (const zombie of run.zombies) {
        if (zombie.dead || zombie.orbitCd > 0) continue;
        if (hyp(zombie.x - bx, zombie.y - by) < zombie.r + 8) {
          zombie.orbitCd = 0.4;
          const d = hyp(zombie.x - player.x, zombie.y - player.y) || 1;
          hitZombie(run, zombie, 10, (zombie.x - player.x) / d, (zombie.y - player.y) / d, 90, player, {
            canCrit: false,
            proc: false,
          });
        }
      }
    }
  }
}

function updateShots(run: RunState, dt: number): void {
  for (const shot of run.shots) {
    if (shot.dead) continue;
    shot.life -= dt;
    if (shot.life <= 0) {
      shot.dead = true;
      continue;
    }
    for (let step = 0; step < 2 && !shot.dead; step += 1) {
      shot.x += (shot.vx * dt) / 2;
      shot.y += (shot.vy * dt) / 2;
      if (shot.x < 4 || shot.x > W - 4 || shot.y < 4 || shot.y > H - 4) {
        shot.dead = true;
        break;
      }
      const c = clamp(Math.floor(shot.x / CELL), 0, COLS - 1);
      const r = clamp(Math.floor(shot.y / CELL), 0, ROWS - 1);
      if (!run.open[r * COLS + c]) {
        shot.dead = true;
        ring(run, shot.x, shot.y, "#d6d3d1", 1, 6, 0.15, 1.5);
        break;
      }
      for (const zombie of run.zombies) {
        if (zombie.dead || shot.hits.includes(zombie.id)) continue;
        if (hyp(zombie.x - shot.x, zombie.y - shot.y) < zombie.r + 4) {
          shot.hits.push(zombie.id);
          const vd = hyp(shot.vx, shot.vy) || 1;
          hitZombie(run, zombie, shot.dmg, shot.vx / vd, shot.vy / vd, shot.kb, playerById(run, shot.owner), {
            canCrit: true,
          });
          if (shot.pierce > 0) shot.pierce -= 1;
          else shot.dead = true;
          break;
        }
      }
    }
  }
  run.shots = run.shots.filter((shot) => !shot.dead);
}

function updateItems(run: RunState, dt: number): void {
  for (const item of run.items) {
    item.t += dt;
    if (item.t > 22) {
      item.dead = true;
      continue;
    }
    for (const player of run.players) {
      if (!player.alive) continue;
      const d = hyp(player.x - item.x, player.y - item.y);
      if (d < player.stats.pickup && d > player.r + 11) {
        const pull = 260 * dt * (1.3 - d / player.stats.pickup);
        item.x += ((player.x - item.x) / d) * pull;
        item.y += ((player.y - item.y) / d) * pull;
      }
      if (d < player.r + 11) {
        pickupItem(run, player, item);
        item.dead = true;
        break;
      }
    }
  }
  run.items = run.items.filter((item) => !item.dead);
}

/* ------------------------------- draft flow ------------------------------ */

function applySkill(run: RunState, player: PlayerState, id: SkillId): void {
  player.skills[id] = (player.skills[id] ?? 0) + 1;
  player.stats = computeStats(player.skills);
  player.maxHp = player.stats.maxHp;
  if (id === "vital") player.hp = Math.min(player.maxHp, player.hp + 20);
  const def = SKILL_BY_ID[id];
  pop(run, player.x, player.y - 26, def.name, RARITY[def.rarity].c, 10);
}

export function openDraft(run: RunState, nextAction: DraftNextAction): void {
  run.phase = "draft";
  run.draft = {
    options: pickDraft(() => nextRandom(run)),
    picks: {},
    timer: 25,
    nextAction,
  };
  pushEvent(run, "wave");
}

/** Applies every seat's pick, then starts the next wave or requests the next level. */
export function completeDraft(run: RunState): void {
  const draft = run.draft;
  if (!draft) return;
  for (const player of run.players) {
    const id = draft.picks[player.owner];
    if (!id) continue;
    applySkill(run, player, id);
  }
  const action = draft.nextAction;
  run.draft = null;
  if (action.type === "nextLevel") {
    run.pendingLevel = action.levelNum;
    run.phase = "fight";
  } else {
    beginWave(run, run.waveIndex + 1);
  }
}

/** Picks one drafted skill (used by the UI). */
export function pickDraftOption(run: RunState, id: SkillId): boolean {
  if (run.phase !== "draft" || !run.draft) return false;
  const player = run.players[0];
  if (!player) return false;
  if (!run.draft.options.includes(id) || run.draft.picks[player.owner] !== undefined) return false;
  run.draft.picks[player.owner] = id;
  completeDraft(run);
  return true;
}

export function endRun(run: RunState, win: boolean, reason: string): void {
  run.phase = "over";
  const skills = run.players.reduce(
    (sum, player) => sum + Object.values(player.skills).reduce((a, b) => a + (b ?? 0), 0),
    0,
  );
  run.over = {
    win,
    reason,
    score: run.score,
    kills: run.kills,
    levelNum: run.levelNum,
    skills,
    cheated: run.cheated,
  };
  run.banner = null;
  pushEvent(run, win ? "win" : "lose");
}

/* ------------------------------- main step ------------------------------- */

/** Advances the run one tick. Mutates `run` (plain data) for cheap 60 Hz steps. */
export function stepRun(run: RunState, dtReal: number, input: InputState = NO_INPUT): void {
  if (run.phase === "over") return;
  const dt = clamp(dtReal, 0, 0.05) * (run.cheats.slowmo ? 0.5 : 1);
  if (dt <= 0) return;
  run.time += dt;
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt);
  if (run.banner) {
    run.banner.t -= dt;
    if (run.banner.t <= 0) run.banner = null;
  }
  ageFx(run, dt);
  if (run.phase === "draft") {
    if (run.draft) {
      run.draft.timer -= dt;
      if (run.draft.timer <= 0) {
        for (const player of run.players) {
          if (run.draft.picks[player.owner] === undefined) {
            const options = run.draft.options;
            run.draft.picks[player.owner] = options[Math.floor(nextRandom(run) * options.length)] ?? "power";
          }
        }
        completeDraft(run);
      }
    }
    return;
  }
  if (run.phase !== "fight" || run.pendingLevel !== null) return;
  const me = run.players[0];
  if (me) me.input = input;
  run.waveT += dt;
  run.freezeP = Math.max(0, run.freezeP - dt);
  run.freezeZ = Math.max(0, run.freezeZ - dt);
  while (run.spawnQueue.length && (run.spawnQueue[0]?.at ?? 0) <= run.waveT) {
    const spawn = run.spawnQueue.shift();
    if (spawn) spawnZombie(run, spawn.type, spawn.elite);
  }
  run.fieldT -= dt;
  if (run.fieldT <= 0) {
    buildField(run);
    run.fieldT = 0.3;
  }
  updatePlayers(run, dt);
  updateZombies(run, dt);
  if (run.phase !== "fight") return;
  updateOrbits(run);
  updateShots(run, dt);
  updateItems(run, dt);
  run.zombies = run.zombies.filter((zombie) => !zombie.dead);
  if (!run.zombies.length && !run.spawnQueue.length) {
    run.score += 100;
    const lastWave = run.waveIndex >= run.levelDef.waves.length - 1;
    if (!lastWave) {
      openDraft(run, { type: "nextWave" });
    } else {
      run.clearedLevel = run.levelNum;
      openDraft(run, { type: "nextLevel", levelNum: run.levelNum + 1 });
    }
  }
}

/* --------------------------------- cheats -------------------------------- */

export type CheatKey = keyof CheatFlags;
export type CheatAction = "heal" | "score" | "skip" | "boss" | "weapon" | "skill" | "reroll";

export function markCheated(run: RunState): void {
  if (!run.cheated) {
    run.cheated = true;
    pushEvent(run, "click");
  }
}

export function toggleCheat(run: RunState, key: CheatKey): boolean {
  if (run.phase === "over") return run.cheats[key];
  run.cheats[key] = !run.cheats[key];
  if (run.cheats[key]) markCheated(run);
  return run.cheats[key];
}

/**
 * Applies one cheat action. Returns true when the action ran; the scene keeps
 * the "level jump" navigation cheat separate because it starts a new run.
 */
export function cheatAction(run: RunState, action: CheatAction): boolean {
  if (run.phase === "over") return false;
  markCheated(run);
  const me = run.players[0] ?? null;
  if (action === "heal") {
    for (const player of run.players) if (player.alive) player.hp = player.maxHp;
    return true;
  }
  if (action === "score") {
    run.score += 500;
    return true;
  }
  if (action === "skip") {
    if (run.phase !== "fight") return false;
    run.spawnQueue.length = 0;
    for (const zombie of run.zombies.slice()) killZombie(run, zombie, me);
    return true;
  }
  if (action === "boss") {
    if (run.phase !== "fight") return false;
    if (run.bossId !== null) return false;
    spawnZombie(run, "boss", false);
    return true;
  }
  if (action === "weapon") {
    if (!me) return false;
    const index = (WEAPON_KEYS.indexOf(me.weapon) + 1) % WEAPON_KEYS.length;
    me.weapon = WEAPON_KEYS[index] ?? "bat";
    me.ammo = WEAPONS[me.weapon].ammo;
    return true;
  }
  if (action === "skill") {
    if (!me) return false;
    const skill = SKILLS[Math.floor(nextRandom(run) * SKILLS.length)] ?? SKILLS[0]!;
    applySkill(run, me, skill.id);
    return true;
  }
  if (action === "reroll") {
    const arena = generateLevel(Math.floor(nextRandom(run) * 0xffffffff) >>> 0);
    run.open = arena.open;
    run.blocked = arena.blocked;
    run.field = [];
    run.fieldT = 0;
    for (const player of run.players) collideWorld(player, run.open);
    for (const zombie of run.zombies) collideWorld(zombie, run.open);
    return true;
  }
  return false;
}

/* ---------------------------------- hint --------------------------------- */

/** Contextual hint for the current run (shown by the Hint control). */
export function hintLine(run: RunState): string {
  if (run.phase === "over") {
    return run.over?.win ? "Run complete. Start the next one." : "You fell. Restart and try a different draft.";
  }
  if (run.phase === "draft" && run.draft) {
    const me = run.players[0];
    if (me && me.hp < me.maxHp * 0.45) return "Low HP: grab Vitality or Adrenaline from the draft.";
    if (me && (me.skills.power ?? 0) === 0) return "Brutal Swings stacks damage - a safe first pick.";
    return "Stack one skill line: burn + frost + corpse bombs clear waves fastest.";
  }
  const me = run.players[0];
  if (!me) return "";
  const boss = run.bossId !== null ? run.zombies.find((zombie) => zombie.id === run.bossId) : null;
  if (boss) return "Boss: sidestep the stomp ring and dash out of the charge lane.";
  if (me.hp <= me.maxHp * 0.3) return "Critical HP: kite the horde, grab a medkit, or dash to safety.";
  if (run.zombies.some((zombie) => zombie.st === "windup")) return "A zombie is winding up - step back or dash before it strikes.";
  if (!run.zombies.length && run.spawnQueue.length) return "Wave incoming: keep moving and hold attack to auto-aim.";
  if (run.items.length) return "Loot on the floor: walk over weapons and medkits to pick them up.";
  return "Clear the wave, then draft a skill. Every skill stacks.";
}
