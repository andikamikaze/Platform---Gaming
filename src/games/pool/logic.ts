/*
 * Pure Pool (mini 8-ball) rules, physics, AI and level helpers. No Phaser, no
 * DOM: shared by the scene, the campaign validator and unit tests. Ported from
 * Gaming/pool.js.
 */

export const W = 480;
export const H = 300;
export const WALL = 20;
export const BR = 8.5;
export const PR = 14;
export const FOUL_MAX = 3;
export const SPEED_MIN = 130;
export const SPEED_RANGE = 540;
export const H_STEP = 1 / 120;
export const POCKET_CAPTURE = 12;

export interface Vec {
  x: number;
  y: number;
}

export const POCKETS: readonly Vec[] = [
  { x: WALL, y: WALL },
  { x: W / 2, y: 12 },
  { x: W - WALL, y: WALL },
  { x: WALL, y: H - WALL },
  { x: W / 2, y: H - 12 },
  { x: W - WALL, y: H - WALL },
];

export const BALL_COLORS: Readonly<Record<number, string>> = {
  0: "#f8fafc",
  1: "#fde047",
  2: "#3b82f6",
  3: "#ef4444",
  4: "#a78bfa",
  5: "#fb923c",
  6: "#4ade80",
  7: "#b45309",
  8: "#111827",
  9: "#fde047",
  10: "#3b82f6",
  11: "#ef4444",
  12: "#a78bfa",
  13: "#fb923c",
  14: "#4ade80",
  15: "#b45309",
};

export type RandomFn = () => number;
export type Group = "solids" | "stripes";
/** 0 = local player (solids), 1 = opponent/bot (stripes). */
export type Side = 0 | 1;

/** A live ball on the table. `dead` is only set during a physics step. */
export interface Ball {
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dead?: boolean;
}

/** A plain, serialisable ball position used by level data. */
export interface BallSpec {
  n: number;
  x: number;
  y: number;
}

export interface PoolTarget {
  type: "clear";
  solids: number;
  stripes: number;
}

export interface PoolLimits {
  shots: number;
  fouls: number;
}

/** One campaign level. Plain data only (levels are validated headlessly). */
export interface PoolLevelData {
  name: string;
  pattern: string;
  cue: Vec;
  spawn: readonly BallSpec[];
  target: PoolTarget;
  limits: PoolLimits;
  /** True for levels produced by the endless generator. */
  generator?: boolean;
}

export interface BestShot {
  score: number;
  angle: number;
  power: number;
  targetN: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rounds to 2 decimals, matching the legacy level coordinates. */
export function r2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isStripe(n: number): boolean {
  return n >= 9 && n <= 15;
}

export function groupOfSeat(seat: number): Group {
  return seat === 0 ? "solids" : "stripes";
}

export function inGroup(n: number, group: Group): boolean {
  return group === "solids" ? n >= 1 && n <= 7 : isStripe(n);
}

export function groupLabel(group: Group): string {
  return group === "solids" ? "Solid" : "Stripe";
}

/** Mulberry32: the seeded RNG used by the legacy endless generator. */
export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq <= 0 ? 0 : clamp(((px - x1) * dx + (py - y1) * dy) / lengthSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function pathClear(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  balls: readonly BallSpec[],
  ignore: readonly number[],
  clearance: number,
): boolean {
  for (const ball of balls) {
    if (ignore.includes(ball.n)) continue;
    if (segDist(ball.x, ball.y, x1, y1, x2, y2) < clearance) return false;
  }
  return true;
}

/**
 * A ball -> pocket line has to clear the cushion jaws, mirroring the gutter
 * rules used by physicsStep.
 */
export function pathLegal(x1: number, y1: number, x2: number, y2: number, pocket: Vec): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.ceil(length / 3));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const x = x1 + dx * t;
    const y = y1 + dy * t;
    if (Math.hypot(x - pocket.x, y - pocket.y) < 12) return true;
    const cornerY = y < WALL + 18 || y > H - WALL - 18;
    const cornerX = x < WALL + 18 || x > W - WALL - 18;
    const middleX = Math.abs(x - W / 2) < 16;
    if (x < WALL + BR && !cornerY) return false;
    if (x > W - WALL - BR && !cornerY) return false;
    if (y < WALL + BR && !(cornerX || middleX)) return false;
    if (y > H - WALL - BR && !(cornerX || middleX)) return false;
  }
  return false;
}

