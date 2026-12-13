/*
 * Pure Basketball Shot rules, physics and level helpers. No Phaser, no DOM:
 * shared by the play session, the Phaser scene, the campaign validator and the
 * unit tests. Ported 1:1 from Gaming/basketball-shot.js.
 *
 * The court is a 1600x520 side view. The shooter stands on the left and throws
 * toward the hoop on the right; a fixed-step simulation decides whether the
 * ball drops through the rim.
 */

/* ------------------------------- geometry ------------------------------- */

export const WORLD = 1600;
export const VIEW_WIDTH = 880;
export const HEIGHT = 520;
export const FLOOR = 470;
export const BALL_RADIUS = 13;
export const HAND_Y = 338;
export const GRAVITY = 620;
export const REST_RIM = 0.6;
export const REST_BOARD = 0.65;
export const REST_FLOOR = 0.55;
export const RIM_X = 1400;
export const RIM_W = 72;
export const RIM_Y = 280;
export const TUBE = 5;
export const BOARD_X = 1490;
export const BOARD_TOP = 140;
export const BOARD_BOT = 310;
export const V_MIN = 350;
export const V_MAX = 740;
export const DT = 1 / 240;
export const MAX_STEPS = 240 * 8;
export const REST_STEPS = 90;
export const REST_SPEED = 18;
export const PREVIEW_SAMPLES = 36;
export const DEFAULT_SAMPLES = 80;
export const THREE_X = 950;
export const ROUNDS = 5;
export const MAX_ROUNDS = 8;
export const MIN_ANGLE = 15;
export const MAX_ANGLE = 80;

export const BANDS = [
  { label: "Near", lo: 1120, hi: 1200 },
  { label: "Mid", lo: 980, hi: 1070 },
  { label: "Far", lo: 820, hi: 920 },
] as const;

export type Seat = 0 | 1;
export type RandomFn = () => number;

export interface Ball {
  x: number;
  y: number;
  py: number;
  vx: number;
  vy: number;
  rim: boolean;
  board: boolean;
  rest: number;
}

export type BallEvent = "" | "made" | "rest" | "out";

export interface ShotResult {
  made: boolean;
  hitRim: boolean;
  hitBoard: boolean;
  steps: number;
  samples: Array<[number, number]>;
}

export interface ShotSolution {
  angle: number;
  power: number;
}

export interface BasketballAi {
  make: number;
  thinkMin: number;
  thinkMax: number;
  jitterA: number;
  jitterP: number;
}

export interface BasketballHandicap {
  player: number;
  bot: number;
}

export interface BasketballArena {
  label: string;
  threeX: number;
}

export interface BasketballSpot {
  x: number;
}

/** One campaign tuning entry (handcrafted or generated endless). */
export interface BasketballLevel {
  name: string;
  rounds: number;
  ai: BasketballAi;
  handicap: BasketballHandicap;
  arena: BasketballArena;
  target: { kind: "win" };
  spots: readonly BasketballSpot[];
  endless?: boolean;
}

/** A level spot resolved for play: band/label/points are derived at runtime. */
export interface LiveSpot {
  x: number;
  band: number;
  label: string;
  pts: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Points for a shot: 3 inside the arc, 2 behind it. */
export function pointsFor(x: number, threeX: number = THREE_X): number {
  return x < threeX ? 3 : 2;
}

/** Launch speed grows linearly with the timed power value. */
export function launchSpeed(power: number): number {
  return V_MIN + (V_MAX - V_MIN) * clamp01(power);
}

/** Mulberry32: the seeded RNG used by the endless generator. */
export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- physics -------------------------------- */

export function makeBall(x0: number, y0: number, angleDeg: number, power: number): Ball {
  const speed = launchSpeed(power);
  const angle = (angleDeg * Math.PI) / 180;
  return {
    x: x0,
    y: y0,
    py: y0,
    vx: Math.cos(angle) * speed,
    vy: -Math.sin(angle) * speed,
    rim: false,
    board: false,
    rest: 0,
  };
}

function collideTube(ball: Ball, cx: number, cy: number): void {
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const distance = Math.hypot(dx, dy);
  const min = BALL_RADIUS + TUBE;
  if (distance < min && distance > 0.0001) {
    const nx = dx / distance;
    const ny = dy / distance;
    ball.x = cx + nx * min;
    ball.y = cy + ny * min;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + REST_RIM) * vn * nx;
      ball.vy -= (1 + REST_RIM) * vn * ny;
    }
    ball.rim = true;
  }
}

/** One fixed physics tick, identical to the legacy stepOnce. */
export function stepOnce(ball: Ball): void {
  ball.vy += GRAVITY * DT;
  ball.x += ball.vx * DT;
  ball.y += ball.vy * DT;
  collideTube(ball, RIM_X, RIM_Y);
  collideTube(ball, RIM_X + RIM_W, RIM_Y);
  if (
    ball.vx > 0 &&
    ball.x + BALL_RADIUS > BOARD_X &&
    ball.y > BOARD_TOP - BALL_RADIUS &&
    ball.y < BOARD_BOT + BALL_RADIUS
  ) {
    ball.x = BOARD_X - BALL_RADIUS;
    ball.vx = -ball.vx * REST_BOARD;
    ball.board = true;
  }
  if (ball.y + BALL_RADIUS > FLOOR) {
    ball.y = FLOOR - BALL_RADIUS;
    if (ball.vy > 60) {
      ball.vy = -ball.vy * REST_FLOOR;
      ball.vx *= 0.98;
    } else {
      ball.vy = 0;
      ball.vx *= Math.max(0, 1 - 3 * DT);
    }
  }
}

