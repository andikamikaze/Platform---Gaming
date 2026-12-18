/*
 * Pure Tank Combat rules, ballistics, wave building and bot AI, ported from
 * Gaming/tank-combat.js. No Phaser, no DOM: the Phaser scene, the play
 * session, the campaign validator and the unit tests share this file.
 *
 * Side-view artillery duel in real time: the player drives freely, aims the
 * barrel and fires on a reload timer while every enemy tank reloads and fires
 * on its own clock. Shells fly and collide live, so moving can dodge them.
 * Levels 1-100 are handcrafted; 101+ is the deterministic endless generator.
 */

export const VIEW_W = 640;
export const VIEW_H = 400;
export const WORLD_W = 1400;
export const GROUND = 330;
export const GRAV = 240;
export const AIM_MIN = 0.12;
export const AIM_MAX = 1.45;
/** Barrel pivot height above the ground line. */
export const BARREL_Y = GROUND - 34;
/** Player and enemy drive zones on the world axis. */
export const ZONE: readonly [readonly [number, number], readonly [number, number]] = [
  [70, 560],
  [840, 1330],
];
export const START_X: readonly [number, number] = [200, 1200];
export const P_HP = 2.6;
export const P_DMG = 2.4;
export const E_HP = 0.4;
export const E_DMG = 0.8;
export const CAMPAIGN_TOTAL = 100;

export type RandomFn = () => number;

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

/* --------------------------------- tanks --------------------------------- */

export type TankKey = "light" | "medium" | "mortar" | "mbt" | "rocket" | "artillery" | "bunker";

export interface TankSpec {
  label: string;
  hp: number;
  armor: number;
  /** Drive speed in world px/s (0 for the bunker). */
  speed: number;
  dmg: number;
  /** Max effective range. */
  rng: number;
  /** Muzzle velocity. */
  vs: number;
  /** Gravity multiplier. */
  g: number;
  salvo: number;
  /** Seconds between shots. */
  rate: number;
  score: number;
  col: string;
  trait: string;
  boss?: boolean;
}

export const TANKS: Record<TankKey, TankSpec> = {
  light: {
    label: "Light Tank",
    hp: 70,
    armor: 2,
    speed: 150,
    dmg: 14,
    rng: 560,
    vs: 430,
    g: 1,
    salvo: 1,
    rate: 0.85,
    score: 100,
    col: "#fbbf24",
    trait: "Nimble scout, fast reload",
  },
  medium: {
    label: "Medium Tank",
    hp: 100,
    armor: 4,
    speed: 110,
    dmg: 20,
    rng: 600,
    vs: 415,
    g: 1,
    salvo: 1,
    rate: 1,
    score: 150,
    col: "#a3e635",
    trait: "All-rounder",
  },
  mortar: {
    label: "Mortar",
    hp: 65,
    armor: 2,
    speed: 85,
    dmg: 38,
    rng: 380,
    vs: 380,
    g: 1.5,
    salvo: 1,
    rate: 1.5,
    score: 200,
    col: "#f97316",
    trait: "Huge damage, high arc, short range",
  },
  mbt: {
    label: "Main Battle Tank",
    hp: 140,
    armor: 8,
    speed: 80,
    dmg: 28,
    rng: 640,
    vs: 440,
    g: 1,
    salvo: 1,
    rate: 1.15,
    score: 250,
    col: "#f87171",
    trait: "Thick steel, steady damage",
  },
  rocket: {
    label: "Rocket Launcher",
    hp: 75,
    armor: 3,
    speed: 100,
    dmg: 15,
    rng: 720,
    vs: 400,
    g: 0.5,
    salvo: 2,
    rate: 1.35,
    score: 250,
    col: "#c084fc",
    trait: "Two-rocket salvo, flat trajectory",
  },
  artillery: {
    label: "Artillery",
    hp: 80,
    armor: 3,
    speed: 60,
    dmg: 48,
    rng: 760,
    vs: 480,
    g: 0.55,
    salvo: 1,
    rate: 1.8,
    score: 300,
    col: "#38bdf8",
    trait: "Long range, brutal damage, slow",
  },
  bunker: {
    label: "Command Bunker",
    hp: 300,
    armor: 6,
    speed: 0,
    dmg: 26,
    rng: 1300,
    vs: 560,
    g: 1,
    salvo: 1,
    rate: 2.4,
    score: 600,
    col: "#94a3b8",
    trait: "Campaign boss",
    boss: true,
  },
};

