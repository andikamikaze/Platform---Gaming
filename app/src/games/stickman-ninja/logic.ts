/*
 * Pure Stickman Ninja rules, stealth/combat simulation and level building,
 * ported 1:1 from Gaming/stickman-ninja.js. No Phaser, no DOM: shared by the
 * play session, the Phaser scene, the campaign validator and unit tests.
 *
 * A level is a side-scrolling dojo: ground segments with gaps, crates,
 * platforms, lamps, bushes, patrolling guards, coins, checkpoints, a scroll
 * and the torii gate. Sneak right, take the scroll, avoid the guard cones and
 * reach the gate.
 */

/* ------------------------------- constants ------------------------------- */

export const VIEW_W = 960;
export const VIEW_H = 440;
export const GROUND_Y = 380;
export const GRAVITY = 1500;
export const JUMP_V = 560;
export const DOUBLE_JUMP_V = 520;
export const RUN_SPEED = 232;
export const PLAYER_W = 8;
export const GADGET_MAX = { smoke: 2, stone: 3 } as const;
export const ALARM_MAX = 3;
export const HEADSTART = 0.9;
export const COUNTDOWN = 3.4;
export const MAX_PREDEF = 100;
export const SEAT_COLORS = ["#22d3ee", "#fb7185"] as const;
export const SEAT_NAMES = ["Ninja Biru", "Ninja Merah"] as const;

export type Seat = 0 | 1;
export type RandomFn = () => number;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function angDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function sgn(value: number): number {
  return value > 0 ? 1 : value < 0 ? -1 : 0;
}

/** Legacy mulberry32 RNG: deterministic and shared by the builder and sim. */
export function mulberry32(seed: number): RandomFn {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------- geometry -------------------------------- */

export type GroundTuple = [number, number];
export type RectTuple = [number, number, number, number];
export type PlatTuple = [number, number, number];

/** Segment vs AABB (Liang-Barsky); returns the entry t or null. */
export function rayRectT(x1: number, y1: number, x2: number, y2: number, r: RectTuple): number | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - r[0], r[0] + r[2] - x1, y1 - r[1], r[1] + r[3] - y1];
  for (let i = 0; i < 4; i += 1) {
    const pi = p[i] ?? 0;
    const qi = q[i] ?? 0;
    if (pi === 0) {
      if (qi < 0) return null;
    } else {
      const t = qi / pi;
      if (pi < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0;
}

export function rayCircleT(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, cr: number): number | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a <= 0) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - cr * cr;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  disc = Math.sqrt(disc);
  const t = (-b - disc) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  const t2 = (-b + disc) / (2 * a);
  return t2 >= 0 && t2 <= 1 ? 0 : null;
}

/* -------------------------------- level data ------------------------------- */

export interface LevelTarget {
  time: number;
  alarms: number;
  coins: number;
}

/**
 * One campaign entry (handcrafted or generated endless), verbatim from the
 * legacy LEVELS table. The target is the par time / alarm budget / coin par.
 */
export interface LevelDef {
  id: number;
  seed: number;
  w: number;
  guards: number;
  gSpd: [number, number];
  lamps: number;
  bush: number;
  gap: number;
  crate: number;
  coin: number;
  target: LevelTarget;
  endless?: boolean;
}

export interface LevelCore {
  W: number;
  grounds: GroundTuple[];
  crates: RectTuple[];
}

export interface GuardSpawn {
  a: number;
  b: number;
  x: number;
  spd: number;
  dir: number;
}

export interface Bush {
  x: number;
  w: number;
}

export interface Lamp {
  x: number;
  r: number;
}

export interface Coin {
  id: number;
  x: number;
  y: number;
}

/** A fully built, plain-data level layout. */
export interface LevelLayout {
  seed: number;
  W: number;
  grounds: GroundTuple[];
  crates: RectTuple[];
  plats: PlatTuple[];
  bushes: Bush[];
  lamps: Lamp[];
  guards: GuardSpawn[];
  coins: Coin[];
  cps: number[];
  scroll: { x: number; y: number };
  gate: { x: number };
  hills: GroundTuple[];
  pagodas: GroundTuple[];
  stars: [number, number, number][];
  def: LevelDef | null;
  levelNum: number;
}

/** Deterministic endless level definition for 101+. */
export function generateLevelDef(levelNum: number): LevelDef {
  const i = Math.max(MAX_PREDEF + 1, Math.floor(Number(levelNum) || MAX_PREDEF + 1));
  const seed = ((i * 2654435761) ^ 0xa5a5a5a5) >>> 0;
  const w = Math.round(3400 + (i % 9) * 90 + Math.min(900, (i - 100) * 6));
  const guards = clamp(6 + Math.floor((i - 101) / 18), 6, 9);
  const spdMin = Math.round(52 + Math.min(28, (i - 101) * 0.35) + (i % 4) * 2);
  const spdMax = Math.round(spdMin + 20 + (i % 3) * 4);
  const lamps = Math.max(220, Math.round(420 - Math.min(160, (i - 101) * 1.5) - (i % 5) * 12));
  const bush = clamp(0.62 - Math.min(0.25, (i - 101) * 0.002) + (i % 7 === 0 ? 0.08 : 0), 0.2, 0.75);
  const gap = clamp(0.18 + Math.min(0.14, (i - 101) * 0.0012) + (i % 6 === 0 ? 0.03 : 0), 0.1, 0.35);
  const crate = clamp(0.42 + Math.min(0.2, (i - 101) * 0.0015) + (i % 4 === 0 ? 0.04 : 0), 0.3, 0.7);
  const coin = clamp(0.9 - Math.min(0.25, (i - 101) * 0.002), 0.45, 1);
  const time = Math.max(55, Math.round(95 - Math.min(25, (i - 101) * 0.2)));
  const coins = Math.max(6, Math.round(8 + Math.min(8, (i - 101) * 0.08)));
  return {
    id: i,
    seed,
    w,
    guards,
    gSpd: [spdMin, spdMax],
    lamps,
    bush,
    gap,
    crate,
    coin,
    target: { time, alarms: 2, coins },
    endless: true,
  };
}

