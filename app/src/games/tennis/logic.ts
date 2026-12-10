/*
 * Pure tennis rules, ball physics and level tuning, ported from
 * Gaming/tennis.js. No Phaser, no DOM: shared by the match session, the
 * campaign validator and the unit tests.
 *
 * The court is 600x800 (portrait). x/y are the court plane and z is the
 * ball height. The ball is integrated ballistically with an exact bounce
 * time, and points are decided by bounces, the net and out-of-court rules.
 */

/* ------------------------------- geometry ------------------------------- */

export const C = {
  W: 600,
  H: 800,
  x0: 100,
  x1: 500,
  y0: 50,
  y1: 750,
  netY: 400,
  netH: 24,
  srvY0: 190,
  srvY1: 610,
  cx: 300,
} as const;

/** Ball gravity (court units per second squared). */
export const G = 700;

export const PT = ["0", "15", "30", "40"] as const;
export const REACH = 46;
export const CPU_REACH = 42;
export const PSPEED = 165;
export const SWING_T = 0.24;
export const TOSS_T = 0.3;
export const CHARGE_TIME = 0.95;
/** Green power zone for a serve. */
export const SWEET: readonly [number, number] = [0.45, 0.85];
export const CAMPAIGN_LEVELS = 100;

export type Seat = 0 | 1;
export type ShotMod = "lob" | "drop" | null;
export type HitKind = "drive" | "smash" | "lob" | "drop";
export type BallKind = "serve" | HitKind;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/* ------------------------------- surfaces ------------------------------- */

export type SurfaceId = "hard" | "clay" | "grass";

export interface Surface {
  id: SurfaceId;
  label: string;
  /** Bounce restitution. */
  rest: number;
  /** Horizontal friction after a bounce. */
  fric: number;
  /** Phaser colour for the court. */
  court: number;
  apron: number;
}

export const HARD: Surface = { id: "hard", label: "Hard", rest: 0.62, fric: 0.94, court: 0x5b9e7d, apron: 0x4b8a6c };
export const CLAY: Surface = { id: "clay", label: "Clay", rest: 0.7, fric: 0.9, court: 0xc98a5e, apron: 0xb3744c };
export const GRASS: Surface = { id: "grass", label: "Grass", rest: 0.55, fric: 0.97, court: 0x63a86e, apron: 0x52945d };
export const SURFACES: readonly Surface[] = [HARD, CLAY, GRASS];

export function surfaceById(id: string): Surface {
  return SURFACES.find((surface) => surface.id === id) ?? HARD;
}

/* --------------------------------- rng ---------------------------------- */

/** Legacy mulberry32-style seeded RNG. Never Math.random in level data. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------- physics ------------------------------- */

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface StepResult {
  b: Ball;
  bounced: boolean;
  netHit: boolean;
  crossed: boolean;
  /** Bounce position when `bounced` is true. */
  bx: number;
  by: number;
}

/*
 * Exact ballistic integration plus the exact bounce time inside the step.
 * This is what fixes the old Euler drift, so serves land exactly on target.
 */
export function stepBall(ball: Ball, dt: number, surf: Surface = HARD): StepResult {
  const rest = surf.rest;
  const fric = surf.fric;
  const px = ball.x;
  const py = ball.y;
  const pz = ball.z;
  let vx = ball.vx;
  let vy = ball.vy;
  let vz = ball.vz;
  let x: number;
  let y: number;
  let z: number;
  let bounced = false;
  let bx = 0;
  let by = 0;

  const disc = vz * vz + 2 * G * pz;
  let tHit = -1;
  if (disc >= 0) {
    const th = (vz + Math.sqrt(disc)) / G;
    if (th > 0 && th <= dt && (pz > 0 || vz < 0)) tHit = th;
  }

  if (tHit >= 0) {
    x = px + vx * tHit;
    y = py + vy * tHit;
    bx = x;
    by = y;
    const vzh = vz - G * tHit;
    vz = -vzh * rest;
    vx *= fric;
    vy *= fric;
    const r = dt - tHit;
    x += vx * r;
    y += vy * r;
    z = Math.max(0, vz * r - 0.5 * G * r * r);
    vz -= G * r;
    bounced = true;
  } else {
    x = px + vx * dt;
    y = py + vy * dt;
    z = pz + vz * dt - 0.5 * G * dt * dt;
    vz -= G * dt;
    if (z < 0) {
      z = 0;
      vz = 0;
      bounced = true;
      bx = x;
      by = y;
    }
  }

  let netHit = false;
  let crossed = false;
  if (py !== y && (py - C.netY) * (y - C.netY) <= 0) {
    crossed = true;
    const t = Math.abs(py - C.netY) / Math.abs(y - py);
    if (pz + (z - pz) * t < C.netH) netHit = true;
  }
  return { b: { x, y, z, vx, vy, vz }, bounced, netHit, crossed, bx, by };
}