/** Advances the ball one tick and reports a scoring/stop event. */
export function simStep(ball: Ball): BallEvent {
  ball.py = ball.y;
  stepOnce(ball);
  if (
    ball.py <= RIM_Y &&
    ball.y > RIM_Y &&
    ball.vy > 0 &&
    ball.x > RIM_X + 2 &&
    ball.x < RIM_X + RIM_W - 2
  ) {
    return "made";
  }
  if (ball.x < -60 || ball.x > WORLD + 60) return "out";
  if (Math.hypot(ball.vx, ball.vy) < REST_SPEED) {
    ball.rest += 1;
    if (ball.rest > REST_STEPS) return "rest";
  } else {
    ball.rest = 0;
  }
  return "";
}

/**
 * Deterministic simulation of a shot from (x0, y0). `sampleLimit` only caps
 * the drawn preview trail, exactly like the legacy code.
 */
export function simulateShot(
  x0: number,
  y0: number,
  angleDeg: number,
  power: number,
  sampleLimit: number = DEFAULT_SAMPLES,
): ShotResult {
  const ball = makeBall(x0, y0, angleDeg, power);
  let made = false;
  let steps = 0;
  const samples: Array<[number, number]> = [[Math.round(x0), Math.round(y0)]];
  while (steps < MAX_STEPS) {
    steps += 1;
    const event = simStep(ball);
    if (event === "made") {
      made = true;
      break;
    }
    if (event === "out" || event === "rest") break;
    if (steps % 12 === 0 && samples.length < sampleLimit) {
      samples.push([Math.round(ball.x), Math.round(ball.y)]);
      if (samples.length >= sampleLimit) break;
    }
  }
  return {
    made,
    hitRim: ball.rim,
    hitBoard: ball.board,
    steps,
    samples,
  };
}

/* ----------------------------- solvability ------------------------------ */

/** Angles tried by the legacy solvability search, in priority order. */
export const SOL_ANGLES: readonly number[] = [54, 57, 60, 63, 66, 69, 72, 51, 48, 45, 42, 39, 36, 75, 33, 30];

const SOL_CACHE = new Map<number, ShotSolution | null>();
const POWER_CACHE = new Map<string, number | null>();

/**
 * Finds an angle/power that scores from x0. Every campaign spot is checked
 * with this, so a spot can never be an impossible shot.
 */
export function findSolution(x0: number): ShotSolution | null {
  const cached = SOL_CACHE.get(x0);
  if (cached !== undefined) return cached;
  let found: ShotSolution | null = null;
  outer: for (const angle of SOL_ANGLES) {
    for (let pi = 0; pi <= 33; pi += 1) {
      const power = Math.round((0.3 + pi * 0.02) * 1000) / 1000;
      if (simulateShot(x0, HAND_Y, angle, power).made) {
        found = { angle, power };
        break outer;
      }
    }
  }
  SOL_CACHE.set(x0, found);
  return found;
}

/**
 * Power that scores at an arbitrary angle - cached per spot + angle and
 * seeded from the known solution so changing aim stays cheap.
 */
export function findPowerForAngle(x0: number, angleDeg: number): number | null {
  const angle = Math.round(angleDeg * 10) / 10;
  const key = `${x0}:${angle}`;
  const cached = POWER_CACHE.get(key);
  if (cached !== undefined) return cached;
  let found: number | null = null;
  const solution = findSolution(x0);
  if (solution) {
    for (let delta = -15; delta <= 15 && found === null; delta += 1) {
      const power = Math.round((solution.power + delta * 0.01) * 1000) / 1000;
      if (power >= 0.2 && power <= 1 && simulateShot(x0, HAND_Y, angle, power).made) found = power;
    }
  }
  if (found === null) {
    for (let pi = 0; pi <= 35 && found === null; pi += 1) {
      const power = Math.round((0.28 + pi * 0.02) * 1000) / 1000;
      if (simulateShot(x0, HAND_Y, angle, power).made) found = power;
    }
  }
  POWER_CACHE.set(key, found);
  return found;
}

/* --------------------------- spots and levels --------------------------- */

export function levelTotalRounds(level: BasketballLevel): number {
  return Math.max(1, Math.floor(level.rounds) || ROUNDS);
}

/** Clamped three-point distance for the level. */
export function threePointX(level: BasketballLevel): number {
  return Number.isFinite(level.arena.threeX) ? clamp(level.arena.threeX, 900, 1000) : THREE_X;
}