/* ------------------------------ level builder ------------------------------ */

export function groundAt(level: { grounds: readonly GroundTuple[] }, x: number): boolean {
  return level.grounds.some((g) => x >= g[0] && x <= g[1]);
}

export function groundTopAt(layout: LevelLayout, x: number): number {
  let top = VIEW_H + 400;
  for (const g of layout.grounds) if (x >= g[0] && x <= g[1]) top = Math.min(top, GROUND_Y);
  for (const c of layout.crates) if (x >= c[0] && x <= c[0] + c[2]) top = Math.min(top, c[1]);
  return top;
}

/** Builds the raw terrain with the legacy seeded generator. */
export function genCore(seed: number, def: LevelDef | null): LevelCore {
  const r = mulberry32(seed);
  const W = Math.floor(def?.w || 2800 + r() * 1400);
  const gapChance = clamp(def?.gap ?? 0.22, 0.05, 0.35);
  const crateChance = clamp(def?.crate ?? 0.4, 0.2, 0.75);
  const grounds: GroundTuple[] = [[0, 520]];
  const crates: RectTuple[] = [];
  let x = 520;
  while (x < W - 560) {
    const feat = r();
    if (feat < gapChance) {
      x += 90 + r() * 60; // gap <= 150: double jump is safe
      const seg = 280 + r() * 260;
      grounds.push([x, Math.min(x + seg, W - 380)]);
      x += seg;
    } else {
      const seg = 320 + r() * 260;
      const g0 = x;
      const g1 = Math.min(x + seg, W - 380);
      grounds.push([g0, g1]);
      x = g1;
      if (feat < gapChance + crateChance && g1 - g0 > 240) {
        const n = 1 + Math.floor(r() * 2);
        for (let i = 0; i < n; i += 1) {
          const cx = g0 + 90 + r() * (g1 - g0 - 200);
          const h = 40 + r() * 56; // crate <= 96: single jump = 104
          let w = h > 56 ? 30 + r() * 16 : 50 + r() * 40;
          if (h > 56) w = Math.min(w, 46);
          crates.push([cx, GROUND_Y - h, w, h]);
        }
      }
    }
  }
  grounds.push([W - 380, W]);
  const first = grounds[0] ?? [0, W];
  const merged: GroundTuple[] = [[first[0], first[1]]];
  for (let i = 1; i < grounds.length; i += 1) {
    const g = grounds[i];
    const last = merged[merged.length - 1];
    if (!g || !last) continue;
    if (g[0] <= last[1] + 1) last[1] = Math.max(last[1], g[1]);
    else merged.push([g[0], g[1]]);
  }
  return { W, grounds: merged, crates };
}

/**
 * Legacy greedy walker used to prove the generated terrain is traversable:
 * run right, jump crates and gaps, double jump over pits.
 */
export function terrainReachable(core: Pick<LevelCore, "W" | "grounds" | "crates">): boolean {
  let x = 70;
  let y = GROUND_Y;
  let vy = 0;
  let on = true;
  let jumps = 0;
  let t = 0;
  let stuck = 0;
  let lastx = x;
  const target = core.W - 300;
  while (t < 90) {
    const dt = 1 / 60;
    t += dt;
    const crateAhead = core.crates.some((c) => c[0] - 14 < x + 34 && x < c[0] + c[2] && c[1] < GROUND_Y - 18);
    const gapAhead = !groundAt(core, x + 34);
    if (on && (crateAhead || gapAhead)) {
      vy = -JUMP_V;
      on = false;
      jumps = 1;
    } else if (!on && jumps === 1 && vy > 60 && !groundAt(core, x + 10)) {
      vy = -DOUBLE_JUMP_V;
      jumps = 2;
    }
    x += RUN_SPEED * dt;
    for (const c of core.crates) if (c[0] - PLAYER_W < x && x < c[0] + c[2] + PLAYER_W && y > c[1] + 6) x = Math.min(x, c[0] - PLAYER_W);
    vy = Math.min(vy + GRAVITY * dt, 900);
    const prev = y;
    y += vy * dt;
    on = false;
    if (groundAt(core, x) && vy >= 0 && y >= GROUND_Y && prev <= GROUND_Y + 1) {
      y = GROUND_Y;
      vy = 0;
      on = true;
      jumps = 0;
    }
    for (const c of core.crates) {
      if (c[0] - PLAYER_W < x && x < c[0] + c[2] + PLAYER_W && vy >= 0 && prev <= c[1] + 1 && y >= c[1]) {
        y = c[1];
        vy = 0;
        on = true;
        jumps = 0;
      }
    }
    if (y > VIEW_H + 80) return false;
    if (x >= target) return true;
    if (Math.abs(x - lastx) < 0.5) stuck += dt;
    else {
      stuck = 0;
      lastx = x;
    }
    if (stuck > 2.5) return false;
  }
  return false;
}

const layoutCache = new Map<string, LevelLayout>();

