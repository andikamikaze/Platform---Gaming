/*
 * Pure carrom rules, physics and AI, ported from Gaming/carrom.js.
 * No Phaser, no DOM: the scene renders this state and the tests drive it
 * headlessly.
 */

export type Side = "w" | "b";
export type CoinColor = "white" | "black" | "queen";
export type BodyColor = CoinColor | "striker";
export type RandomFn = () => number;

export const BOARD = 440;
export const WALL = 10;
export const R_COIN = 9;
export const R_STR = 12;
export const M_COIN = 1;
export const M_STR = 2.2;
export const FRICTION = 0.985;
export const STOP_V = 9;
export const REST_WALL = 0.72;
export const REST_HIT = 0.95;
export const DT = 1 / 60;
export const POCKET_R = 19;
export const BASE_X_MIN = 70;
export const BASE_X_MAX = 370;
export const N_COINS = 9;

export const POCKETS: readonly (readonly [number, number])[] = [
  [30, 30],
  [410, 30],
  [30, 410],
  [410, 410],
];

export const BASE_Y: Readonly<Record<Side, number>> = { w: 398, b: 42 };

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
  color: BodyColor;
  pocketed: boolean;
  queen: boolean;
}

export interface Objective {
  type: "pocket" | "win";
  color?: "white" | "black";
  count?: number;
  target?: "queen";
  needQueen?: boolean;
}

export interface AiParams {
  err: number;
  powMin: number;
  powVar: number;
}

export interface LevelCoin {
  x: number;
  y: number;
  c: CoinColor;
  q?: boolean;
}

export interface CarromLevel {
  id: number;
  name: string;
  mode: "trick" | "duel";
  coins: LevelCoin[];
  objective: Objective;
  shots: number | null;
  ai: AiParams | null;
  turn: Side;
  note: string;
  endless?: boolean;
}

export interface Scores {
  w: number;
  b: number;
}

export interface CarromState {
  coins: Body[];
  striker: Body;
  turn: Side;
  turnId: number;
  phase: "aim" | "sim" | "over";
  scores: Scores;
  winner: Side | null;
  note: string;
  levelId: number;
  levelName: string;
  levelMode: "trick" | "duel";
  shotsUsed: number;
  shotsLimit: number | null;
  objective: Objective;
  campaignResult?: "win" | "lose";
}

export interface AiAim {
  sx: number;
  angle: number;
  power: number;
}

export interface PathHit {
  coin: Body;
  x: number;
  y: number;
}

export interface PredictedPath {
  pts: [number, number][];
  hit: PathHit | null;
}

export function clampX(x: number): number {
  return Math.max(BASE_X_MIN, Math.min(BASE_X_MAX, x));
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function mkBody(x: number, y: number, r: number, m: number, color: BodyColor): Body {
  return { x, y, vx: 0, vy: 0, r, m, color, pocketed: false, queen: false };
}

/** Fixed standard layout: queen center, ring of 6, ring of 12. */
export function makeCoins(): Body[] {
  const coins: Body[] = [];
  const queen = mkBody(220, 220, R_COIN, M_COIN, "queen");
  queen.queen = true;
  coins.push(queen);
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    coins.push(
      mkBody(220 + 20 * Math.cos(a), 220 + 20 * Math.sin(a), R_COIN, M_COIN, i % 2 ? "black" : "white"),
    );
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (Math.PI / 6) * i;
    coins.push(
      mkBody(220 + 41 * Math.cos(a), 220 + 41 * Math.sin(a), R_COIN, M_COIN, i % 2 ? "white" : "black"),
    );
  }
  return coins;
}

export function cloneCoins(specCoins: readonly LevelCoin[]): Body[] {
  return specCoins.map((coin) => {
    const body = mkBody(coin.x, coin.y, R_COIN, M_COIN, coin.q ? "queen" : coin.c);
    if (coin.q) body.queen = true;
    return body;
  });
}

export function makeStriker(side: Side): Body {
  return mkBody(220, BASE_Y[side], R_STR, M_STR, "striker");
}

export function countColor(coins: readonly Body[], color: "white" | "black"): number {
  return coins.filter((coin) => !coin.queen && coin.color === color).length;
}

export function countPocketedColor(coins: readonly Body[], color: "white" | "black"): number {
  return coins.filter((coin) => coin.pocketed && !coin.queen && coin.color === color).length;
}

export function countPocketedQueen(coins: readonly Body[]): number {
  return coins.filter((coin) => coin.pocketed && coin.queen).length;
}