/** Where and when the ball will touch the ground. */
export function landPos(ball: Ball): { x: number; y: number; t: number } {
  if (ball.z <= 0 && ball.vz <= 0) return { x: ball.x, y: ball.y, t: 0 };
  const disc = ball.vz * ball.vz + 2 * G * ball.z;
  const t = (ball.vz + Math.sqrt(Math.max(0, disc))) / G;
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t, t };
}

/** Initial velocity that carries the ball from (x,y,z) to (tx,ty) in T seconds. */
export function flightTo(x: number, y: number, z: number, tx: number, ty: number, T: number): Ball {
  return { x, y, z, vx: (tx - x) / T, vy: (ty - y) / T, vz: 0.5 * G * T - z / T };
}

export function zAtNet(flight: Ball): number {
  if (flight.vy === 0) return 999;
  const t = Math.abs(flight.y - C.netY) / Math.abs(flight.vy);
  return flight.z + flight.vz * t - 0.5 * G * t * t;
}

/** Raises the flight time until the ball clears the net (lob / drop / serve). */
export function ensureClear(flight: Ball, tx: number, ty: number): Ball {
  let T = flight.vy !== 0 ? Math.abs((ty - flight.y) / flight.vy) : 1;
  let f = flight;
  for (let i = 0; i < 10; i += 1) {
    if (zAtNet(f) >= C.netH + 6) break;
    T += 0.06;
    f = flightTo(f.x, f.y, f.z, tx, ty, T);
  }
  return f;
}

/** Shot variation: drive / smash / lob / drop (the animation follows kind). */
export function hitBall(
  x: number,
  y: number,
  z: number,
  side: Seat,
  aimX: number,
  q: number,
  kind: HitKind,
): Ball {
  const a = clamp(aimX, -1.35, 1.35);
  const tx = C.cx + a * (C.x1 - C.cx - 22);
  let T: number;
  let ty: number;
  if (kind === "smash") {
    T = 0.72;
    ty = side === 0 ? 120 : 680;
  } else if (kind === "lob") {
    T = 1.6;
    ty = side === 0 ? 95 : 705;
  } else if (kind === "drop") {
    T = 1.05;
    ty = side === 0 ? C.netY - 58 : C.netY + 58;
  } else {
    T = 1.35 - 0.45 * q;
    ty = side === 0 ? 300 - 190 * q : 500 + 190 * q;
  }
  let f = flightTo(x, y, z, tx, ty, T);
  if (kind === "lob" || kind === "drop") f = ensureClear(f, tx, ty);
  return f;
}

/** Serve target inside the correct service box (near the net, not the baseline). */
export function serveTarget(server: Seat, p: number, aimX: number, boxLeft: boolean): { x: number; y: number } {
  const bx0 = boxLeft ? C.x0 : C.cx;
  const bx1 = boxLeft ? C.cx : C.x1;
  const cxb = (bx0 + bx1) / 2;
  const half = (bx1 - bx0) / 2;
  const depth = 0.26 + clamp(p, 0, 1) * 0.8;
  const netEdge = server === 0 ? C.netY - 10 : C.netY + 10;
  const lineY = server === 0 ? C.srvY0 : C.srvY1;
  return { x: cxb + clamp(aimX, -1, 1) * (half - 16), y: netEdge + (lineY - netEdge) * depth };
}