/** Derives the live band/label/points for a spot position. */
export function spotInfo(x: number, threeX: number = THREE_X): LiveSpot {
  const band = x < threeX ? 2 : x < 1080 ? 1 : 0;
  const label = band === 2 ? "Far" : band === 1 ? "Mid" : "Near";
  return { x, band, label, pts: pointsFor(x, threeX) };
}

/**
 * Expands a level's spot list to one spot per round, exactly like the legacy
 * spotsForLevel: clamp into range, nudge until the spot is solvable, then fall
 * back to a seeded band spot.
 */
export function spotsForLevel(level: BasketballLevel): LiveSpot[] {
  const rounds = levelTotalRounds(level);
  const threeX = threePointX(level);
  const source = level.spots;
  const out: LiveSpot[] = [];
  for (let index = 0; index < rounds; index += 1) {
    const raw = source[index % Math.max(1, source.length)];
    let x = clamp(Math.round(Number(raw?.x ?? 1000)), 760, 1240);
    for (let attempt = 0; attempt < 10 && !findSolution(x); attempt += 1) {
      x = clamp(x + (attempt % 2 === 0 ? -12 : 12), 760, 1240);
    }
    if (!findSolution(x)) {
      const random = mulberry32((x * 97 + index * 131) >>> 0);
      const band = BANDS[index % 3] ?? BANDS[0];
      x = Math.round((band.lo + band.hi) / 2);
      for (let attempt = 0; attempt < 8 && !findSolution(x); attempt += 1) {
        x = clamp(x + (random() < 0.5 ? -10 : 10), band.lo, band.hi);
      }
    }
    out.push(spotInfo(x, threeX));
  }
  return out;
}

/**
 * Random level spot: picks a band (never twice in a row), then nudges the
 * position until it is verified solvable. Ported from the legacy makeSpot.
 */
export function makeSpot(random: RandomFn, prevBand: number): { x: number; band: number } {
  let band = Math.floor(random() * 3);
  if (band === prevBand) band = (band + 1 + Math.floor(random() * 2)) % 3;
  const range = BANDS[band] ?? BANDS[0];
  let x = range.lo + Math.floor(random() * (range.hi - range.lo + 1));
  for (let attempt = 0; attempt < 8 && !findSolution(x); attempt += 1) {
    x = clamp(x + (random() < 0.5 ? -12 : 12), range.lo, range.hi);
  }
  if (!findSolution(x)) x = Math.round((range.lo + range.hi) / 2);
  return { x, band };
}

/** Builds a whole course of solvable spots. */
export function makeCourse(random: RandomFn, count: number): Array<{ x: number; band: number }> {
  const spots: Array<{ x: number; band: number }> = [];
  let prev = -1;
  for (let index = 0; index < count; index += 1) {
    const spot = makeSpot(random, prev);
    spots.push(spot);
    prev = spot.band;
  }
  return spots;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: BasketballLevel): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");

  if (!Number.isInteger(level.rounds) || level.rounds < 1 || level.rounds > 12) {
    problems.push(`Rounds ${level.rounds} must be an integer between 1 and 12.`);
  }
  if (level.spots.length < 1 || level.spots.length > 12) {
    problems.push(`Expected 1-12 spots, got ${level.spots.length}.`);
  }
  level.spots.forEach((spot, index) => {
    if (!Number.isFinite(spot.x) || spot.x < 760 || spot.x > 1240) {
      problems.push(`Spot ${index + 1} x=${spot.x} is outside 760-1240.`);
    }
  });

  const ai = level.ai;
  if (!Number.isFinite(ai.make) || ai.make < 0.05 || ai.make > 0.95) {
    problems.push(`AI make chance ${ai.make} is out of range.`);
  }
  if (!Number.isFinite(ai.thinkMin) || !Number.isFinite(ai.thinkMax) || ai.thinkMin < 200 || ai.thinkMax < ai.thinkMin) {
    problems.push("AI think times are invalid.");
  }
  if (!Number.isFinite(ai.jitterA) || ai.jitterA <= 0 || ai.jitterA > 40) {
    problems.push(`AI angle jitter ${ai.jitterA} is out of range.`);
  }
  if (!Number.isFinite(ai.jitterP) || ai.jitterP <= 0 || ai.jitterP > 0.5) {
    problems.push(`AI power jitter ${ai.jitterP} is out of range.`);
  }

  for (const key of ["player", "bot"] as const) {
    const value = level.handicap[key];
    if (!Number.isInteger(value) || value < 0 || value > 99) {
      problems.push(`Handicap ${key}=${value} must be an integer 0-99.`);
    }
  }

  if (!level.arena.label.trim()) problems.push("Arena label is empty.");
  if (!Number.isFinite(level.arena.threeX) || level.arena.threeX < 900 || level.arena.threeX > 1000) {
    problems.push(`Three-point distance ${level.arena.threeX} is outside 900-1000.`);
  }
  if (level.target.kind !== "win") problems.push("Objective must be win.");

  return problems;
}

/** Every round spot of the level has at least one verified scoring shot. */
export function isLevelSolvable(level: BasketballLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return spotsForLevel(level).every((spot) => findSolution(spot.x) !== null);
}
