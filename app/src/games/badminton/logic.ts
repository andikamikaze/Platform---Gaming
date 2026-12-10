/*
 * Pure Badminton rules and shuttle physics, ported 1:1 from
 * Gaming/badminton.js. No Phaser, no DOM: shared by the play session,
 * the campaign validator and the unit tests.
 *
 * The court is 480x840 (portrait). The shuttle flies in 3D: x/y are the
 * court plane and z is height above it. Points are scored when the shuttle
 * lands, hits the net, or goes out; rally scoring uses target/win-by/cap.
 */

/* ------------------------------- geometry ------------------------------- */

export const W = 480;
export const H = 840;
/** Doubles court rectangle. */
export const CX0 = 70;
export const CX1 = 410;
export const CY0 = 70;
export const CY1 = 770;
/** Singles sidelines. */
export const SX0 = 92;
export const SX1 = 388;
/** Net line, net height and short service line. */
export const NET_Y = 420;
export const NET_Z = 78;
export const SSL = 100;

export const GRAV = 900;
export const DRAG = 0.0035;

export const TARGET = 11;
export const CAP = 15;
export const REACH = 58;
export const AI_REACH = 50;
export const SWING_CD_MS = 320;
export const HIT_MAX_Z = 170;
export const SMASH_MIN_Z = 112;
export const P_SPEED = 330;
export const AI_SPEED = 240;
export const X_MIN = 30;
export const X_MAX = W - 30;
export const CAMPAIGN_LEVELS = 100;

export type Seat = 0 | 1;
export type Side = "B" | "T";

/** Movement bounds for a player on each half (B = bottom, T = top). */
export const HALF: Record<Side, { lo: number; hi: number }> = {
  B: { lo: NET_Y + 26, hi: H - 28 },
  T: { lo: 42, hi: NET_Y - 26 },
};

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampHalf(side: Side, x: number, y: number): { x: number; y: number } {
  const half = HALF[side];
  return { x: clamp(x, X_MIN, X_MAX), y: clamp(y, half.lo, half.hi) };
}

/* -------------------------------- shots --------------------------------- */

export type ShotType = "clear" | "drop" | "smash" | "serve";
export type ShotChoice = "auto" | "clear" | "drop" | "smash";

export interface ShotProfile {
  /** Horizontal (net-plane) speed. */
  h: number;
  /** Upward speed. */
  u: number;
  /** Reference flight time. */
  t: number;
  /** Phaser tint for trails and swing arcs. */
  col: number;
  /** Swing animation duration in ms. */
  dur: number;
  /** Swing arc start/end angles. */
  a0: number;
  a1: number;
}

export const SHOTS: Record<ShotType, ShotProfile> = {
  clear: { h: 1000, u: 1100, t: 1.5, col: 0x7dd3fc, dur: 260, a0: 2.4, a1: -1.6 },
  drop: { h: 275, u: 375, t: 0.95, col: 0xfcd34d, dur: 200, a0: 1.2, a1: -0.5 },
  smash: { h: 1150, u: 0, t: 0.35, col: 0xf87171, dur: 120, a0: 2.0, a1: -2.2 },
  serve: { h: 1150, u: 1150, t: 1.42, col: 0xa7f3d0, dur: 220, a0: 0.9, a1: -0.9 },
};

export const SHOT_ORDER: readonly ShotChoice[] = ["auto", "clear", "drop", "smash"];

export function isShotChoice(value: unknown): value is ShotChoice {
  return typeof value === "string" && (SHOT_ORDER as readonly string[]).includes(value);
}

/* ------------------------------ shuttle -------------------------------- */

export interface Shuttle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seat that hit the shuttle last. */
  last: Seat;
  /** y from the previous step (net-crossing test). */
  prevY: number;
  live: boolean;
  serving: boolean;
  /** Seat that owns the top half of the court. */
  sideTop: Seat;
}

export function makeShuttle(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  last: Seat,
): Shuttle {
  return { x, y, z, vx, vy, vz, last, prevY: y, live: true, serving: false, sideTop: 0 };
}