export function serveBall(
  server: Seat,
  p: number,
  aimX: number,
  boxLeft: boolean,
  noiseX = 0,
): Ball {
  const sx = C.cx + (boxLeft ? 26 : -26);
  const sy = server === 0 ? C.y1 - 30 : C.y0 + 30;
  const t = serveTarget(server, p, aimX, boxLeft);
  const tx = t.x + noiseX;
  const ty = t.y;
  const T = 1.02 - 0.34 * clamp(p, 0, 1);
  return ensureClear(flightTo(sx, sy, 30, tx, ty, T), tx, ty);
}

export function isIn(x: number, y: number): boolean {
  if (x < C.x0 || x > C.x1 || y < C.y0 || y > C.y1) return false;
  return Math.abs(y - C.netY) > 8;
}

export function inServiceBox(x: number, y: number, recvSide: Seat, boxLeft: boolean): boolean {
  const bx0 = boxLeft ? C.x0 : C.cx;
  const bx1 = boxLeft ? C.cx : C.x1;
  if (x < bx0 || x > bx1) return false;
  return recvSide === 1 ? y >= C.srvY0 && y <= C.netY - 6 : y >= C.netY + 6 && y <= C.srvY1;
}

/** Which half of the court a point is on: 1 = top, 0 = bottom. */
export function sideOf(y: number): Seat {
  return y < C.netY ? 1 : 0;
}

/* -------------------------------- scoring ------------------------------- */

export interface ScoreState {
  pts: [number, number];
  games: [number, number];
  server: Seat;
}

export interface ScoreResult {
  g: ScoreState;
  ev: "point" | "game";
  /** Winning seat when the set is over, otherwise -1. */
  setWin: number;
}

/*
 * Tennis scoring: points -> game -> set. Target games (default 4), win by
 * two, sudden death at target..target.
 */
export function scorePoint(g: ScoreState, w: Seat, target = 4): ScoreResult {
  const tg = target || 4;
  const pts: [number, number] = [g.pts[0], g.pts[1]];
  const games: [number, number] = [g.games[0], g.games[1]];
  const other = (1 - w) as Seat;
  pts[w] += 1;
  let ev: "point" | "game" = "point";
  if (pts[w] >= 4 && pts[w] - pts[other] >= 2) {
    games[w] += 1;
    pts[0] = 0;
    pts[1] = 0;
    ev = "game";
  }
  let setWin = -1;
  if (ev === "game") {
    if ((games[w] >= tg && games[w] - games[other] >= 2) || games[w] === tg + 1) setWin = w;
  }
  const server: Seat = ev === "game" ? ((1 - g.server) as Seat) : g.server;
  return { g: { pts, games, server }, ev, setWin };
}

export function pointLabel(pts: readonly [number, number]): [string, string] {
  const a = pts[0];
  const b = pts[1];
  let la: string = PT[Math.min(a, 3)] ?? "40";
  let lb: string = PT[Math.min(b, 3)] ?? "40";
  if (a >= 3 && b >= 3) {
    if (a === b) {
      la = "40";
      lb = "40";
    } else if (a > b) {
      la = "A";
      lb = "40";
    } else {
      la = "40";
      lb = "A";
    }
  }
  return [la, lb];
}

/* -------------------------------- levels -------------------------------- */

export interface TennisLevel {
  id: number;
  name: string;
  surf: string;
  target: number;
  speed: number;
  reaction: number;
  error: number;
  aggr: number;
  lob: number;
  drop: number;
  serveErr: number;
  style: string;
  endless?: boolean;
}

/* The legacy generator only ships beatable opponents:
   bot speed below the player's, with floors on error and reaction. */