export const PICKABLE: readonly TankKey[] = ["light", "medium", "mortar", "mbt", "rocket", "artillery"];
export const ALL_FOES: readonly TankKey[] = ["light", "medium", "mortar", "mbt", "rocket", "artillery"];
/** Early endless waves draw from smaller pools, exactly like the legacy game. */
export const POOLS: Readonly<Record<number, readonly TankKey[]>> = {
  1: ["light"],
  2: ["light", "medium"],
  3: ["light", "medium", "mortar"],
  4: ["medium", "mortar", "mbt"],
  5: ["medium", "mbt", "rocket"],
};

/* --------------------------------- levels -------------------------------- */

export interface EnemyMixEntry {
  t: TankKey;
  elite: 0 | 1;
}

export interface LevelMods {
  hp: number;
  dmg: number;
  ehp: number;
  edmg: number;
}

export interface TankCombatLevel {
  id: number;
  name: string;
  /** Scenery seed: drives the deterministic backdrop art. */
  terrain: number;
  target: "eliminate";
  mods: Partial<LevelMods>;
  /** Enemy composition for handcrafted levels; null for endless waves. */
  mix: readonly EnemyMixEntry[] | null;
  endless?: boolean;
}

/** The level fields buildEnemies needs, independent of campaign bookkeeping. */
export interface EnemyPlan {
  mix: readonly EnemyMixEntry[] | null;
  mods: Partial<LevelMods>;
  terrain: number;
  endless: boolean;
}

export interface EnemyState {
  id: number;
  type: TankKey;
  x: number;
  hp: number;
  maxHp: number;
  dmg: number;
  elite: boolean;
  aim: number;
  /** Seconds until this enemy can fire again. */
  cd: number;
}

export interface WaveInfo {
  need: number;
  margin: number;
  boss: boolean;
  bonus?: number;
}

export function modVal(mods: Partial<LevelMods> | null | undefined, key: keyof LevelMods): number {
  const v = mods ? mods[key] : undefined;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v / 100 : 1;
}

export function playerStats(
  veh: TankKey,
  n: number,
  mods: Partial<LevelMods> | null,
): { hp: number; dmg: number } {
  const s = TANKS[veh];
  const hpScale = Math.min(1.9, 1 + (n - 1) * 0.05) * modVal(mods, "hp");
  const dmgScale = Math.min(2.2, 1 + (n - 1) * 0.06) * modVal(mods, "dmg");
  return { hp: Math.round(s.hp * P_HP * hpScale), dmg: s.dmg * P_DMG * dmgScale };
}

/* ------------------------------ seeded RNG ------------------------------- */

/** mulberry32, the same algorithm the legacy game uses. Never Math.random. */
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

/* ------------------------------- ballistics ------------------------------ */

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
}

export interface SimTarget {
  x: number;
  y: number;
  r: number;
  idx: number;
}

export interface SimImpact {
  kind: "hit" | "dirt" | "out";
  idx: number;
  x: number;
  y: number;
  dur: number;
}

export interface Solution {
  x: number;
  aim: number;
}

export function aimClamp(a: number): number {
  return clamp(Number.isFinite(a) ? a : 0.6, AIM_MIN, AIM_MAX);
}

/** Armor damage formula from the legacy game: always at least 1. */
export function effDamage(dmg: number, armor: number): number {
  const d = Number.isFinite(dmg) ? dmg : 0;
  if (d <= 0) return 0;
  return Math.max(1, Math.round((d * 10) / (10 + Math.max(0, Number.isFinite(armor) ? armor : 0))));
}

export function barrelLen(veh: TankKey): number {
  return veh === "artillery" ? 34 : veh === "mortar" ? 16 : 26;
}

export function minRange(veh: TankKey): number {
  const s = TANKS[veh];
  return (s.vs * s.vs * Math.sin(2 * AIM_MIN)) / (GRAV * s.g);
}

/** Effective firing band [min, max] for a tank. */
export function bandOf(veh: TankKey): readonly [number, number] {
  return [Math.max(220, minRange(veh) * 1.12), TANKS[veh].rng * 0.9];
}

export function makeProjs(x: number, aim: number, face: number, veh: TankKey): Projectile[] {
  const s = TANKS[veh];
  const len = barrelLen(veh);
  const bx = x + face * Math.cos(aim) * len;
  const by = BARREL_Y - Math.sin(aim) * len;
  const angles = s.salvo >= 2 ? [aim - 0.045, aim + 0.045] : [aim];
  return angles.map((a) => ({
    x: bx + face * Math.cos(a) * 8,
    y: by - Math.sin(a) * 8,
    vx: face * Math.cos(a) * s.vs,
    vy: -Math.sin(a) * s.vs,
    g: s.g,
  }));
}