/** True when `ball` can be potted directly: a pocket with a clean, legal line. */
export function pottable(ball: BallSpec, balls: readonly BallSpec[]): boolean {
  for (const pocket of POCKETS) {
    let ux = pocket.x - ball.x;
    let uy = pocket.y - ball.y;
    const length = Math.hypot(ux, uy);
    if (length < 1) continue;
    ux /= length;
    uy /= length;
    if (!pathClear(ball.x, ball.y, pocket.x, pocket.y, balls, [ball.n, 0], 2 * BR - 1.5)) continue;
    if (!pathLegal(ball.x, ball.y, pocket.x, pocket.y, pocket)) continue;
    const gx = ball.x - ux * 2 * BR;
    const gy = ball.y - uy * 2 * BR;
    if (gx < WALL + BR + 1 || gx > W - WALL - BR - 1 || gy < WALL + BR + 1 || gy > H - WALL - BR - 1) continue;
    let free = true;
    for (const other of balls) {
      if (other.n === ball.n || other.n === 0) continue;
      if (Math.hypot(other.x - gx, other.y - gy) < 2 * BR + 1) {
        free = false;
        break;
      }
    }
    if (free) return true;
  }
  return false;
}

/** Classic triangle rack used when the generator cannot place balls. */
export function rackFallback(nums: readonly number[]): Ball[] {
  const axisX = 306;
  const centerY = H / 2;
  const dx = BR * 1.74;
  const dy = BR * 2.02;
  const balls: Ball[] = [
    { n: 0, x: 120, y: centerY, vx: 0, vy: 0 },
    { n: 8, x: axisX + 2 * dx, y: centerY, vx: 0, vy: 0 },
  ];
  const others = nums.filter((n) => n !== 8);
  let k = 0;
  for (let row = 0; row < 5; row += 1) {
    for (let i = 0; i <= row; i += 1) {
      if (row === 2 && i === 1) continue;
      if (k >= others.length) break;
      const n = others[k];
      k += 1;
      if (n === undefined) continue;
      balls.push({ n, x: axisX + row * dx, y: centerY + (i - row / 2) * dy, vx: 0, vy: 0 });
    }
  }
  return balls;
}

/**
 * Seeded endless generator. Balls are placed one at a time and every addition
 * must keep all balls directly pottable, so any removal order stays valid.
 */
export function generateLevel(seed: number, level: number, mode: "solo" | "bot"): Ball[] {
  const random = mulberry32(seed);
  const solidCount = Math.min(2 + level, 7);
  const stripeCount = mode === "solo" ? Math.min(1 + level, 7) : solidCount;
  const pick = (arr: readonly number[], k: number): number[] => {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const a = copy[i];
      const b = copy[j];
      if (a === undefined || b === undefined) continue;
      copy[i] = b;
      copy[j] = a;
    }
    return copy.slice(0, k);
  };
  const nums = [
    ...pick([1, 2, 3, 4, 5, 6, 7], solidCount),
    ...pick([9, 10, 11, 12, 13, 14, 15], stripeCount),
    8,
  ];
  const lo = WALL + BR + 8;
  const hiX = W - WALL - BR - 8;
  const hiY = H - WALL - BR - 8;
  const finish = (list: readonly Ball[]): Ball[] =>
    list.map((ball) => ({ n: ball.n, x: r2(ball.x), y: r2(ball.y), vx: 0, vy: 0 }));

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const balls: Ball[] = [{ n: 0, x: 45 + random() * 105, y: 60 + random() * 180, vx: 0, vy: 0 }];
    let ok = true;
    for (const n of nums) {
      let placed = false;
      for (let tries = 0; tries < 90; tries += 1) {
        const x = lo + random() * (hiX - lo);
        const y = lo + random() * (hiY - lo);
        if (POCKETS.some((pocket) => Math.hypot(x - pocket.x, y - pocket.y) < PR + BR + 8)) continue;
        if (balls.some((ball) => Math.hypot(x - ball.x, y - ball.y) < 2 * BR + 6)) continue;
        const candidate = balls.concat([{ n, x, y, vx: 0, vy: 0 }]);
        if (candidate.every((ball) => ball.n === 0 || pottable(ball, candidate))) {
          balls.push({ n, x, y, vx: 0, vy: 0 });
          placed = true;
          break;
        }
      }
      if (!placed) {
        ok = false;
        break;
      }
    }
    if (ok) return finish(balls);
  }
  return finish(rackFallback(nums));
}