export function levelBeatable(level: TennisLevel): boolean {
  return (
    level.speed < PSPEED * 0.98 &&
    level.error >= 0.06 &&
    level.reaction >= 0.1 &&
    level.serveErr >= 0.04 &&
    level.target <= 5
  );
}

/** Deterministic endless generator for 101+ (seeded, never Math.random). */
export function generateLevel(num: number, seed: number): TennisLevel {
  const n = Math.max(1, Math.floor(Number(num) || 1));
  let s = seed >>> 0;
  for (let i = 0; i < 8; i += 1) {
    const r = seededRng(s);
    const d = Math.min(n, 12);
    const surf = SURFACES[Math.floor(r() * SURFACES.length)] ?? HARD;
    const speed = clamp(118 + d * 4.5 + r() * 12, 118, 160);
    const reaction = clamp(0.34 - d * 0.015 + r() * 0.05, 0.12, 0.38);
    const error = clamp(0.24 - d * 0.013 + r() * 0.04, 0.07, 0.26);
    const aggr = clamp(0.25 + d * 0.04 + r() * 0.25, 0.2, 0.85);
    const lob = r() * 0.3;
    const drop = r() * 0.25;
    const serveErr = clamp(0.14 - d * 0.008 + r() * 0.05, 0.05, 0.16);
    let style = "Baseliner";
    if (aggr > 0.6) style = "Net Rusher";
    else if (lob > 0.2) style = "Moonballer";
    else if (error < 0.12) style = "Counterpuncher";
    const level: TennisLevel = {
      id: n,
      name: `Endless ${n}`,
      surf: surf.id,
      target: 4,
      speed,
      reaction,
      error,
      aggr,
      lob,
      drop,
      serveErr,
      style,
      endless: true,
    };
    if (levelBeatable(level)) return level;
    s = (s + 0x9e3779b9) >>> 0;
  }
  return {
    id: n,
    name: `Endless ${n}`,
    surf: "hard",
    target: 4,
    speed: 118,
    reaction: 0.35,
    error: 0.24,
    aggr: 0.3,
    lob: 0.1,
    drop: 0.1,
    serveErr: 0.14,
    style: "Baseliner",
    endless: true,
  };
}

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: TennisLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!SURFACES.some((surface) => surface.id === level.surf)) {
    problems.push(`Unknown surface "${level.surf}".`);
  }
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 7) {
    problems.push(`Target ${level.target} must be an integer between 1 and 7 games.`);
  }
  if (!finite(level.speed) || level.speed < 80 || level.speed > 400) {
    problems.push(`Bot speed ${level.speed} is out of range.`);
  }
  if (!finite(level.reaction) || level.reaction < 0.05 || level.reaction > 0.8) {
    problems.push(`Bot reaction ${level.reaction} is out of range.`);
  }
  if (!finite(level.error) || level.error < 0.02 || level.error > 0.6) {
    problems.push(`Bot error ${level.error} is out of range.`);
  }
  for (const [key, value] of [
    ["aggression", level.aggr],
    ["lob", level.lob],
    ["drop", level.drop],
  ] as const) {
    if (!finite(value) || value < 0 || value > 1) problems.push(`Bot ${key} ${value} must be 0..1.`);
  }
  if (!finite(level.serveErr) || level.serveErr < 0.01 || level.serveErr > 0.5) {
    problems.push(`Bot serve error ${level.serveErr} is out of range.`);
  }
  if (!level.style.trim()) problems.push("Level style is empty.");
  return problems;
}

/**
 * A level is solvable when it is structurally valid, the bot is beatable and
 * the player can still win the set by taking every remaining point (the
 * campaign starts at 0-0, so this is a real scoring walk, not a shortcut).
 */
export function isLevelSolvable(level: TennisLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  if (!levelBeatable(level)) return false;
  let state: ScoreState = { pts: [0, 0], games: [0, 0], server: 1 };
  for (let guard = 0; guard < 200; guard += 1) {
    const result = scorePoint(state, 0, level.target);
    if (result.setWin === 0) return true;
    if (result.setWin === 1) return false;
    state = result.g;
  }
  return false;
}