/** Projectile position at time t (legacy closed-form approximation). */
export function shotPos(p: Projectile, t: number): { x: number; y: number } {
  return {
    x: p.x + p.vx * t,
    y: p.y + p.vy * t + 0.5 * GRAV * p.g * t * (t + 1 / 120),
  };
}

export function solveAngle(dx: number, h: number, v: number, gE: number): readonly [number, number] | null {
  if (dx < 24) return null;
  const disc = v ** 4 - gE * (gE * dx * dx + 2 * h * v * v);
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  return [Math.atan((v * v - sq) / (gE * dx)), Math.atan((v * v + sq) / (gE * dx))];
}

export function solveIter(
  x: number,
  face: number,
  veh: TankKey,
  tx: number,
  ty: number,
): readonly [number, number] | null {
  const s = TANKS[veh];
  const v = s.vs;
  const gE = GRAV * s.g;
  const len = barrelLen(veh);
  let dx = (tx - x) * face;
  let h = BARREL_Y - ty;
  let out: readonly [number, number] | null = null;
  for (let i = 0; i < 4; i += 1) {
    const r = solveAngle(dx, h, v, gE);
    if (!r) return null;
    out = r;
    const bx = x + face * Math.cos(r[0]) * len;
    const by = BARREL_Y - Math.sin(r[0]) * len;
    dx = (tx - bx) * face;
    h = by - ty;
  }
  return out;
}

export function simulateShot(p: Projectile, targets: readonly SimTarget[]): SimImpact {
  const dt = 1 / 120;
  const gE = GRAV * (p.g || 1);
  let x = p.x;
  let y = p.y;
  let vy = p.vy;
  let t = 0;
  while (t < 8) {
    x += p.vx * dt;
    vy += gE * dt;
    y += vy * dt;
    t += dt;
    for (const tg of targets) {
      const dx = x - tg.x;
      const dy = y - tg.y;
      const rr = tg.r + 4;
      if (dx * dx + dy * dy < rr * rr) return { kind: "hit", idx: tg.idx, x, y, dur: t };
    }
    if (y > GROUND - 2) return { kind: "dirt", idx: -1, x, y: GROUND - 4, dur: t };
    if (x < -40 || x > WORLD_W + 40) return { kind: "out", idx: -1, x, y, dur: t };
  }
  return { kind: "out", idx: -1, x, y, dur: t };
}

/**
 * Finds a tank position and aim angle that actually hit the target from the
 * given zone. This is the legacy fairness guarantee: every enemy is reachable.
 */
export function findSolution(
  face: number,
  veh: TankKey,
  tx: number,
  ty: number,
  tr: number,
  zone: readonly [number, number],
): Solution | null {
  const s = TANKS[veh];
  const z0 = zone[0];
  const z1 = zone[1];
  const near = face > 0 ? z1 : z0;
  const far = face > 0 ? z0 : z1;
  const cands = [clamp(tx - face * s.rng * 0.72, z0, z1), near, (z0 + z1) / 2, far];
  const seen = new Set<number>();
  for (const cx of cands) {
    const x = Math.round(cx * 10) / 10;
    if (seen.has(x)) continue;
    seen.add(x);
    const r = solveIter(x, face, veh, tx, ty);
    if (!r) continue;
    for (const a of r) {
      if (a < AIM_MIN || a > AIM_MAX) continue;
      for (const da of [0, 0.012, -0.012, 0.025, -0.025]) {
        const aa = aimClamp(a + da);
        const pr = makeProjs(x, aa, face, veh)[0];
        if (pr && simulateShot(pr, [{ x: tx, y: ty, r: tr, idx: 0 }]).kind === "hit") {
          return { x, aim: aa };
        }
      }
    }
  }
  return null;
}

/* ------------------------------ wave builder ----------------------------- */

/** Handcrafted enemies are placed left to right; the bunker always sits at the back. */
export function placeMix(mix: readonly EnemyMixEntry[]): Array<EnemyMixEntry & { x: number }> {
  const boss = mix.some((e) => e.t === "bunker");
  const m = mix.filter((e) => e.t !== "bunker").length;
  const span = boss ? 290 : 410;
  const step = m > 1 ? span / (m - 1) : 0;
  let i = 0;
  return mix.map((e) => {
    const x = e.t === "bunker" ? 1290 : Math.round(880 + i++ * step);
    return { ...e, x };
  });
}