/** Builds the live ball list (cue first) for a level. */
export function levelBalls(level: PoolLevelData): Ball[] {
  return [
    { n: 0, x: level.cue.x, y: level.cue.y, vx: 0, vy: 0 },
    ...level.spawn.map((ball) => ({ n: ball.n, x: ball.x, y: ball.y, vx: 0, vy: 0 })),
  ];
}

export function allStopped(balls: readonly Ball[]): boolean {
  return balls.every((ball) => ball.vx === 0 && ball.vy === 0);
}

/**
 * One fixed physics step. Ported 1:1 from the legacy physicsStep:
 * pocket capture + gutter, cushion gaps at every pocket, CCD ball collisions
 * and exponential + linear friction.
 */
export function physicsStep(list: Ball[], h: number, potted: number[]): Ball[] {
  const R = 2 * BR;
  for (const ball of list) {
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;
    let captured = false;
    for (const pocket of POCKETS) {
      const dx = pocket.x - ball.x;
      const dy = pocket.y - ball.y;
      if (dx * dx + dy * dy < POCKET_CAPTURE * POCKET_CAPTURE) {
        captured = true;
        break;
      }
    }
    if (!captured && (ball.x < WALL - 4 || ball.x > W - WALL + 4 || ball.y < WALL - 4 || ball.y > H - WALL + 4)) {
      captured = true;
    }
    if (captured) {
      potted.push(ball.n);
      ball.dead = true;
      ball.vx = 0;
      ball.vy = 0;
      continue;
    }
    if (ball.x < WALL + BR && ball.y > WALL + 18 && ball.y < H - WALL - 18) {
      ball.x = WALL + BR;
      ball.vx = Math.abs(ball.vx) * 0.9;
    }
    if (ball.x > W - WALL - BR && ball.y > WALL + 18 && ball.y < H - WALL - 18) {
      ball.x = W - WALL - BR;
      ball.vx = -Math.abs(ball.vx) * 0.9;
    }
    const onTopBottom =
      (ball.x > WALL + 18 && ball.x < W / 2 - 16) || (ball.x > W / 2 + 16 && ball.x < W - WALL - 18);
    if (onTopBottom && ball.y < WALL + BR) {
      ball.y = WALL + BR;
      ball.vy = Math.abs(ball.vy) * 0.9;
    }
    if (onTopBottom && ball.y > H - WALL - BR) {
      ball.y = H - WALL - BR;
      ball.vy = -Math.abs(ball.vy) * 0.9;
    }
  }

  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    if (!a || a.dead) continue;
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      if (!b || b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1e-6 && d2 < R * R) {
        const rvx = a.vx - b.vx;
        const rvy = a.vy - b.vy;
        if (rvx * dx + rvy * dy <= 0) continue;
        const A = rvx * rvx + rvy * rvy;
        const B = 2 * (dx * rvx + dy * rvy);
        const C = d2 - R * R;
        let s = 0;
        if (A > 1e-9) {
          const disc = B * B - 4 * A * C;
          if (disc >= 0) s = clamp((-B + Math.sqrt(disc)) / (2 * A), 0, h);
        }
        a.x -= a.vx * s;
        a.y -= a.vy * s;
        b.x -= b.vx * s;
        b.y -= b.vy * s;
        let nx = b.x - a.x;
        let ny = b.y - a.y;
        let d = Math.hypot(nx, ny) || 1e-4;
        nx /= d;
        ny /= d;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel > 0) {
          const impulse = (rel * 1.95) / 2;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
        }
        a.x += a.vx * s;
        a.y += a.vy * s;
        b.x += b.vx * s;
        b.y += b.vy * s;
        nx = b.x - a.x;
        ny = b.y - a.y;
        d = Math.hypot(nx, ny) || 1e-4;
        if (d < R) {
          const push = (R - d) / 2 + 0.01;
          nx /= d;
          ny /= d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  for (const ball of list) {
    if (ball.dead) continue;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 3) {
      ball.vx = 0;
      ball.vy = 0;
    } else {
      const friction = Math.max(0, 1 - 0.75 * h - (18 * h) / speed);
      ball.vx *= friction;
      ball.vy *= friction;
    }
  }
  return list.filter((ball) => !ball.dead);
}