/** Builds a full level layout; retries seeds until the terrain is reachable. */
export function buildLevel(seed: number, def: LevelDef | null): LevelLayout {
  const key = `${seed >>> 0}|${def ? JSON.stringify(def) : "null"}`;
  const cached = layoutCache.get(key);
  if (cached) return cached;

  let core: LevelCore | null = null;
  let used = seed >>> 0;
  for (let i = 0; i < 8; i += 1) {
    const candidate = genCore((used + i) >>> 0, def);
    if (terrainReachable(candidate)) {
      core = candidate;
      used = (used + i) >>> 0;
      break;
    }
  }
  if (!core) {
    core = genCore(used, def);
    core.grounds = [[0, core.W]];
    core.crates = [];
  }

  const L: LevelLayout = {
    seed: used,
    W: core.W,
    grounds: core.grounds,
    crates: core.crates,
    plats: [],
    bushes: [],
    lamps: [],
    guards: [],
    coins: [],
    cps: [],
    scroll: { x: core.W - 360, y: GROUND_Y },
    gate: { x: core.W - 110 },
    hills: [],
    pagodas: [],
    stars: [],
    def,
    levelNum: def?.id ?? 0,
  };

  const r = mulberry32((used ^ 0x9e3779b9) >>> 0);
  const bushChance = clamp(def?.bush ?? 0.7, 0.15, 0.95);
  const lampEvery = Math.max(220, def?.lamps ?? 480);
  const coinMul = clamp(def?.coin ?? 1, 0.4, 1.4);

  for (const g of L.grounds) {
    const len = g[1] - g[0];
    if (len > 300 && r() < 0.55) L.plats.push([g[0] + 60 + r() * (len - 220), GROUND_Y - 118 - r() * 24, 90 + r() * 60]);
    if (len > 220 && r() < bushChance) L.bushes.push({ x: g[0] + 50 + r() * (len - 160), w: 70 + r() * 40 });
  }
  for (let lx = 320; lx < L.W - 320; lx += lampEvery * (0.8 + r() * 0.4)) {
    if (groundAt(L, lx)) L.lamps.push({ x: lx, r: 90 + r() * 30 });
  }

  L.cps.push(70);
  for (let k = 1; k * 900 < L.W - 500; k += 1) {
    let cx = 70 + k * 900;
    const seg = L.grounds.find((g) => cx >= g[0] + 40 && cx <= g[1] - 40) ?? L.grounds.find((g) => g[0] > cx);
    if (seg) {
      cx = clamp(cx, seg[0] + 40, seg[1] - 40);
      L.cps.push(cx);
    }
  }

  // Legacy only considered whole ground segments strictly inside the level,
  // but merged segments are often huge (or touch an edge), which silently
  // produced zero guards. Clipping and splitting into ~700px windows keeps
  // the legacy per-window logic while honouring the level's guard budget.
  const windows: GroundTuple[] = [];
  for (const g of L.grounds) {
    const lo = Math.max(g[0], 460);
    const hi = Math.min(g[1], L.W - 460);
    if (hi - lo < 220) continue;
    const slots = Math.max(1, Math.round((hi - lo) / 700));
    const size = (hi - lo) / slots;
    for (let i = 0; i < slots; i += 1) windows.push([lo + i * size, lo + (i + 1) * size]);
  }
  const want = clamp(def?.guards ?? Math.round(L.W / 560), 2, 9);
  const spdMin = def?.gSpd[0] ?? 42;
  const spdMax = def?.gSpd[1] ?? 68;
  for (const w of windows) {
    if (L.guards.length >= want) break;
    let a = w[0] + 40;
    let b = w[1] - 40;
    const cuts = L.crates
      .filter((c) => c[0] > a - 30 && c[0] < b + 30)
      .map((c): GroundTuple => [c[0] - 26, c[0] + c[2] + 26])
      .sort((p, q) => p[0] - q[0]);
    let best: GroundTuple = [a, b];
    let cur = a;
    for (const c of cuts) {
      if (c[0] - cur > best[1] - best[0]) best = [cur, c[0]];
      cur = Math.max(cur, c[1]);
    }
    if (b - cur > best[1] - best[0]) best = [cur, b];
    a = best[0];
    b = best[1];
    for (const cp of L.cps) {
      if (cp > a - 130 && cp < b + 130) {
        if (cp - a < b - cp) a = Math.max(a, cp + 130);
        else b = Math.min(b, cp - 130);
      }
    }
    if (b - a < 120) continue;
    L.guards.push({ a, b, x: a + r() * (b - a), spd: spdMin + r() * Math.max(1, spdMax - spdMin), dir: r() < 0.5 ? -1 : 1 });
  }

  let cid = 0;
  for (const c of L.crates) {
    if (r() < 0.35 + 0.35 * coinMul) {
      for (let i = 0; i < 3; i += 1) L.coins.push({ id: cid++, x: c[0] + c[2] / 2 + (i - 1) * 26, y: c[1] - 34 - (i === 1 ? 14 : 0) });
    }
  }
  for (let i = 0; i < L.grounds.length - 1; i += 1) {
    const left = L.grounds[i];
    const right = L.grounds[i + 1];
    if (!left || !right) continue;
    const g0 = left[1];
    const g1 = right[0];
    if (g1 > g0) {
      for (let k = 0; k < 3; k += 1) {
        if (r() < coinMul) L.coins.push({ id: cid++, x: g0 + ((g1 - g0) * (k + 1)) / 4, y: GROUND_Y - 120 - (k === 1 ? 16 : 0) });
      }
    }
  }
  for (const p of L.plats) {
    for (let k = 0; k < 3; k += 1) {
      if (r() < coinMul) L.coins.push({ id: cid++, x: p[0] + (p[2] * (k + 1)) / 4, y: p[1] - 22 });
    }
  }
  for (let i = 0; i < 40; i += 1) L.hills.push([i * 170, 50 + r() * 90]);
  for (let px = 200; px < L.W * 0.45 + VIEW_W; px += 420 + r() * 260) L.pagodas.push([px, 40 + r() * 40]);
  for (let i = 0; i < 70; i += 1) L.stars.push([r() * VIEW_W, r() * 200, r() * 6.28]);

  layoutCache.set(key, L);
  return L;
}

/* ------------------------------ level problems ----------------------------- */

const problemCache = new Map<string, string[]>();