/** Slides every enemy left until the player has a real firing solution. */
export function ensureReachable(enemies: EnemyState[], veh: TankKey): void {
  for (const e of enemies) {
    const ty = e.type === "bunker" ? GROUND - 30 : GROUND - 24;
    const tr = e.type === "bunker" ? 48 : 24;
    let k = 0;
    while (!findSolution(1, veh, e.x, ty, tr, ZONE[0]) && e.x > 845 && k < 20) {
      e.x -= 35;
      k += 1;
    }
  }
}

/**
 * Keeps the legacy fairness ratio "shots needed vs damage survived" >= 1.25 by
 * removing the deadliest enemy or softening the wave. Returns the wave report.
 */
export function ensureMargin(
  enemies: EnemyState[],
  ps: TankSpec,
  pHp: number,
  pDmg: number,
): WaveInfo {
  const margin = (): { m: number; need: number } => {
    let need = 0;
    let worst = 1;
    for (const e of enemies) {
      need += Math.ceil(e.hp / effDamage(pDmg, TANKS[e.type].armor));
      worst = Math.max(worst, effDamage(e.dmg, ps.armor));
    }
    return { m: pHp / worst / Math.max(1, need), need };
  };
  let mm = margin();
  let fixes = 0;
  while (mm.m < 1.25 && fixes < 14) {
    const nonBoss = enemies.filter((e) => e.type !== "bunker");
    if (enemies.length > 1 && nonBoss.length > 0) {
      let w = nonBoss[0]!;
      for (const e of nonBoss) {
        if (effDamage(e.dmg, ps.armor) > effDamage(w.dmg, ps.armor)) w = e;
      }
      enemies.splice(enemies.indexOf(w), 1);
    } else {
      for (const e of enemies) {
        e.hp = e.maxHp = Math.max(8, Math.round(e.hp * 0.85));
        e.dmg = Math.max(2, Math.round(e.dmg * 0.9));
      }
    }
    mm = margin();
    fixes += 1;
  }
  return {
    need: mm.need,
    margin: Math.round(mm.m * 100) / 100,
    boss: enemies.some((e) => e.type === "bunker"),
  };
}

/** Builds the enemy wave for one level: handcrafted mix or endless generator. */
export function buildEnemies(
  plan: EnemyPlan,
  n: number,
  veh: TankKey,
): { enemies: EnemyState[]; info: WaveInfo } {
  if (plan.endless || !plan.mix) return genWave(n, veh, plan.terrain);
  const ps = TANKS[veh];
  const st = playerStats(veh, n, plan.mods);
  const hpMul = Math.min(2.6, 1 + (n - 1) * 0.07) * modVal(plan.mods, "ehp");
  const dmgMul = Math.min(1.8, 1 + (n - 1) * 0.035) * modVal(plan.mods, "edmg");
  const enemies: EnemyState[] = placeMix(plan.mix).map((e, i) => {
    const s = TANKS[e.t];
    const elite = Boolean(e.elite);
    const baseHp = s.hp * (e.t === "bunker" ? 1 : E_HP);
    const hp = Math.max(8, Math.round(baseHp * hpMul * (elite ? 1.6 : 1)));
    const dmg = Math.max(3, Math.round(s.dmg * E_DMG * dmgMul * (elite ? 1.25 : 1)));
    return { id: i, type: e.t, x: e.x, hp, maxHp: hp, dmg, elite, aim: 0.7, cd: 0 };
  });
  ensureReachable(enemies, veh);
  return { enemies, info: ensureMargin(enemies, ps, st.hp, st.dmg) };
}

/**
 * Deterministic endless wave generator, guaranteed completable:
 * 1) every enemy has a real firing solution from the player zone (ballistic
 *    simulation), 2) the fairness ratio stays >= 1.25, 3) the composition
 *    always varies when there is more than one enemy.
 */