export type ShuttleEvent =
  | { type: "net"; winner: Seat; x: number; y: number }
  | { type: "land"; winner: Seat; x: number; y: number; in: boolean };

/** One physics step. Returns null while the shuttle is still flying. */
export function stepShuttle(
  shuttle: Shuttle,
  dtMs: number,
  grav = GRAV,
  drag = DRAG,
): ShuttleEvent | null {
  const dt = Math.min(dtMs, 40) / 1000;
  shuttle.vz -= grav * dt;
  const speed = Math.hypot(shuttle.vx, shuttle.vy, shuttle.vz);
  const damping = Math.max(0, 1 - drag * speed * dt);
  shuttle.vx *= damping;
  shuttle.vy *= damping;
  shuttle.vz *= damping;
  shuttle.prevY = shuttle.y;
  shuttle.x += shuttle.vx * dt;
  shuttle.y += shuttle.vy * dt;
  shuttle.z += shuttle.vz * dt;

  if (
    (shuttle.prevY - NET_Y) * (shuttle.y - NET_Y) < 0 &&
    shuttle.z < NET_Z
  ) {
    shuttle.y = NET_Y;
    shuttle.live = false;
    return { type: "net", winner: (1 - shuttle.last) as Seat, x: shuttle.x, y: NET_Y };
  }
  if (shuttle.z <= 0) {
    shuttle.z = 0;
    shuttle.live = false;
    const topOwner = shuttle.sideTop;
    const landOwner = shuttle.y < NET_Y ? topOwner : ((1 - topOwner) as Seat);
    const inCourt = shuttle.x >= SX0 && shuttle.x <= SX1 && shuttle.y >= CY0 && shuttle.y <= CY1;
    const oppSide = landOwner !== shuttle.last;
    const shortServe = shuttle.serving && oppSide && Math.abs(shuttle.y - NET_Y) < SSL;
    const winner = (oppSide && inCourt && !shortServe ? shuttle.last : (1 - shuttle.last)) as Seat;
    return { type: "land", winner, x: shuttle.x, y: shuttle.y, in: inCourt && !shortServe };
  }
  return null;
}

/**
 * Applies a shot: direction, power and target aim. Returns the shot type that
 * was actually played (a smash downgrades to a clear when it is not possible).
 */
export function resolveShot(
  shuttle: Shuttle,
  type: ShotType,
  by: Seat,
  aimX: number,
  sideTop: Seat,
  aimY: number | null = null,
  grav = GRAV,
  drag = DRAG,
): ShotType {
  const dir = by === sideTop ? 1 : -1;
  const dist = Math.abs(shuttle.y - NET_Y);
  let actual = type;
  if (actual === "smash" && (shuttle.z < SMASH_MIN_Z || dist > 170)) actual = "clear";
  const profile = SHOTS[actual];
  let vz = profile.u;
  if (actual === "smash") {
    // Adaptive smash: skim ~18px above the tape, downgrade when impossible.
    const t = dist / (profile.h * 0.72);
    vz = Math.max(-650, Math.min(-80, (NET_Z + 18 - shuttle.z) / t - 0.5 * grav * t));
  }
  const vx = Math.max(-300, Math.min(300, (aimX - shuttle.x) * 2.4));
  let vy = profile.h * dir;
  if (aimY !== null && actual !== "smash") {
    // Pick the y speed that lands the shuttle closest to the target.
    const lo = profile.h * 0.35;
    const hi = profile.h * 1.9;
    let bestMag = profile.h;
    let bestErr = Infinity;
    for (let i = 0; i <= 12; i += 1) {
      const mag = lo + ((hi - lo) * i) / 12;
      const sim = makeShuttle(shuttle.x, shuttle.y, shuttle.z, vx, mag * dir, vz, by);
      sim.serving = actual === "serve";
      sim.sideTop = sideTop;
      let guard = 0;
      while (sim.live && guard++ < 600) {
        const ev = stepShuttle(sim, 16, grav, drag);
        if (ev) {
          const err = ev.type === "land" ? Math.abs(ev.y - aimY) : 1000;
          if (err < bestErr) {
            bestErr = err;
            bestMag = mag;
          }
          break;
        }
      }
    }
    vy = bestMag * dir;
  }
  shuttle.vx = vx;
  shuttle.vy = vy;
  shuttle.vz = vz;
  shuttle.last = by;
  shuttle.serving = actual === "serve";
  shuttle.sideTop = sideTop;
  return actual;
}