/** First ball or cushion along a ray: used by the full aim guide cheat. */
export function raycast(
  cue: Vec,
  direction: Vec,
  balls: readonly BallSpec[],
): { t: number; ball: BallSpec | null; x: number; y: number } {
  let best = Infinity;
  let hit: BallSpec | null = null;
  for (const ball of balls) {
    if (ball.n === 0) continue;
    const mx = cue.x - ball.x;
    const my = cue.y - ball.y;
    const bd = mx * direction.x + my * direction.y;
    const disc = bd * bd - (mx * mx + my * my - 4 * BR * BR);
    if (disc < 0) continue;
    const t = -bd - Math.sqrt(disc);
    if (t > 0.001 && t < best) {
      best = t;
      hit = ball;
    }
  }
  const lo = WALL + BR;
  const hiX = W - WALL - BR;
  const hiY = H - WALL - BR;
  let cushion = Infinity;
  if (direction.x > 1e-6) cushion = Math.min(cushion, (hiX - cue.x) / direction.x);
  if (direction.x < -1e-6) cushion = Math.min(cushion, (lo - cue.x) / direction.x);
  if (direction.y > 1e-6) cushion = Math.min(cushion, (hiY - cue.y) / direction.y);
  if (direction.y < -1e-6) cushion = Math.min(cushion, (lo - cue.y) / direction.y);
  if (cushion < best) {
    best = cushion;
    hit = null;
  }
  if (!Number.isFinite(best)) best = 60;
  return { t: best, ball: hit, x: cue.x + direction.x * best, y: cue.y + direction.y * best };
}

/**
 * Best direct pot for a group (bot + auto-aim). Returns null when no feasible
 * line exists. Accuracy is ~94% before noise, like the legacy solver.
 */
export function findBestShot(balls: readonly BallSpec[], group: Group): BestShot | null {
  const cue = balls.find((ball) => ball.n === 0);
  if (!cue) return null;
  let targets = balls.filter((ball) => inGroup(ball.n, group));
  if (!targets.length) targets = balls.filter((ball) => ball.n === 8);
  let best: BestShot | null = null;
  for (const target of targets) {
    for (const pocket of POCKETS) {
      let ux = pocket.x - target.x;
      let uy = pocket.y - target.y;
      const targetDistance = Math.hypot(ux, uy);
      if (targetDistance < 1) continue;
      ux /= targetDistance;
      uy /= targetDistance;
      const gx = target.x - ux * 2 * BR;
      const gy = target.y - uy * 2 * BR;
      if (gx < WALL + BR + 1 || gx > W - WALL - BR - 1 || gy < WALL + BR + 1 || gy > H - WALL - BR - 1) continue;
      let ax = gx - cue.x;
      let ay = gy - cue.y;
      const cueDistance = Math.hypot(ax, ay);
      if (cueDistance < 1) continue;
      ax /= cueDistance;
      ay /= cueDistance;
      const cut = ax * ux + ay * uy;
      if (cut < 0.35) continue;
      if (!pathClear(cue.x, cue.y, gx, gy, balls, [0, target.n], 2 * BR - 0.5)) continue;
      if (!pathClear(target.x, target.y, pocket.x, pocket.y, balls, [target.n, 0], 2 * BR - 0.5)) continue;
      if (!pathLegal(target.x, target.y, pocket.x, pocket.y, pocket)) continue;
      if (
        balls.some(
          (ball) =>
            ball.n !== target.n &&
            ball.n !== 0 &&
            Math.hypot(ball.x - gx, ball.y - gy) < 2 * BR + 0.5,
        )
      ) {
        continue;
      }
      const objectSpeed = targetDistance * 0.95 + 65;
      const needSpeed = objectSpeed / cut + cueDistance * 0.9 + 35;
      if (needSpeed > SPEED_MIN + SPEED_RANGE) continue;
      const cueSpeed = Math.max(160, needSpeed);
      const score = cut * 2 - cueDistance / 600 - targetDistance / 900;
      if (!best || score > best.score) {
        best = {
          score,
          angle: Math.atan2(ay, ax),
          power: clamp((cueSpeed - SPEED_MIN) / SPEED_RANGE, 0.05, 1),
          targetN: target.n,
        };
      }
    }
  }
  return best;
}