export function genWave(n: number, veh: TankKey, seed: number): { enemies: EnemyState[]; info: WaveInfo } {
  const r = rng(seed >>> 0);
  const ps = TANKS[veh];
  const st = playerStats(veh, n, null);
  const boss = n >= 5 && n % 5 === 0;
  const pool = [...(POOLS[n] ?? ALL_FOES)];
  let count = boss ? 2 : Math.min(3, 1 + Math.floor((n - 1) / 2));
  count = Math.min(count, pool.length);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  let types = pool.slice(0, count);
  if (boss) types = ["bunker", pool[0] === "bunker" ? "mbt" : (pool[0] ?? "light")];
  const hpMul = Math.min(2.6, 1 + (n - 1) * 0.07);
  const dmgMul = Math.min(1.8, 1 + (n - 1) * 0.035);
  const enemies: EnemyState[] = [];
  for (let i = 0; i < types.length; i += 1) {
    const t = types[i]!;
    const s = TANKS[t];
    const elite = t !== "bunker" && r() < Math.min(0.35, 0.03 * n);
    const baseHp = s.hp * (t === "bunker" ? 1 : E_HP);
    const hp = Math.max(8, Math.round(baseHp * hpMul * (elite ? 1.6 : 1)));
    const dmg = Math.max(3, Math.round(s.dmg * E_DMG * dmgMul * (elite ? 1.25 : 1)));
    const x = t === "bunker" ? 1290 : clamp(860 + i * 150 + r() * 60, 845, 1305);
    enemies.push({ id: i, type: t, x, hp, maxHp: hp, dmg, elite, aim: 0.7, cd: 0 });
  }
  ensureReachable(enemies, veh);
  const info = ensureMargin(enemies, ps, st.hp, st.dmg);
  info.boss = boss;
  return { enemies, info };
}

/* ------------------------------ level checks ----------------------------- */