/** Picks a shot from the shuttle's height and distance to the net. */
export function autoShot(shuttle: Shuttle, r: number): ShotType {
  const dist = Math.abs(shuttle.y - NET_Y);
  if (shuttle.z >= SMASH_MIN_Z && dist <= 150) {
    return r < 0.55 ? "smash" : r < 0.8 ? "drop" : "clear";
  }
  if (dist <= 160 && shuttle.z >= 55) return r < 0.55 ? "drop" : "clear";
  return "clear";
}

/** Rally-scoring winner: 0, 1, or null while the match continues. */
export function pointsWon(
  a: number,
  b: number,
  target = TARGET,
  cap = CAP,
  winBy = 2,
): Seat | null {
  if (a >= target && a - b >= winBy) return 0;
  if (b >= target && b - a >= winBy) return 1;
  if (a >= cap) return 0;
  if (b >= cap) return 1;
  return null;
}

/** Headless landing prediction used by the renderer, the AI and hints. */
export function predictLanding(
  shuttle: Shuttle,
  sideTop: Seat,
  grav = GRAV,
  drag = DRAG,
): { x: number; y: number; in: boolean } | null {
  if (!shuttle.live) return null;
  const sim = makeShuttle(
    shuttle.x,
    shuttle.y,
    shuttle.z,
    shuttle.vx,
    shuttle.vy,
    shuttle.vz,
    shuttle.last,
  );
  sim.serving = shuttle.serving;
  sim.sideTop = sideTop;
  let guard = 0;
  while (sim.live && guard++ < 900) {
    const ev = stepShuttle(sim, 16, grav, drag);
    if (ev) return ev.type === "land" ? { x: ev.x, y: ev.y, in: ev.in } : null;
  }
  return null;
}

/* ------------------------------- levels -------------------------------- */

export interface BadmintonAi {
  speed: number;
  reach: number;
  think: number;
  miss: number;
  aimErr: number;
}

export interface BadmintonShuttleMods {
  dragMul: number;
  gravMul: number;
}

/** One campaign tuning entry (handcrafted or generated endless). */
export interface BadmintonLevel {
  id: number;
  name: string;
  target: number;
  cap: number;
  winBy: number;
  ai: BadmintonAi;
  shuttle: BadmintonShuttleMods;
  /** Starting score: [you, bot]. */
  start: [number, number];
  note: string;
  endless?: boolean;
}

export function clampLevelNum(n: number): number {
  const v = Math.floor(Number(n) || 1);
  return v < 1 ? 1 : v;
}

/**
 * Deterministic endless generator for level 101+, ported from the legacy
 * game. Difficulty scales gently and loops arena modifiers for variety.
 */