export function clearedCount(coins: readonly Body[], color: "white" | "black"): number {
  return coins.filter((coin) => coin.pocketed && !coin.queen && coin.color === color).length;
}

export function levelTargetCount(level: CarromLevel): number {
  const objective = level.objective;
  if (objective.type === "win") {
    return countColor(cloneCoins(level.coins), objective.color === "black" ? "black" : "white");
  }
  return Math.max(1, Number(objective.count) || 1);
}

export function isObjectiveMet(state: CarromState, level: CarromLevel): boolean {
  const objective = level.objective;
  if (objective.type === "win") {
    const color = objective.color === "black" ? "black" : "white";
    const total = state.coins.filter((coin) => !coin.queen && coin.color === color).length;
    return countPocketedColor(state.coins, color) >= total;
  }
  if (objective.type === "pocket") {
    const needQueen = Boolean(objective.needQueen) || objective.target === "queen";
    const queenOk = !needQueen || countPocketedQueen(state.coins) > 0;
    if (objective.target === "queen") {
      return countPocketedQueen(state.coins) >= (Number(objective.count) || 1);
    }
    const got =
      countPocketedColor(state.coins, objective.color === "black" ? "black" : "white") +
      (needQueen ? countPocketedQueen(state.coins) : 0);
    return got >= (Number(objective.count) || 1) && queenOk;
  }
  return false;
}

export function objectiveFailed(state: CarromState, level: CarromLevel): boolean {
  if (level.mode !== "trick") return false;
  if (isObjectiveMet(state, level)) return false;
  return (state.shotsUsed || 0) >= (Number(level.shots) || 1);
}

export function objectiveText(level: CarromLevel): string {
  const objective = level.objective;
  if (objective.type === "win") return "Win the duel";
  if (objective.target === "queen") return `Pocket the queen in ${level.shots} shots`;
  const n = Number(objective.count) || 1;
  const base = `Pocket ${n} white coin${n === 1 ? "" : "s"}`;
  return level.shots ? `${base} in ${level.shots} shots` : base;
}

/** Legacy hash-based RNG. Deterministic for the endless generator. */
export function createSeededRandom(seed: number): RandomFn {
  let t = (Number(seed) || 1) >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pockets, then walls, then pairwise coin collisions. Mutates `bodies`. */
export function resolveHits(
  bodies: Body[],
  pocketRFor: (body: Body) => number = () => POCKET_R,
): void {
  for (const body of bodies) {
    if (body.pocketed) continue;
    const pocketR = pocketRFor(body);
    for (const pocket of POCKETS) {
      const dx = body.x - pocket[0];
      const dy = body.y - pocket[1];
      if (dx * dx + dy * dy < pocketR * pocketR) {
        body.pocketed = true;
        body.vx = 0;
        body.vy = 0;
        break;
      }
    }
  }
  for (const body of bodies) {
    if (body.pocketed) continue;
    const lo = WALL + body.r;
    const hi = BOARD - WALL - body.r;
    if (body.x < lo) {
      body.x = lo;
      body.vx = Math.abs(body.vx) * REST_WALL;
    } else if (body.x > hi) {
      body.x = hi;
      body.vx = -Math.abs(body.vx) * REST_WALL;
    }
    if (body.y < lo) {
      body.y = lo;
      body.vy = Math.abs(body.vy) * REST_WALL;
    } else if (body.y > hi) {
      body.y = hi;
      body.vy = -Math.abs(body.vy) * REST_WALL;
    }
  }
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    if (!a || a.pocketed) continue;
    for (let j = i + 1; j < bodies.length; j += 1) {
      const c = bodies[j];
      if (!c || c.pocketed) continue;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const rr = a.r + c.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const overlap = rr - d;
      const tm = 1 / a.m + 1 / c.m;
      a.x -= (nx * overlap * (1 / a.m)) / tm;
      a.y -= (ny * overlap * (1 / a.m)) / tm;
      c.x += (nx * overlap * (1 / c.m)) / tm;
      c.y += (ny * overlap * (1 / c.m)) / tm;
      const rv = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (rv > 0) {
        const impulse = ((1 + REST_HIT) * rv) / tm;
        a.vx -= (impulse * nx) / a.m;
        a.vy -= (impulse * ny) / a.m;
        c.vx += (impulse * nx) / c.m;
        c.vy += (impulse * ny) / c.m;
      }
    }
  }
}