export function levelProblems(level: TankCombatLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.terrain)) problems.push("Terrain seed must be a finite number.");
  if (level.target !== "eliminate") problems.push(`Unknown target "${String(level.target)}".`);
  for (const key of ["hp", "dmg", "ehp", "edmg"] as const) {
    const value = level.mods[key];
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
      problems.push(`Modifier ${key} must be a positive number.`);
    }
  }
  if (level.mix) {
    if (level.mix.length === 0) problems.push("Enemy mix is empty.");
    if (level.mix.length > 6) problems.push("Enemy mix has more than 6 tanks.");
    level.mix.forEach((entry, i) => {
      if (!(entry.t in TANKS)) problems.push(`Enemy ${i} has unknown type "${String(entry.t)}".`);
      if (entry.elite !== 0 && entry.elite !== 1) problems.push(`Enemy ${i} elite flag must be 0 or 1.`);
    });
  } else if (!level.endless) {
    problems.push("Only endless levels may omit the enemy mix.");
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid and every enemy can be hit
 * from the player zone with the given tank (the legacy ballistic solver).
 */
export function isLevelSolvable(level: TankCombatLevel, veh: TankKey = "medium"): boolean {
  if (levelProblems(level).length > 0) return false;
  const plan: EnemyPlan = {
    mix: level.mix,
    mods: level.mods,
    terrain: level.terrain,
    endless: Boolean(level.endless),
  };
  const built = buildEnemies(plan, level.id, veh);
  if (built.enemies.length === 0) return false;
  for (const e of built.enemies) {
    const ty = e.type === "bunker" ? GROUND - 30 : GROUND - 24;
    const tr = e.type === "bunker" ? 48 : 24;
    if (!findSolution(1, veh, e.x, ty, tr, ZONE[0])) return false;
  }
  return true;
}

/* ------------------------------ combat state ----------------------------- */

export type Side = 0 | 1;
export type Phase = "pick" | "rollout" | "battle" | "clear" | "over";

export interface CheatFlags {
  god: boolean;
  onehit: boolean;
  aim: boolean;
  slow: boolean;
}

export const NO_CHEATS: CheatFlags = { god: false, onehit: false, aim: false, slow: false };
export type CheatKey = keyof CheatFlags;
export type CheatOp = "heal" | "score";

export interface PlayerState {
  veh: TankKey;
  x: number;
  aim: number;
  hp: number;
  maxHp: number;
  dmg: number;
}

export interface Shot {
  id: number;
  side: Side;
  /** Live projectiles; each one is stepped and collided every frame. */
  projs: Projectile[];
  dmg: number;
  oneHit: boolean;
  slow: boolean;
}

export interface FxImpact {
  x: number;
  y: number;
  kind: "dirt" | "boom" | "kill";
  col: string;
}

export interface Fx {
  id: number;
  impacts: FxImpact[];
  /** Side hit by the shell: 0 player, -1 nobody. */
  hitSide: number;
}

export type MsgTone = "info" | "good" | "warn" | "bad";

export interface Msg {
  id: number;
  text: string;
  tone: MsgTone;
}

export interface CombatState {
  v: 1;
  phase: Phase;
  wave: number;
  levelName: string;
  endless: boolean;
  score: number;
  waveStartScore: number;
  cheated: boolean;
  pick: TankKey | null;
  player: PlayerState | null;
  enemies: EnemyState[];
  /** Shells currently in the air, for either side. */
  shots: Shot[];
  shotSeq: number;
  /** Seconds until the player's gun is ready again. */
  fireCd: number;
  fx: Fx | null;
  fxSeq: number;
  msg: Msg | null;
  msgSeq: number;
  scenery: number;
  waveInfo: WaveInfo | null;
  winner: Side | null;
  cheats: CheatFlags;
}

/**
 * Fresh game at the tank-pick screen. `startLevel` keeps the HUD, endless
 * flag and level navigation aligned with the resumed campaign progress before
 * the player picks a tank.
 */
export function createRun(startLevel = 1): CombatState {
  return {
    v: 1,
    phase: "pick",
    wave: Math.max(1, Math.floor(Number(startLevel) || 1)),
    levelName: "",
    endless: false,
    score: 0,
    waveStartScore: 0,
    cheated: false,
    pick: null,
    player: null,
    enemies: [],
    shots: [],
    shotSeq: 0,
    fireCd: 0,
    fx: null,
    fxSeq: 0,
    msg: null,
    msgSeq: 0,
    scenery: 1,
    waveInfo: null,
    winner: null,
    cheats: { ...NO_CHEATS },
  };
}

function setMsg(state: CombatState, text: string, tone: MsgTone): void {
  state.msgSeq += 1;
  state.msg = { id: state.msgSeq, text, tone };
}

export function pickTank(state: CombatState, veh: TankKey): boolean {
  if (state.phase !== "pick" || !PICKABLE.includes(veh)) return false;
  state.pick = veh;
  return true;
}

/** Creates the player tank and rolls out on the campaign level. */
export function beginRun(state: CombatState, level: TankCombatLevel, rand: RandomFn): boolean {
  const veh = state.pick;
  if (state.phase !== "pick" || !veh) return false;
  state.player = { veh, x: START_X[0], aim: 0.6, hp: 0, maxHp: 0, dmg: 0 };
  state.score = 0;
  state.waveStartScore = 0;
  startWave(state, level, rand);
  return true;
}

/** Resets the battlefield for one wave and starts the roll-out phase. */
export function startWave(state: CombatState, level: TankCombatLevel, rand: RandomFn): void {
  const t = state.player;
  if (!t) return;
  const n = level.id;
  state.wave = n;
  state.waveStartScore = state.score;
  state.levelName = level.name;
  state.endless = Boolean(level.endless);
  const st = playerStats(t.veh, n, level.mods);
  t.hp = t.maxHp = st.hp;
  t.dmg = st.dmg;
  t.x = START_X[0];
  t.aim = 0.6;
  const plan: EnemyPlan = {
    mix: level.mix,
    mods: level.mods,
    terrain: level.terrain,
    endless: Boolean(level.endless),
  };
  const built = buildEnemies(plan, n, t.veh);
  state.enemies = built.enemies;
  state.waveInfo = built.info;
  state.scenery = level.terrain >>> 0;
  state.shots = [];
  state.fireCd = 0;
  state.fx = null;
  state.winner = null;
  /* Stagger the first volley so every enemy does not fire on the same frame. */
  state.enemies.forEach((e, i) => {
    e.cd = 1.2 + i * 0.8 + rand() * 1.2;
  });
  state.phase = "rollout";
  setMsg(
    state,
    (state.endless ? `Endless ${n - CAMPAIGN_TOTAL}` : `Level ${n} \u00b7 ${level.name}`) +
      " \u2014 roll out from base!",
    "info",
  );
}

/** Ends the roll-out animation and starts the realtime battle. */
export function beginBattle(state: CombatState): boolean {
  if (state.phase !== "rollout") return false;
  state.phase = "battle";
  state.fireCd = 0;
  setMsg(state, "Engage! Drive, aim and fire - the enemy shoots back in real time.", "good");
  return true;
}

/** Driving zone for a side, bounded by the opposing tanks. */
export function moveZone(state: CombatState, side: Side): readonly [number, number] {
  if (side === 0) {
    let hi = ZONE[0][1];
    for (const e of state.enemies) if (e.hp > 0) hi = Math.min(hi, e.x - 150);
    return [ZONE[0][0], Math.max(ZONE[0][0] + 40, hi)];
  }
  return [Math.max(200, (state.player?.x ?? 200) + 150), ZONE[1][1]];
}

/** Clamps a pose to the driving zone; movement is free in real time. */
export function setPose(state: CombatState, x: number, aim: number): void {
  const p = state.player;
  if (!p || state.phase !== "battle") return;
  const z = moveZone(state, 0);
  p.x = clamp(Number.isFinite(x) ? x : p.x, z[0], z[1]);
  p.aim = aimClamp(aim);
}

/** Pushes one live shell for a side. */
function spawnShot(
  state: CombatState,
  side: Side,
  x: number,
  aim: number,
  face: number,
  veh: TankKey,
  dmg: number,
  oneHit: boolean,
  slow: boolean,
): void {
  state.shotSeq += 1;
  state.shots.push({
    id: state.shotSeq,
    side,
    projs: makeProjs(x, aim, face, veh),
    dmg,
    oneHit,
    slow,
  });
}

/** Player fire: gated by the tank's reload, never by a turn. */
export function fire(state: CombatState): boolean {
  if (state.phase !== "battle") return false;
  const p = state.player;
  if (!p || state.fireCd > 0) return false;
  state.fireCd = TANKS[p.veh].rate;
  spawnShot(state, 0, p.x, p.aim, 1, p.veh, p.dmg, state.cheats.onehit, state.cheats.slow);
  return true;
}

/**
 * Advances the realtime battle by dt seconds: live shells move and collide,
 * enemies reload and fire, and the wave is checked for clear or defeat.
 */
export function stepCombat(state: CombatState, dt: number, rand: RandomFn): void {
  if (state.phase !== "battle" || dt <= 0) return;
  state.fireCd = Math.max(0, state.fireCd - dt);

  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    e.cd -= dt;
    if (e.cd <= 0) enemyAct(state, e, rand);
  }

  const impacts: FxImpact[] = [];
  let playerHit = false;

  for (const shot of state.shots) {
    const step = dt * (shot.slow ? 0.45 : 1);
    const alive: Projectile[] = [];
    for (const p of shot.projs) {
      p.vy += GRAV * p.g * step;
      p.x += p.vx * step;
      p.y += p.vy * step;

      if (p.x < -40 || p.x > WORLD_W + 40) continue;

      let hit = false;
      if (shot.side === 0) {
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          const ty = e.type === "bunker" ? GROUND - 30 : GROUND - 24;
          const rr = (e.type === "bunker" ? 48 : 24) + 4;
          if ((p.x - e.x) ** 2 + (p.y - ty) ** 2 > rr * rr) continue;
          hit = true;
          const d = shot.oneHit ? 9999 : effDamage(shot.dmg, TANKS[e.type].armor);
          e.hp = Math.max(0, e.hp - d);
          const kill = e.hp <= 0;
          if (kill) state.score += Math.round(TANKS[e.type].score * (e.elite ? 2 : 1) + state.wave * 10);
          impacts.push({ x: p.x, y: p.y, kind: kill ? "kill" : "boom", col: TANKS[e.type].col });
          break;
        }
      } else {
        const t = state.player;
        if (t && t.hp > 0 && (p.x - t.x) ** 2 + (p.y - (GROUND - 24)) ** 2 <= 28 * 28) {
          hit = true;
          playerHit = true;
          const d = state.cheats.god ? 0 : effDamage(shot.dmg, TANKS[t.veh].armor);
          t.hp = Math.max(0, t.hp - d);
          impacts.push({ x: p.x, y: p.y, kind: t.hp <= 0 ? "kill" : "boom", col: "#ef4444" });
        }
      }
      if (hit) continue;
      if (p.y > GROUND - 2) {
        impacts.push({ x: p.x, y: GROUND - 4, kind: "dirt", col: "#8a9a5b" });
        continue;
      }
      alive.push(p);
    }
    shot.projs = alive;
  }
  state.shots = state.shots.filter((shot) => shot.projs.length > 0);

  if (impacts.length > 0) {
    state.fxSeq += 1;
    state.fx = { id: state.fxSeq, impacts, hitSide: playerHit ? 0 : -1 };
  }

  const player = state.player;
  if (player && player.hp <= 0) {
    state.phase = "over";
    state.winner = 1;
    state.shots = [];
    setMsg(state, "\u{1F4A5} Your tank was destroyed!", "bad");
    return;
  }
  if (state.enemies.length > 0 && state.enemies.every((e) => e.hp <= 0)) {
    state.phase = "clear";
    state.shots = [];
    const bonus = 100 + state.wave * 25;
    state.score += bonus;
    if (state.waveInfo) state.waveInfo.bonus = bonus;
    setMsg(
      state,
      `\u2726 ${state.endless ? `Endless ${state.wave - CAMPAIGN_TOTAL}` : `Level ${state.wave}`} clear! Bonus ${bonus}.`,
      "good",
    );
  }
}