function computeLevelProblems(def: LevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1) problems.push("Level id must be a positive integer.");
  if (!Number.isInteger(def.seed) || def.seed < 0 || def.seed > 0xffffffff) problems.push("Level seed must be a uint32.");
  if (!Number.isFinite(def.w) || def.w < 1800 || def.w > 6000) problems.push(`Level width ${def.w} is out of range (1800-6000).`);
  if (!Number.isInteger(def.guards) || def.guards < 2 || def.guards > 9) problems.push(`Guard count ${def.guards} is out of range (2-9).`);
  if (!Array.isArray(def.gSpd) || def.gSpd.length !== 2) problems.push("Guard speed must be [min, max].");
  else {
    const [min, max] = def.gSpd;
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 10 || max < min || max > 160) {
      problems.push(`Guard speed range [${min}, ${max}] is invalid.`);
    }
  }
  if (!Number.isFinite(def.lamps) || def.lamps < 180 || def.lamps > 800) problems.push(`Lamp spacing ${def.lamps} is out of range (180-800).`);
  for (const [key, value] of [
    ["bush", def.bush],
    ["gap", def.gap],
    ["crate", def.crate],
    ["coin", def.coin],
  ] as const) {
    if (!Number.isFinite(value) || value < 0 || value > 1.5) problems.push(`Density ${key}=${value} is out of range (0-1.5).`);
  }
  if (!def.target || !Number.isFinite(def.target.time) || def.target.time < 30 || def.target.time > 300) {
    problems.push("Target time is out of range (30-300s).");
  }
  if (!def.target || !Number.isInteger(def.target.alarms) || def.target.alarms < 1 || def.target.alarms > 3) {
    problems.push("Target alarms is out of range (1-3).");
  }
  if (!def.target || !Number.isInteger(def.target.coins) || def.target.coins < 0 || def.target.coins > 50) {
    problems.push("Target coins is out of range (0-50).");
  }

  const layout = buildLevel(def.seed, def);
  if (!terrainReachable(layout)) problems.push("No traversable route from spawn to the gate.");
  if (layout.scroll.x >= layout.gate.x) problems.push("Scroll must sit before the gate.");
  if (!groundAt(layout, layout.scroll.x)) problems.push("Scroll is not on solid ground.");
  if (!groundAt(layout, layout.gate.x)) problems.push("Gate is not on solid ground.");
  return problems;
}

/** Structural + reachability problems with a level definition (empty = valid). */
export function levelProblems(def: LevelDef): string[] {
  const key = JSON.stringify(def);
  const cached = problemCache.get(key);
  if (cached) return cached;
  const problems = computeLevelProblems(def);
  problemCache.set(key, problems);
  return problems;
}

const solvableCache = new Map<string, boolean>();

/**
 * A realtime stealth stage has many paths to victory, so solvability is
 * proven by playing it: the legacy bot policy (run, jump, crouch, takedown,
 * smoke) must reach the gate without losing all three alarms.
 */
export function isLevelSolvable(def: LevelDef): boolean {
  if (levelProblems(def).length > 0) return false;
  const key = JSON.stringify(def);
  const cached = solvableCache.get(key);
  if (cached !== undefined) return cached;
  const result = botProbe(buildLevel(def.seed, def)).won;
  solvableCache.set(key, result);
  return result;
}

/* --------------------------------- inputs --------------------------------- */

export interface InputState {
  l: boolean;
  r: boolean;
  j: boolean;
  c: boolean;
  a: boolean;
  s1: boolean;
  s2: boolean;
}

export function emptyInput(): InputState {
  return { l: false, r: false, j: false, c: false, a: false, s1: false, s2: false };
}

export interface CheatState {
  god: boolean;
  speed: boolean;
  jump: boolean;
  freeze: boolean;
  gad: boolean;
}

export const CHEAT_KEYS = ["god", "speed", "jump", "freeze", "gad"] as const;
export type CheatKey = (typeof CHEAT_KEYS)[number];
export type CheatAction = "tp-scroll" | "tp-gate" | "win";

export const CHEAT_LABELS: Record<CheatKey, string> = {
  god: "Free takedowns",
  speed: "Super speed",
  jump: "Super jump",
  freeze: "Freeze guards",
  gad: "Unlimited gadgets",
};

export function freshCheats(): CheatState {
  return { god: false, speed: false, jump: false, freeze: false, gad: false };
}

export function cheatsActive(cheats: CheatState): boolean {
  return CHEAT_KEYS.some((key) => cheats[key]);
}

const NO_CHEATS: CheatState = { god: false, speed: false, jump: false, freeze: false, gad: false };

/* --------------------------------- racers --------------------------------- */

export interface BotPlan {
  dir: number;
  crouch: boolean;
  jump: number;
  act: number;
  s1: number;
  s2: number;
}

export interface Racer {
  seat: Seat;
  name: string;
  col: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  crouch: boolean;
  onGround: boolean;
  jumps: number;
  coyote: number;
  jbuf: number;
  prevJ: boolean;
  prevA: boolean;
  prevS1: boolean;
  prevS2: boolean;
  meter: number;
  alarms: number;
  kos: number;
  coins: number;
  scroll: boolean;
  gad: { smoke: number; stone: number };
  cpX: number;
  stun: number;
  respawn: boolean;
  stealCd: number;
  actCd: number;
  hidden: boolean;
  inSmoke: boolean;
  elim: boolean;
  finished: boolean;
  tk: number;
  run: number;
  flip: number;
  spdMul: number;
  bot: boolean;
  botT: number;
  plan: BotPlan;
  smokeCd: number;
}

export function createRacer(seat: Seat, x: number, name: string, bot = false): Racer {
  return {
    seat,
    name,
    col: SEAT_COLORS[seat] ?? SEAT_COLORS[0],
    x,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    face: 1,
    crouch: false,
    onGround: true,
    jumps: 0,
    coyote: 0,
    jbuf: 0,
    prevJ: false,
    prevA: false,
    prevS1: false,
    prevS2: false,
    meter: 0,
    alarms: 0,
    kos: 0,
    coins: 0,
    scroll: false,
    gad: { smoke: GADGET_MAX.smoke, stone: GADGET_MAX.stone },
    cpX: 70,
    stun: 0,
    respawn: false,
    stealCd: 0,
    actCd: 0,
    hidden: false,
    inSmoke: false,
    elim: false,
    finished: false,
    tk: -1,
    run: 0,
    flip: 0,
    spdMul: 1,
    bot,
    botT: 0,
    plan: { dir: 0, crouch: false, jump: 0, act: 0, s1: 0, s2: 0 },
    smokeCd: 0,
  };
}

/* --------------------------------- guards --------------------------------- */

export type GuardMode = "patrol" | "pause" | "invest" | "ko";

export interface Guard {
  id: number;
  x: number;
  a: number;
  b: number;
  dir: number;
  spd: number;
  faceA: number;
  state: GuardMode;
  pauseT: number;
  investT: number;
  investX: number;
  alertT: number;
  koT: number;
}