export function generateEndlessLevel(num: number): BadmintonLevel {
  const n = clampLevelNum(num);
  const k = n - 100;
  const cycle = (k - 1) % 10;
  const tier = Math.floor((k - 1) / 10);
  const speed = Math.min(470, 395 + k * 1.2 + tier * 2);
  const reach = Math.min(72, 65 + Math.floor(k / 6));
  const think = Math.max(70, 105 - k * 0.5 - tier);
  const miss = Math.max(0, 0.001 - k * 0.00002);
  const aimErr = Math.max(1, 3 - k * 0.03);
  const target = 11 + (cycle >= 7 ? 2 : 0) + (tier >= 5 ? 2 : 0);
  const cap = target + 4;
  const winBy = cycle === 6 ? 1 : 2;
  const mods: BadmintonShuttleMods[] = [
    { dragMul: 1.0, gravMul: 1.0 },
    { dragMul: 0.95, gravMul: 1.0 },
    { dragMul: 1.08, gravMul: 0.96 },
    { dragMul: 0.92, gravMul: 1.05 },
    { dragMul: 1.0, gravMul: 1.0 },
    { dragMul: 0.94, gravMul: 1.02 },
    { dragMul: 1.1, gravMul: 0.94 },
    { dragMul: 0.9, gravMul: 1.06 },
    { dragMul: 1.0, gravMul: 1.0 },
    { dragMul: 0.97, gravMul: 1.01 },
  ];
  const startDown = cycle === 4 ? Math.min(6, 2 + Math.floor(tier / 2)) : 0;
  return {
    id: n,
    name: `Endless ${n}`,
    target,
    cap,
    winBy,
    ai: { speed, reach, think, miss, aimErr },
    shuttle: mods[cycle] ?? { dragMul: 1, gravMul: 1 },
    start: [0, startDown],
    note: `Endless challenge (tier ${tier + 1}).`,
    endless: true,
  };
}

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: BadmintonLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 30) {
    problems.push(`Target ${level.target} must be an integer between 1 and 30.`);
  }
  if (!Number.isInteger(level.cap) || level.cap < level.target || level.cap > 30) {
    problems.push(`Cap ${level.cap} must be an integer >= target and <= 30.`);
  }
  if (level.winBy !== 1 && level.winBy !== 2) problems.push(`Win-by ${level.winBy} must be 1 or 2.`);
  const [me, op] = level.start;
  if (!Number.isInteger(me) || me < 0 || me >= level.cap) problems.push(`Start score ${me} is out of range.`);
  if (!Number.isInteger(op) || op < 0 || op >= level.cap) problems.push(`Opponent start ${op} is out of range.`);
  if (!finite(level.ai.speed) || level.ai.speed < 100 || level.ai.speed > 480) {
    problems.push(`AI speed ${level.ai.speed} is out of range.`);
  }
  if (!finite(level.ai.reach) || level.ai.reach < 30 || level.ai.reach > 80) {
    problems.push(`AI reach ${level.ai.reach} is out of range.`);
  }
  if (!finite(level.ai.think) || level.ai.think < 60 || level.ai.think > 600) {
    problems.push(`AI think time ${level.ai.think} is out of range.`);
  }
  if (!finite(level.ai.miss) || level.ai.miss < 0 || level.ai.miss > 1) {
    problems.push(`AI miss chance ${level.ai.miss} is out of range.`);
  }
  if (!finite(level.ai.aimErr) || level.ai.aimErr < 0 || level.ai.aimErr > 100) {
    problems.push(`AI aim error ${level.ai.aimErr} is out of range.`);
  }
  if (!finite(level.shuttle.dragMul) || level.shuttle.dragMul < 0.8 || level.shuttle.dragMul > 1.2) {
    problems.push(`Shuttle drag multiplier ${level.shuttle.dragMul} is out of range.`);
  }
  if (!finite(level.shuttle.gravMul) || level.shuttle.gravMul < 0.8 || level.shuttle.gravMul > 1.2) {
    problems.push(`Shuttle gravity multiplier ${level.shuttle.gravMul} is out of range.`);
  }
  if (!level.note.trim()) problems.push("Level note is empty.");
  return problems;
}

/**
 * A level is solvable when it is structurally valid and the match is not
 * already decided against the player: there is a scoring path where the
 * player takes every remaining point and wins.
 */
export function isLevelSolvable(level: BadmintonLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  let me = level.start[0];
  const op = level.start[1];
  let guard = 0;
  while (pointsWon(me, op, level.target, level.cap, level.winBy) === null && guard++ < 100) {
    me += 1;
  }
  return pointsWon(me, op, level.target, level.cap, level.winBy) === 0;
}

/** Legacy mulberry32 seeded RNG (used by tests and deterministic helpers). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