/* -------------------------------- enemy AI ------------------------------- */

/** Repositions one enemy into its effective firing band. */
function maneuverEnemy(state: CombatState, e: EnemyState): void {
  const s = TANKS[e.type];
  if (!s.speed) return;
  const px = state.player?.x ?? START_X[0];
  const band = bandOf(e.type);
  const dist = Math.abs(e.x - px);
  const zlo = Math.max(200, px + 150);
  const reach = s.speed * 1.5;
  if (dist > band[1]) e.x = Math.max(zlo, e.x - Math.min(reach, dist - band[1] * 0.92));
  else if (dist < band[0]) e.x = Math.min(ZONE[1][1], e.x + Math.min(reach, band[0] - dist));
  for (const o of state.enemies) {
    if (o !== e && o.hp > 0 && Math.abs(o.x - e.x) < 70) {
      e.x = clamp(o.x > e.x ? o.x - 70 : o.x + 70, zlo, ZONE[1][1]);
    }
  }
}

/** Ballistic solution for one enemy against the player's current position. */
function solveEnemyAim(state: CombatState, e: EnemyState): number | null {
  const player = state.player;
  if (!player) return null;
  const px = player.x;
  const zlo = Math.max(200, px + 150);
  const tryAt = (x: number): number | null => {
    const r = solveIter(x, -1, e.type, px, GROUND - 24);
    if (!r) return null;
    for (const a of r) {
      if (a < AIM_MIN || a > AIM_MAX) continue;
      for (const da of [0, 0.012, -0.012, 0.025, -0.025]) {
        const aa = aimClamp(a + da);
        const pr = makeProjs(x, aa, -1, e.type)[0];
        if (pr && simulateShot(pr, [{ x: px, y: GROUND - 24, r: 24, idx: 0 }]).kind === "hit") {
          return aa;
        }
      }
    }
    return null;
  };
  let aim = tryAt(e.x);
  if (aim === null) {
    const sol = findSolution(-1, e.type, px, GROUND - 24, 24, [zlo, ZONE[1][1]]);
    if (sol) {
      e.x = sol.x;
      aim = tryAt(e.x);
    }
  }
  return aim;
}