export function createGuards(layout: LevelLayout): Guard[] {
  return layout.guards.map((g, id) => ({
    id,
    x: g.x,
    a: g.a,
    b: g.b,
    dir: g.dir,
    spd: g.spd,
    faceA: g.dir > 0 ? 0 : Math.PI,
    state: "patrol",
    pauseT: 0,
    investT: 0,
    investX: 0,
    alertT: 0,
    koT: 0,
  }));
}

/* -------------------------------- match state ------------------------------- */

export type MatchPhase = "count" | "run" | "end";
export type MatchKind = "solo" | "bot";

export interface Smoke {
  x: number;
  y: number;
  r: number;
  t: number;
}

export interface Stone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dead?: boolean;
}

export type MatchFxKind =
  | "dust"
  | "spark"
  | "poof"
  | "alarm"
  | "confetti"
  | "coin"
  | "scroll"
  | "checkpoint"
  | "jump"
  | "double-jump"
  | "smoke"
  | "stone";

export interface MatchFx {
  kind: MatchFxKind;
  x: number;
  y: number;
  color?: string;
}

export interface MatchState {
  phase: MatchPhase;
  kind: MatchKind;
  seed: number;
  levelNum: number;
  t: number;
  count: number;
  first: Seat;
  rel: [number, number];
  racers: [Racer | null, Racer | null];
  guards: Guard[];
  smokes: Smoke[];
  stones: Stone[];
  coinsTaken: Record<number, number>;
  scrollTaken: number;
  winner: number | null;
  cheated: boolean;
  events: string[];
  fx: MatchFx[];
  layout: LevelLayout;
  rnd: RandomFn;
  cheats: CheatState;
}

export interface MatchOptions {
  layout: LevelLayout;
  levelNum: number;
  kind: MatchKind;
  seed?: number;
  first?: Seat;
  cheats?: CheatState;
}

export function createMatch(options: MatchOptions): MatchState {
  const { layout, kind } = options;
  const seed = (options.seed ?? layout.seed) >>> 0;
  const rnd = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const first: Seat = options.first ?? (rnd() < 0.5 ? 0 : 1);
  const two = kind !== "solo";
  const racers: [Racer | null, Racer | null] = [
    createRacer(0, first === 0 ? 110 : 70, SEAT_NAMES[0]),
    two ? createRacer(1, first === 1 ? 110 : 70, SEAT_NAMES[1], kind === "bot") : null,
  ];
  return {
    phase: "count",
    kind,
    seed,
    levelNum: options.levelNum,
    t: 0,
    count: COUNTDOWN,
    first,
    rel: [first === 0 ? 0 : HEADSTART, first === 1 ? 0 : HEADSTART],
    racers,
    guards: createGuards(layout),
    smokes: [],
    stones: [],
    coinsTaken: {},
    scrollTaken: -1,
    winner: null,
    cheated: false,
    events: [],
    fx: [],
    layout,
    rnd,
    cheats: options.cheats ? { ...options.cheats } : freshCheats(),
  };
}

function pushFx(match: MatchState, fx: MatchFx): void {
  match.fx.push(fx);
  if (match.fx.length > 160) match.fx.splice(0, match.fx.length - 160);
}

function pushEvent(match: MatchState, text: string): void {
  match.events.push(text);
  if (match.events.length > 40) match.events.splice(0, match.events.length - 40);
}

/* ------------------------------ sight helpers ------------------------------ */

export function lightAt(layout: LevelLayout, x: number, y: number): boolean {
  return layout.lamps.some((l) => dist(x, y, l.x + 12, GROUND_Y - 70) < l.r);
}

export function losBlocked(layout: LevelLayout, x1: number, y1: number, x2: number, y2: number): boolean {
  for (const c of layout.crates) if (rayRectT(x1, y1, x2, y2, c) !== null) return true;
  for (const p of layout.plats) if (rayRectT(x1, y1, x2, y2, [p[0], p[1], p[2], 6]) !== null) return true;
  return false;
}

export function smokeBlocked(match: MatchState, x1: number, y1: number, x2: number, y2: number): boolean {
  return match.smokes.some((s) => rayCircleT(x1, y1, x2, y2, s.x, s.y, s.r) !== null);
}

/* -------------------------------- gameplay -------------------------------- */

function cheatsFor(match: MatchState, seat: Seat): CheatState {
  return seat === 0 ? match.cheats : NO_CHEATS;
}