const BOUND_MIN = WALL + BR;
const BOUND_MAX_X = W - WALL - BR;
const BOUND_MAX_Y = H - WALL - BR;

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: PoolLevelData): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");

  const inBounds = (x: number, y: number): boolean =>
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= BOUND_MIN &&
    x <= BOUND_MAX_X &&
    y >= BOUND_MIN &&
    y <= BOUND_MAX_Y;
  const nearPocket = (x: number, y: number): boolean =>
    POCKETS.some((pocket) => Math.hypot(x - pocket.x, y - pocket.y) < PR + BR);

  if (!inBounds(level.cue.x, level.cue.y)) problems.push("Cue ball is outside the table.");
  else if (nearPocket(level.cue.x, level.cue.y)) problems.push("Cue ball starts in a pocket.");

  if (level.spawn.length === 0) problems.push("Level has no object balls.");
  const seen = new Set<number>();
  let solids = 0;
  let stripes = 0;
  let eights = 0;
  level.spawn.forEach((ball, index) => {
    if (!Number.isInteger(ball.n) || ball.n < 1 || ball.n > 15) {
      problems.push(`Ball ${index + 1} has invalid number ${ball.n}.`);
    } else if (seen.has(ball.n)) {
      problems.push(`Ball ${ball.n} is duplicated.`);
    } else {
      seen.add(ball.n);
      if (ball.n === 8) eights += 1;
      else if (isStripe(ball.n)) stripes += 1;
      else solids += 1;
    }
    if (!inBounds(ball.x, ball.y)) {
      problems.push(`Ball ${ball.n} is outside the table.`);
      return;
    }
    if (nearPocket(ball.x, ball.y)) problems.push(`Ball ${ball.n} starts in a pocket.`);
    if (Math.hypot(ball.x - level.cue.x, ball.y - level.cue.y) < 2 * BR) {
      problems.push(`Ball ${ball.n} overlaps the cue ball.`);
    }
    for (let other = index + 1; other < level.spawn.length; other += 1) {
      const next = level.spawn[other];
      if (!next) continue;
      if (Math.hypot(ball.x - next.x, ball.y - next.y) < 2 * BR) {
        problems.push(`Balls ${ball.n} and ${next.n} overlap.`);
      }
    }
  });

  if (eights !== 1) problems.push(`Level must have exactly one 8-ball, got ${eights}.`);
  if (level.target.type !== "clear") problems.push("Target type must be clear.");
  if (level.target.solids < 0 || level.target.solids > 7) problems.push("Target solids must be 0-7.");
  if (level.target.stripes < 0 || level.target.stripes > 7) problems.push("Target stripes must be 0-7.");
  // The legacy endless generator scales its target independently of the rack,
  // so the exact spawn counts are only an invariant for the handcrafted levels.
  if (!level.generator) {
    if (level.target.solids !== solids) {
      problems.push(`Target says ${level.target.solids} solids but the spawn has ${solids}.`);
    }
    if (level.target.stripes !== stripes) {
      problems.push(`Target says ${level.target.stripes} stripes but the spawn has ${stripes}.`);
    }
  }
  if (solids + stripes < 1) problems.push("Level has no group ball to clear.");
  if (!Number.isInteger(level.limits.shots) || level.limits.shots < 1) {
    problems.push("Shot limit must be a positive integer.");
  }
  if (!Number.isInteger(level.limits.fouls) || level.limits.fouls < 1) {
    problems.push("Foul limit must be a positive integer.");
  }
  return problems;
}

/**
 * Handcrafted levels only need one open pot at the start (later balls open
 * more lines); generated levels must keep every ball directly pottable.
 */
export function isLevelSolvable(level: PoolLevelData): boolean {
  const balls = levelBalls(level);
  if (level.generator) return balls.every((ball) => ball.n === 0 || pottable(ball, balls));
  return balls.some((ball) => ball.n !== 0 && pottable(ball, balls));
}