/** One fixed 1/60 s physics tick (two sub-steps, then friction). */
export function stepPhysics(
  state: CarromState,
  pocketRFor: (body: Body) => number = () => POCKET_R,
): void {
  const bodies: Body[] = [state.striker, ...state.coins];
  for (let sub = 0; sub < 2; sub += 1) {
    for (const body of bodies) {
      if (body.pocketed || (body.vx === 0 && body.vy === 0)) continue;
      body.x += (body.vx * DT) / 2;
      body.y += (body.vy * DT) / 2;
    }
    resolveHits(bodies, pocketRFor);
  }
  for (const body of bodies) {
    if (body.pocketed || (body.vx === 0 && body.vy === 0)) continue;
    body.vx *= FRICTION;
    body.vy *= FRICTION;
    if (body.vx * body.vx + body.vy * body.vy < STOP_V * STOP_V) {
      body.vx = 0;
      body.vy = 0;
    }
  }
}

export function allStopped(state: CarromState): boolean {
  return [state.striker, ...state.coins].every(
    (body) => body.pocketed || (body.vx === 0 && body.vy === 0),
  );
}

export function shotVel(angle: number, power: number): { vx: number; vy: number } {
  const speed = 260 + power * 640;
  return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
}

/** AI plays black from the top baseline. */
export function aiAim(
  state: CarromState,
  rnd: RandomFn,
  err = 0.07,
  powMin = 0.62,
  powVar = 0.38,
): AiAim | null {
  const blacks = state.coins.filter((coin) => !coin.pocketed && coin.color === "black");
  if (!blacks.length) return null;
  const striker = state.striker;
  let best: { cost: number; sx: number; ix: number; iy: number } | null = null;
  for (const coin of blacks) {
    for (const pocket of POCKETS) {
      const dpx = pocket[0] - coin.x;
      const dpy = pocket[1] - coin.y;
      const dp = Math.hypot(dpx, dpy);
      if (!dp) continue;
      const ux = dpx / dp;
      const uy = dpy / dp;
      const ix = coin.x - ux * (coin.r + striker.r);
      const iy = coin.y - uy * (coin.r + striker.r);
      if (
        ix < WALL + striker.r ||
        ix > BOARD - WALL - striker.r ||
        iy < WALL + striker.r ||
        iy > BOARD - WALL - striker.r
      ) {
        continue;
      }
      const sx = clampX(ix);
      const cost = Math.hypot(ix - sx, iy - BASE_Y.b);
      if (!best || cost < best.cost) best = { cost, sx, ix, iy };
    }
  }
  if (!best) return { sx: 220, angle: Math.PI / 2, power: 0.8 };
  const angle = Math.atan2(best.iy - BASE_Y.b, best.ix - best.sx) + (rnd() - 0.5) * err;
  return { sx: best.sx, angle, power: powMin + rnd() * powVar };
}

/** Ray-march prediction for the aim-assist hint (max 2 wall bounces). */
export function predictPath(state: CarromState, angle: number, maxLen = 900): PredictedPath {
  let x = state.striker.x;
  let y = state.striker.y;
  let ux = Math.cos(angle);
  let uy = Math.sin(angle);
  const r = R_STR;
  const lo = WALL + r;
  const hi = BOARD - WALL - r;
  const pts: [number, number][] = [[x, y]];
  let remaining = maxLen;
  let bounces = 0;
  let hit: PathHit | null = null;
  while (remaining > 0 && bounces <= 2) {
    let tX = Infinity;
    let tY = Infinity;
    if (ux < 0) tX = (lo - x) / ux;
    else if (ux > 0) tX = (hi - x) / ux;
    if (uy < 0) tY = (lo - y) / uy;
    else if (uy > 0) tY = (hi - y) / uy;
    let tCoin = Infinity;
    let coinHit: Body | null = null;
    for (const coin of state.coins) {
      if (coin.pocketed) continue;
      const fx = x - coin.x;
      const fy = y - coin.y;
      const radius = r + coin.r;
      const b = fx * ux + fy * uy;
      const disc = b * b - (fx * fx + fy * fy - radius * radius);
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 1e-6 && t < tCoin) {
        tCoin = t;
        coinHit = coin;
      }
    }
    const t = Math.min(tX, tY, tCoin, remaining);
    x += ux * t;
    y += uy * t;
    remaining -= t;
    if (coinHit && t === tCoin) {
      pts.push([x, y]);
      hit = { coin: coinHit, x, y };
      break;
    }
    if (t === tX && tX <= tY) {
      pts.push([x, y]);
      ux = -ux;
      bounces += 1;
    } else if (t === tY) {
      pts.push([x, y]);
      uy = -uy;
      bounces += 1;
    } else {
      pts.push([x, y]);
      break;
    }
  }
  return { pts, hit };
}