export function physRacer(match: MatchState, r: Racer, input: InputState, dt: number): void {
  const ch = cheatsFor(match, r.seat);
  const L = match.layout;
  let inp = input;
  if (r.stun > 0) {
    r.stun -= dt;
    inp = emptyInput();
    if (r.stun <= 0 && r.respawn) {
      r.respawn = false;
      r.x = r.cpX;
      r.y = GROUND_Y;
      r.vy = 0;
      r.meter = 0;
      pushFx(match, { kind: "dust", x: r.x, y: r.y - 20, color: "#94a3b8" });
    }
  }
  const h = r.crouch ? 28 : 44;
  const spd = RUN_SPEED * (ch.speed ? 1.6 : 1) * (r.crouch ? 0.55 : 1) * r.spdMul;
  const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
  r.vx = dir * spd;
  if (dir) r.face = dir;
  r.crouch = Boolean(inp.c) && r.onGround;
  if (inp.j && !r.prevJ) r.jbuf = 0.12;
  r.prevJ = Boolean(inp.j);
  r.jbuf = Math.max(0, r.jbuf - dt);
  r.coyote = Math.max(0, r.coyote - dt);
  const jv = JUMP_V * (ch.jump ? 1.32 : 1);
  if (r.jbuf > 0 && r.stun <= 0) {
    if (r.onGround || r.coyote > 0) {
      r.vy = -jv;
      r.onGround = false;
      r.coyote = 0;
      r.jbuf = 0;
      r.jumps = 1;
      pushFx(match, { kind: "jump", x: r.x, y: r.y, color: "#334155" });
    } else if (r.jumps < 2) {
      r.vy = -jv * 0.92;
      r.jumps = 2;
      r.jbuf = 0;
      r.flip = 0.35;
      pushFx(match, { kind: "double-jump", x: r.x, y: r.y - 10, color: "#67e8f9" });
    }
  }
  const px0 = r.x;
  r.x = clamp(r.x + r.vx * dt, 12, L.W - 12);
  for (const c of L.crates) {
    if (r.x + PLAYER_W > c[0] && r.x - PLAYER_W < c[0] + c[2] && r.y > c[1] + 4 && r.y - h < c[1] + c[3]) {
      r.x = px0 <= c[0] ? c[0] - PLAYER_W : c[0] + c[2] + PLAYER_W;
    }
  }
  r.vy = Math.min(r.vy + GRAVITY * dt, 900);
  const py0 = r.y;
  r.y += r.vy * dt;
  const wasOn = r.onGround;
  r.onGround = false;
  if (r.vy >= 0) {
    let top = VIEW_H + 400;
    for (const g of L.grounds) if (r.x >= g[0] && r.x <= g[1]) top = Math.min(top, GROUND_Y);
    for (const c of L.crates) if (r.x + PLAYER_W > c[0] && r.x - PLAYER_W < c[0] + c[2] && py0 <= c[1] + 1) top = Math.min(top, c[1]);
    for (const p of L.plats) if (r.x + PLAYER_W > p[0] && r.x - PLAYER_W < p[0] + p[2] && py0 <= p[1] + 1) top = Math.min(top, p[1]);
    if (r.y >= top && py0 <= top + 1) {
      r.y = top;
      r.vy = 0;
      r.onGround = true;
      r.jumps = 0;
      r.coyote = 0.1;
    }
  }
  if (wasOn && !r.onGround && r.vy >= 0) r.coyote = 0.1;
  r.run += Math.abs(r.vx) * dt * 0.055;
  r.flip = Math.max(0, r.flip - dt);
  if (r.y > VIEW_H + 60 && !r.elim && !r.respawn) {
    // Guard the legacy re-arm: without it the fall kept resetting the stun
    // timer and the checkpoint respawn never fired.
    r.stun = 0.6;
    r.respawn = true;
    r.meter = Math.max(0, r.meter - 30);
    pushEvent(match, "Terpeleset! Kembali ke checkpoint.");
  }
}

export function stepGuard(match: MatchState, g: Guard, dt: number): void {
  if (g.state === "ko") {
    g.koT += dt;
    return;
  }
  if (match.cheats.freeze) return;
  g.alertT = Math.max(0, g.alertT - dt);
  const spd = g.spd * (g.alertT > 0 ? 1.45 : 1);
  if (g.state === "invest") {
    const dx = g.investX - g.x;
    if (Math.abs(dx) > 10) {
      g.dir = sgn(dx);
      g.x += g.dir * spd * 1.2 * dt;
    } else {
      g.investT -= dt;
      g.dir = Math.sin(g.investT * 5) > 0 ? 1 : -1;
      if (g.investT <= 0) g.state = "patrol";
    }
  } else if (g.state === "pause") {
    g.pauseT -= dt;
    g.dir = Math.sin(g.pauseT * 4) > 0 ? g.dir : -g.dir;
    if (g.pauseT <= 0) {
      g.dir = -g.dir;
      g.state = "patrol";
    }
  } else {
    if (g.x < g.a) g.dir = 1;
    else if (g.x > g.b) g.dir = -1;
    g.x += g.dir * spd * dt;
    if (g.x <= g.a || g.x >= g.b) {
      g.x = clamp(g.x, g.a, g.b);
      g.state = "pause";
      g.pauseT = 0.8 + match.rnd() * 0.8;
    }
  }
  const want = g.dir > 0 ? 0 : Math.PI;
  g.faceA += clamp(angDiff(want, g.faceA), -4 * dt, 4 * dt);
}

export interface GuardSight {
  lit: boolean;
  close: boolean;
}

export function guardSees(match: MatchState, g: Guard, r: Racer): GuardSight | null {
  if (r.hidden || r.elim || r.finished || r.stun > 0.5) return null;
  const range = 150 * (g.alertT > 0 ? 1.25 : 1) * (r.crouch ? 0.8 : 1);
  const tx = r.x;
  const ty = r.y - (r.crouch ? 12 : 26);
  const d = dist(g.x, GROUND_Y - 40, tx, ty);
  if (d > range) return null;
  if (Math.abs(angDiff(Math.atan2(ty - (GROUND_Y - 40), tx - g.x), g.dir > 0 ? 0 : Math.PI)) > 0.5) return null;
  if (losBlocked(match.layout, g.x, GROUND_Y - 40, tx, ty) || smokeBlocked(match, g.x, GROUND_Y - 40, tx, ty)) return null;
  return { lit: lightAt(match.layout, tx, ty), close: d < 70 };
}

export function takedownEligible(match: MatchState, g: Guard, r: Racer): boolean {
  const behind = (r.x - g.x) * g.dir < 0;
  return behind || g.state === "invest" || r.inSmoke || (r.seat === 0 && match.cheats.god);
}

export function caught(match: MatchState, r: Racer): void {
  r.alarms += 1;
  r.stun = 1;
  r.respawn = true;
  r.meter = 100;
  pushFx(match, { kind: "alarm", x: r.x, y: r.y - 20, color: "#f87171" });
  for (const g of match.guards) if (g.state !== "ko") g.alertT = 5;
  pushEvent(match, `${r.seat === 0 ? "Kamu" : r.name} tertangkap! (${r.alarms}/${ALARM_MAX})`);
  if (r.alarms >= ALARM_MAX) {
    r.elim = true;
    endMatch(match, match.kind === "solo" ? -1 : 1 - r.seat);
  }
}

export interface Rating {
  score: number;
  rank: "S" | "A" | "B" | "C";
}

export function rating(match: MatchState, r: Racer): Rating {
  const score = Math.max(0, Math.round(600 - match.t * 2 - r.alarms * 90 + r.kos * 15 + r.coins * 5));
  return { score, rank: score >= 450 ? "S" : score >= 300 ? "A" : score >= 150 ? "B" : "C" };
}