/** Seconds until this enemy's next shot, scaled by type, elite and wave. */
function enemyReload(state: CombatState, e: EnemyState, rand: RandomFn): number {
  const spec = TANKS[e.type];
  const base = clamp(3.4 - state.wave * 0.012, 2.1, 3.4);
  const type = spec.salvo > 1 ? 0.85 : spec.g > 1.2 ? 1.15 : spec.vs >= 470 ? 1.25 : spec.speed > 120 ? 0.9 : 1;
  return base * type * (e.elite ? 0.8 : 1) * (0.85 + rand() * 0.3);
}

/** One enemy's ready moment: reposition, aim, fire (or retry shortly). */
function enemyAct(state: CombatState, e: EnemyState, rand: RandomFn): void {
  maneuverEnemy(state, e);
  const aim = solveEnemyAim(state, e);
  if (aim === null) {
    e.cd = 0.7 + rand() * 0.5;
    return;
  }
  const jm = Math.max(0.014, 0.09 - 0.005 * state.wave);
  e.aim = aimClamp(aim + (rand() - 0.5) * 2 * jm);
  spawnShot(state, 1, e.x, e.aim, -1, e.type, e.dmg, false, false);
  e.cd = enemyReload(state, e, rand);
}

/* --------------------------------- cheats -------------------------------- */

export function toggleCheat(state: CombatState, key: CheatKey): boolean {
  state.cheats[key] = !state.cheats[key];
  state.cheated = true;
  return state.cheats[key];
}

export function applyCheat(state: CombatState, op: CheatOp): void {
  state.cheated = true;
  if (op === "heal") {
    if (state.player) state.player.hp = state.player.maxHp;
  } else {
    state.score += 500;
  }
}