export function endMatch(match: MatchState, winner: number): void {
  if (match.phase === "end") return;
  match.winner = winner;
  match.phase = "end";
  if (winner === 0) pushFx(match, { kind: "confetti", x: match.layout.gate.x, y: GROUND_Y - 80 });
  pushEvent(match, winner === 0 ? "Misi selesai!" : winner < 0 ? "Misi gagal." : "Lawan menang.");
}

export function simRacer(match: MatchState, r: Racer, input: InputState, dt: number): void {
  if (!r || r.elim || r.finished) return;
  let inp = input;
  const rel = match.rel[r.seat];
  if (rel > 0) {
    match.rel[r.seat] = rel - dt;
    inp = emptyInput();
  }
  physRacer(match, r, inp, dt);
  r.actCd = Math.max(0, r.actCd - dt);
  r.stealCd = Math.max(0, r.stealCd - dt);
  r.smokeCd = Math.max(0, r.smokeCd - dt);
  const god = r.seat === 0 && match.cheats.god;
  const inf = r.seat === 0 && match.cheats.gad;
  r.inSmoke = match.smokes.some((s) => dist(r.x, r.y - 20, s.x, s.y) < s.r);
  const inBush = r.crouch && r.onGround && match.layout.bushes.some((b) => r.x > b.x && r.x < b.x + b.w);
  r.hidden = god || r.inSmoke || inBush;

  /* takedown */
  r.tk = -1;
  let near: Guard | null = null;
  for (const g of match.guards) {
    if (g.state === "ko") continue;
    const d = dist(r.x, r.y - 20, g.x, GROUND_Y - 20);
    if (d <= 46) {
      near = g;
      if (takedownEligible(match, g, r)) {
        r.tk = g.id;
        break;
      }
    }
  }
  if (inp.a && !r.prevA && r.actCd <= 0 && r.stun <= 0) {
    r.actCd = 0.3;
    if (r.tk >= 0) {
      const g = match.guards.find((q) => q.id === r.tk);
      if (g) {
        g.state = "ko";
        g.koT = 0;
        r.kos += 1;
        pushFx(match, { kind: "poof", x: g.x, y: GROUND_Y - 20, color: "#f87171" });
        pushEvent(match, r.seat === 0 ? "Takedown senyap! +15" : "Lawan melakukan takedown!");
      }
    } else if (near) {
      near.dir = sgn(r.x - near.x) || 1;
      near.state = "pause";
      near.pauseT = 0.5;
      r.meter = clamp(r.meter + 22, 0, 100);
      pushFx(match, { kind: "spark", x: near.x, y: GROUND_Y - 46, color: "#fbbf24" });
    }
  }
  r.prevA = Boolean(inp.a);

  /* gadgets */
  if (inp.s1 && !r.prevS1 && (r.gad.smoke > 0 || inf) && r.stun <= 0) {
    if (!inf) r.gad.smoke -= 1;
    match.smokes.push({ x: r.x, y: r.y - 20, r: 64, t: 5 });
    pushFx(match, { kind: "smoke", x: r.x, y: r.y - 20, color: "#cbd5e1" });
  }
  r.prevS1 = Boolean(inp.s1);
  if (inp.s2 && !r.prevS2 && (r.gad.stone > 0 || inf) && r.stun <= 0) {
    if (!inf) r.gad.stone -= 1;
    match.stones.push({ x: r.x + r.face * 10, y: r.y - 30, vx: r.face * 300, vy: -240 });
    pushFx(match, { kind: "stone", x: r.x, y: r.y - 30, color: "#cbd5e1" });
  }
  r.prevS2 = Boolean(inp.s2);

  /* detection */
  let rate = -30;
  if (!r.hidden) {
    for (const g of match.guards) {
      if (g.state === "ko") continue;
      const sight = guardSees(match, g, r);
      if (!sight) continue;
      let rt = sight.lit ? (r.crouch ? 38 : 70) : r.crouch ? 18 : 34;
      if (sight.close) rt += 14;
      rate = Math.max(rate, rt);
    }
  } else {
    rate = -45;
  }
  r.meter = clamp(r.meter + rate * dt, 0, 100);
  if (r.meter >= 100 && r.stun <= 0) caught(match, r);

  /* checkpoint */
  for (const cp of match.layout.cps) {
    if (r.x > cp && cp > r.cpX) {
      r.cpX = cp;
      if (r.seat === 0) {
        pushFx(match, { kind: "checkpoint", x: cp, y: GROUND_Y - 26, color: "#22d3ee" });
        pushEvent(match, "Checkpoint \u2714");
      }
    }
  }

  /* coins */
  for (const c of match.layout.coins) {
    if (match.coinsTaken[c.id] === undefined && dist(r.x, r.y - 22, c.x, c.y) < 20) {
      match.coinsTaken[c.id] = r.seat;
      r.coins += 1;
      pushFx(match, { kind: "coin", x: c.x, y: c.y, color: "#fde68a" });
    }
  }

  /* scroll & steal */
  const other = r.seat === 0 ? match.racers[1] : match.racers[0];
  if (match.scrollTaken < 0 && dist(r.x, r.y - 20, match.layout.scroll.x, match.layout.scroll.y - 14) < 28) {
    match.scrollTaken = r.seat;
    r.scroll = true;
    pushFx(match, { kind: "scroll", x: match.layout.scroll.x, y: match.layout.scroll.y - 14, color: "#fbbf24" });
    pushEvent(match, `${r.seat === 0 ? "Kamu" : r.name} mengambil gulungan!`);
  }
  if (other && !other.elim && other.scroll && !r.scroll && r.stealCd <= 0 && dist(r.x, r.y, other.x, other.y) < 32 && r.stun <= 0) {
    other.scroll = false;
    r.scroll = true;
    match.scrollTaken = r.seat;
    r.stealCd = 1.2;
    other.stun = Math.max(other.stun, 0.3);
    pushFx(match, { kind: "scroll", x: r.x, y: r.y - 24, color: "#fbbf24" });
    pushEvent(match, `${r.seat === 0 ? "Kamu" : r.name} merebut gulungan!`);
  }

  /* gate */
  if (r.scroll && r.onGround && Math.abs(r.x - match.layout.gate.x) < 34) {
    r.finished = true;
    endMatch(match, r.seat);
  }
}

/* --------------------------------- bot AI --------------------------------- */

export function botThink(match: MatchState, r: Racer, dt: number): InputState {
  const p = r.plan;
  const L = match.layout;
  r.botT -= dt;
  if (r.botT <= 0) {
    r.botT = 0.14 + match.rnd() * 0.16;
    const other = r.seat === 0 ? match.racers[1] : match.racers[0];
    const targetX = r.scroll ? L.gate.x : match.scrollTaken === 1 - r.seat && other ? other.x : L.scroll.x;
    let dir = Math.abs(targetX - r.x) < 18 ? 0 : sgn(targetX - r.x);
    let crouch = false;
    if (match.rnd() < 0.04) dir = 0;
    for (const g of match.guards) {
      if (g.state === "ko") continue;
      const d = Math.abs(g.x - r.x);
      const facingMe = sgn(r.x - g.x) === g.dir;
      if (d < 46 && takedownEligible(match, g, r)) p.act = 2;
      else if (d < 175 && facingMe && !r.hidden && !losBlocked(L, g.x, GROUND_Y - 40, r.x, r.y - 26)) {
        if (d < 95 && r.gad.smoke > 0 && r.smokeCd <= 0) {
          p.s1 = 2;
          r.smokeCd = 4;
        } else {
          dir = 0;
          crouch = true;
        }
      }
    }
    if (r.meter > 70 && !r.hidden) crouch = true;
    const ahead = r.x + (dir || r.face) * 36;
    const crateAhead = L.crates.some((c) => c[0] - 14 < ahead && r.x < c[0] + c[2] && c[1] < GROUND_Y - 18);
    const gapAhead = dir !== 0 && !groundAt(L, ahead);
    if (r.onGround && (crateAhead || gapAhead) && dir !== 0) p.jump = 2;
    const progress = (q: Racer | null): number => (q ? q.x + (q.scroll ? 1200 : 0) : 0);
    r.spdMul = clamp(1 + (progress(other) - progress(r)) / 4000, 0.92, 1.12);
    p.dir = dir;
    p.crouch = crouch;
  }
  if (!r.onGround && r.jumps === 1 && r.vy > 60 && !groundAt(L, r.x + r.face * 10)) p.jump = 2;
  const inp: InputState = { l: p.dir < 0, r: p.dir > 0, c: p.crouch, j: p.jump > 0, a: p.act > 0, s1: p.s1 > 0, s2: p.s2 > 0 };
  p.jump = Math.max(0, p.jump - 1);
  p.act = Math.max(0, p.act - 1);
  p.s1 = Math.max(0, p.s1 - 1);
  p.s2 = Math.max(0, p.s2 - 1);
  return inp;
}

/* --------------------------------- simulate -------------------------------- */

export function simulate(match: MatchState, dt: number, playerInput: InputState): void {
  match.t += dt;
  for (const s of match.smokes) s.t -= dt;
  match.smokes = match.smokes.filter((s) => s.t > 0);

  for (const st of match.stones) {
    st.vy += GRAVITY * dt;
    st.x += st.vx * dt;
    st.y += st.vy * dt;
    const top = groundTopAt(match.layout, st.x);
    if (st.y >= top) {
      st.dead = true;
      pushFx(match, { kind: "dust", x: st.x, y: top, color: "#e2e8f0" });
      for (const g of match.guards) {
        if (g.state !== "ko" && Math.abs(g.x - st.x) < 130) {
          g.state = "invest";
          g.investT = 3.2;
          g.investX = st.x;
        }
      }
    }
  }
  match.stones = match.stones.filter((s) => !s.dead && s.y < VIEW_H + 80);

  for (const g of match.guards) stepGuard(match, g, dt);
  match.guards = match.guards.filter((g) => g.state !== "ko" || g.koT < 0.7);

  const inputs: [InputState, InputState] = [playerInput, emptyInput()];
  if (match.kind === "bot" && match.racers[1]) inputs[1] = botThink(match, match.racers[1], dt);
  for (const r of match.racers) if (r) simRacer(match, r, inputs[r.seat], dt);
}

/** One frame of a match: countdown then simulation. Returns true once ended. */
export function stepMatch(match: MatchState, dt: number, playerInput: InputState): boolean {
  if (match.phase === "count") {
    match.count -= dt;
    if (match.count <= 0) match.phase = "run";
    return false;
  }
  if (match.phase === "run") {
    simulate(match, dt, playerInput);
    // endMatch() always sets both phase "end" and winner; reading winner
    // avoids TypeScript keeping the pre-call phase narrowing.
    return match.winner !== null;
  }
  return true;
}

/* ------------------------------ solvability probe ------------------------------ */

export interface BotProbeResult {
  won: boolean;
  time: number;
  x: number;
  alarms: number;
  scroll: boolean;
}

const PROBE_STEP = 1 / 60;
const PROBE_MAX_SECONDS = 120;

/**
 * Deterministic headless run driven by the legacy bot policy. Used by the
 * campaign validator to prove a level can actually be completed.
 */
export function botProbe(layout: LevelLayout): BotProbeResult {
  const match = createMatch({
    layout,
    levelNum: layout.levelNum,
    kind: "solo",
    seed: layout.seed,
    first: 0,
    cheats: freshCheats(),
  });
  match.phase = "run";
  match.count = 0;
  const racer = match.racers[0];
  if (!racer) return { won: false, time: 0, x: 0, alarms: 0, scroll: false };
  let elapsed = 0;
  while (match.phase === "run" && elapsed < PROBE_MAX_SECONDS) {
    simulate(match, PROBE_STEP, botThink(match, racer, PROBE_STEP));
    elapsed += PROBE_STEP;
  }
  return { won: match.winner === 0, time: match.t, x: racer.x, alarms: racer.alarms, scroll: racer.scroll };
}
