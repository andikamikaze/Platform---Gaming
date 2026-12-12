/*
 * Pure Pong rules, physics, AI and level generator, ported 1:1 from
 * Gaming/pong.js. No Phaser, no DOM: shared by the play session, the
 * campaign validator and the unit tests.
 *
 * The court is 640x420. There are no puzzle solutions to count - the
 * fairness guarantee inherited from the legacy game is that every
 * handcrafted and generated arena leaves a straight center corridor open.
 */

/* ------------------------------- geometry ------------------------------- */

export const W = 640;
export const H = 420;
export const PW = 12;
export const PH = 74;
export const PADX = 24;
export const R = 7;

export const BASE_SPEED = 360;
export const PLAYER_SPEED = 430;
export const DRAG_SPEED = 980;
export const MAX_ANGLE = 1.05;
export const WIN_SCORE = 7;
export const CAMPAIGN_LEVELS = 100;

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export const clampLevel = (value: number): number => {
  const n = Math.floor(Number(value) || 1);
  return n < 1 ? 1 : n > 9999 ? 9999 : n;
};

export type Seat = 0 | 1;
export type Side = "left" | "right";
export type PongPhase = "serve" | "play" | "over";
export type AbilityType = "grow" | "fast" | "slow" | "ball" | "shield";

interface AbilityDef {
  icon: string;
  label: string;
  dur: number;
  color: string;
}

export const ABILITIES: Record<AbilityType, AbilityDef> = {
  grow: { icon: "\u2922", label: "Big paddle", dur: 8, color: "#4f46e5" },
  fast: { icon: "\u26A1", label: "Speed boost", dur: 8, color: "#f59e0b" },
  slow: { icon: "\u2744", label: "Slow enemy", dur: 6, color: "#0ea5e9" },
  ball: { icon: "\uD83D\uDC0C", label: "Slow ball", dur: 6, color: "#10b981" },
  shield: { icon: "\uD83D\uDEE1", label: "Goal shield", dur: 8, color: "#8b5cf6" },
};

export const ABILITY_TYPES: readonly AbilityType[] = ["grow", "fast", "slow", "ball", "shield"];

/* -------------------------------- levels -------------------------------- */

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LevelModifiers {
  padScale: number;
  aiPadScale: number;
  pickupDur: number;
}

export interface PongLevel {
  id: number;
  name: string;
  target: number;
  aiSpeed: number;
  aiErr: number;
  speedMult: number;
  obstacles: Obstacle[];
  pickups: AbilityType[];
  pickupEvery: number;
  pickupMax: number;
  modifiers: LevelModifiers;
  note: string;
  endless?: boolean;
}

/* -------------------------------- state --------------------------------- */

export interface FxState {
  grow: number;
  fast: number;
  slowed: number;
  shield: number;
}

export interface Pickup {
  id: number;
  x: number;
  y: number;
  type: AbilityType;
  t: number;
}

export interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface PongState {
  phase: PongPhase;
  level: PongLevel;
  /** sides[playerIndex] -> paddle side. */
  sides: [Side, Side];
  server: Seat;
  serveT: number;
  serveDir: number;
  ball: Ball;
  pads: { left: number; right: number };
  score: [number, number];
  lastTouch: Seat;
  fx: [FxState, FxState];
  slowBall: number;
  pickups: Pickup[];
  spawnT: number;
  pickId: number;
  aiErr: number;
  winner: Seat | null;
  cheated: boolean;
  cleared: boolean;
  nextLevel: number | null;
}

export interface PongCheats {
  autopilot: boolean;
  slowmo: boolean;
  giant: boolean;
  tiny: boolean;
  freeze: boolean;
}

export const freshCheats = (): PongCheats => ({
  autopilot: false,
  slowmo: false,
  giant: false,
  tiny: false,
  freeze: false,
});

export interface PongInput {
  dir: number;
  y: number | null;
}

export const NO_INPUT: PongInput = { dir: 0, y: null };

export const freshFx = (): FxState => ({ grow: 0, fast: 0, slowed: 0, shield: 0 });

export const sideOf = (state: PongState, pi: Seat): Side => state.sides[pi];

export const piOfSide = (state: PongState, side: Side): Seat =>
  state.sides[0] === side ? 0 : 1;

export function paddleHeight(state: PongState, pi: Seat, cheats: PongCheats): number {
  const mods = state.level.modifiers;
  let height = PH * (state.fx[pi].grow > 0 ? 1.55 : 1);
  height *= pi === 0 ? mods.padScale : mods.aiPadScale;
  if (cheats.giant && pi === 0) height *= 1.8;
  if (cheats.tiny && pi !== 0) height *= 0.55;
  return height;
}

export function paddleSpeed(state: PongState, pi: Seat, cheats: PongCheats): number {
  const fx = state.fx[pi];
  let speed = pi === 1 ? state.level.aiSpeed : PLAYER_SPEED;
  if (fx.fast > 0) speed *= 1.6;
  if (fx.slowed > 0) speed *= 0.5;
  if (cheats.freeze && pi !== 0) speed = 0;
  return speed;
}

export function ballSpeed(state: PongState, cheats: PongCheats): number {
  return (
    BASE_SPEED *
    state.level.speedMult *
    (state.slowBall > 0 ? 0.7 : 1) *
    (cheats.slowmo ? 0.5 : 1)
  );
}

export function ballToward(state: PongState, pi: Seat): boolean {
  return sideOf(state, pi) === "left" ? state.ball.dx < 0 : state.ball.dx > 0;
}

export function fxLabel(fx: FxState): string {
  const parts: string[] = [];
  if (fx.grow > 0) parts.push(`${ABILITIES.grow.icon}${Math.ceil(fx.grow)}`);
  if (fx.fast > 0) parts.push(`${ABILITIES.fast.icon}${Math.ceil(fx.fast)}`);
  if (fx.slowed > 0) parts.push(`${ABILITIES.slow.icon}${Math.ceil(fx.slowed)}`);
  if (fx.shield > 0) parts.push(`${ABILITIES.shield.icon}${Math.ceil(fx.shield)}`);
  return parts.join(" ");
}

/* ------------------------------- match flow ------------------------------ */

export function initialState(level: PongLevel): PongState {
  return {
    phase: "serve",
    level,
    sides: ["left", "right"],
    server: 0,
    serveT: 1.15,
    serveDir: 1,
    ball: { x: W / 2, y: H / 2, dx: 0, dy: 0 },
    pads: { left: H / 2, right: H / 2 },
    score: [0, 0],
    lastTouch: 0,
    fx: [freshFx(), freshFx()],
    slowBall: 0,
    pickups: [],
    spawnT: level.pickupEvery > 0 ? level.pickupEvery : 6,
    pickId: 1,
    aiErr: 0,
    winner: null,
    cheated: false,
    cleared: false,
    nextLevel: null,
  };
}

export function beginServe(state: PongState, pi: Seat, rng: () => number = Math.random): void {
  state.phase = "serve";
  state.serveT = 1.15;
  state.server = pi;
  state.serveDir = sideOf(state, pi === 0 ? 1 : 0) === "left" ? -1 : 1;
  state.ball = { x: W / 2, y: H / 2, dx: 0, dy: 0 };
  state.lastTouch = pi;
  state.aiErr = (rng() * 2 - 1) * state.level.aiErr;
}

export function launch(state: PongState, rng: () => number = Math.random): void {
  const angle = rng() * 0.44 - 0.22;
  state.ball.dx = Math.cos(angle) * state.serveDir;
  state.ball.dy = Math.sin(angle);
  state.phase = "play";
}

/* -------------------------------- paddles -------------------------------- */

export function moveToward(
  state: PongState,
  pi: Seat,
  target: number,
  speed: number,
  dt: number,
  cheats: PongCheats,
): void {
  const side = sideOf(state, pi);
  const height = paddleHeight(state, pi, cheats);
  const half = height / 2;
  const delta = clamp(target, half, H - half) - state.pads[side];
  const max = speed * dt;
  state.pads[side] = clamp(
    state.pads[side] + (Math.abs(delta) <= max ? delta : Math.sign(delta) * max),
    half,
    H - half,
  );
}

export function controlPad(
  state: PongState,
  pi: Seat,
  dir: number,
  y: number | null,
  dt: number,
  cheats: PongCheats,
): void {
  const side = sideOf(state, pi);
  const half = paddleHeight(state, pi, cheats) / 2;
  if (dir) {
    state.pads[side] = clamp(
      state.pads[side] + dir * paddleSpeed(state, pi, cheats) * dt,
      half,
      H - half,
    );
  } else if (y !== null) {
    moveToward(
      state,
      pi,
      y,
      DRAG_SPEED * (state.fx[pi].fast > 0 ? 1.3 : 1),
      dt,
      cheats,
    );
  }
}

export function updateSelf(
  state: PongState,
  input: PongInput,
  dt: number,
  cheats: PongCheats,
): void {
  if (cheats.autopilot) {
    moveToward(state, 0, ballToward(state, 0) ? state.ball.y : H / 2, 900, dt, cheats);
    return;
  }
  controlPad(state, 0, input.dir, input.y, dt, cheats);
}

export function updateFoe(state: PongState, dt: number, cheats: PongCheats): void {
  const toward = ballToward(state, 1);
  const target = toward ? state.ball.y + state.aiErr : H / 2;
  moveToward(state, 1, target, paddleSpeed(state, 1, cheats) * (toward ? 1 : 0.55), dt, cheats);
}

export function hitPaddle(
  state: PongState,
  side: Side,
  outX: number,
  dirSign: number,
  cheats: PongCheats,
  rng: () => number = Math.random,
): void {
  const pi = piOfSide(state, side);
  const half = paddleHeight(state, pi, cheats) / 2;
  const rel = clamp((state.ball.y - state.pads[side]) / (half + R), -1, 1);
  const angle = rel * MAX_ANGLE;
  state.ball.x = outX;
  state.ball.dx = Math.cos(angle) * dirSign;
  state.ball.dy = Math.sin(angle);
  state.lastTouch = pi;
  if (pi === 0) state.aiErr = (rng() * 2 - 1) * state.level.aiErr;
}

/* --------------------------------- ball ---------------------------------- */

/** Top/bottom wall reflection (mutates the ball). */
export function bounceWalls(ball: Ball): void {
  if (ball.y < R) {
    ball.y = 2 * R - ball.y;
    ball.dy = Math.abs(ball.dy);
  }
  if (ball.y > H - R) {
    ball.y = 2 * (H - R) - ball.y;
    ball.dy = -Math.abs(ball.dy);
  }
}

/** Circle-vs-AABB reflection against every obstacle (mutates the ball). */
export function bounceObstacles(ball: Ball, obstacles: readonly Obstacle[]): void {
  for (const o of obstacles) {
    const nx = clamp(ball.x, o.x, o.x + o.w);
    const ny = clamp(ball.y, o.y, o.y + o.h);
    const dx = ball.x - nx;
    const dy = ball.y - ny;
    if (dx * dx + dy * dy < R * R) {
      if (dx === 0 && dy === 0) {
        ball.dy = -ball.dy;
        continue;
      }
      if (Math.abs(dx) > Math.abs(dy)) {
        ball.x = dx < 0 ? o.x - R - 0.1 : o.x + o.w + R + 0.1;
        ball.dx = dx < 0 ? -Math.abs(ball.dx) : Math.abs(ball.dx);
      } else {
        ball.y = dy < 0 ? o.y - R - 0.1 : o.y + o.h + R + 0.1;
        ball.dy = dy < 0 ? -Math.abs(ball.dy) : Math.abs(ball.dy);
      }
    }
  }
}

export interface BallEvents {
  scored: Seat | null;
  pickup: { type: AbilityType; by: Seat } | null;
  shieldSave: Seat | null;
}

/**
 * Sub-stepped ball integration (anti-tunneling), ported from the legacy
 * stepBall(): walls, obstacles, paddles, pickups, goals and shields.
 */
export function stepBall(
  state: PongState,
  dt: number,
  cheats: PongCheats,
  rng: () => number = Math.random,
): BallEvents {
  const out: BallEvents = { scored: null, pickup: null, shieldSave: null };
  const ball = state.ball;
  let remaining = dt;
  const speed = ballSpeed(state, cheats);
  const maxStep = 4 / Math.max(speed, 1);

  while (remaining > 0) {
    const step = Math.min(remaining, maxStep);
    remaining -= step;
    ball.x += ball.dx * speed * step;
    ball.y += ball.dy * speed * step;

    bounceWalls(ball);
    bounceObstacles(ball, state.level.obstacles);

    if (ball.dx < 0) {
      const face = PADX + PW;
      const half = paddleHeight(state, piOfSide(state, "left"), cheats) / 2;
      if (
        ball.x - R <= face &&
        ball.x + R >= PADX &&
        ball.y >= state.pads.left - half - R &&
        ball.y <= state.pads.left + half + R
      ) {
        hitPaddle(state, "left", face + R + 0.5, 1, cheats, rng);
      }
    } else if (ball.dx > 0) {
      const face = W - PADX - PW;
      const half = paddleHeight(state, piOfSide(state, "right"), cheats) / 2;
      if (
        ball.x + R >= face &&
        ball.x - R <= W - PADX &&
        ball.y >= state.pads.right - half - R &&
        ball.y <= state.pads.right + half + R
      ) {
        hitPaddle(state, "right", face - R - 0.5, -1, cheats, rng);
      }
    }

    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const p = state.pickups[i];
      if (!p) continue;
      if ((ball.x - p.x) ** 2 + (ball.y - p.y) ** 2 < (R + 13) ** 2) {
        state.pickups.splice(i, 1);
        applyAbility(state, p.type, state.lastTouch);
        out.pickup = { type: p.type, by: state.lastTouch };
      }
    }

    if (ball.x < -R * 3) {
      const pi = piOfSide(state, "left");
      if (state.fx[pi].shield > 0) {
        state.fx[pi].shield = 0;
        ball.x = PADX + PW + R + 2;
        ball.dx = Math.abs(ball.dx);
        out.shieldSave = pi;
      } else {
        out.scored = piOfSide(state, "right");
        return out;
      }
    }
    if (ball.x > W + R * 3) {
      const pi = piOfSide(state, "right");
      if (state.fx[pi].shield > 0) {
        state.fx[pi].shield = 0;
        ball.x = W - PADX - PW - R - 2;
        ball.dx = -Math.abs(ball.dx);
        out.shieldSave = pi;
      } else {
        out.scored = piOfSide(state, "left");
        return out;
      }
    }
  }
  return out;
}

export function applyAbility(state: PongState, type: AbilityType, pi: Seat): void {
  const def = ABILITIES[type];
  const duration = def.dur * state.level.modifiers.pickupDur;
  if (type === "slow") state.fx[pi === 0 ? 1 : 0].slowed = duration;
  else if (type === "ball") state.slowBall = duration;
  else state.fx[pi][type] = duration;
}

export function spawnPickup(state: PongState, rng: () => number = Math.random): boolean {
  for (let tries = 0; tries < 24; tries += 1) {
    const x = 170 + rng() * 300;
    const y = 46 + rng() * (H - 92);
    const nearObstacle = state.level.obstacles.some((o) => {
      const nx = clamp(x, o.x - 20, o.x + o.w + 20);
      const ny = clamp(y, o.y - 20, o.y + o.h + 20);
      return (x - nx) ** 2 + (y - ny) ** 2 < 15 * 15;
    });
    const nearCenter = (x - W / 2) ** 2 + (y - H / 2) ** 2 < 60 * 60;
    const nearPickup = state.pickups.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 46 * 46);
    if (nearObstacle || nearCenter || nearPickup) continue;
    const pool = state.level.pickups.length > 0 ? state.level.pickups : ABILITY_TYPES;
    const type = pool[Math.floor(rng() * pool.length)] ?? "grow";
    state.pickups.push({ id: state.pickId, x, y, type, t: 12 });
    state.pickId += 1;
    return true;
  }
  return false;
}

/* ------------------------------- game step ------------------------------- */

export interface StepEvents {
  scored: Seat | null;
  pickup: { type: AbilityType; by: Seat } | null;
  shieldSave: Seat | null;
  launched: boolean;
}

/** One simulation frame: serve timer, ball, pickups, effects and paddles. */
export function stepGame(
  state: PongState,
  dt: number,
  input: PongInput,
  cheats: PongCheats,
  rng: () => number = Math.random,
  foeInput?: PongInput,
): StepEvents {
  const out: StepEvents = { scored: null, pickup: null, shieldSave: null, launched: false };

  if (state.phase === "serve") {
    state.serveT -= dt;
    if (state.serveT <= 0) {
      launch(state, rng);
      out.launched = true;
    }
  } else if (state.phase === "play") {
    const events = stepBall(state, dt, cheats, rng);
    out.pickup = events.pickup;
    out.shieldSave = events.shieldSave;
    if (events.scored !== null) {
      out.scored = events.scored;
    } else {
      state.spawnT -= dt;
      const pickupOpen = state.level.pickups.length > 0;
      if (state.spawnT <= 0 && pickupOpen && state.pickups.length < state.level.pickupMax) {
        spawnPickup(state, rng);
        state.spawnT =
          state.level.pickupEvery > 0 ? state.level.pickupEvery : 5 + rng() * 4;
      }
      for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
        const pickup = state.pickups[i];
        if (!pickup) continue;
        pickup.t -= dt;
        if (pickup.t <= 0) state.pickups.splice(i, 1);
      }
    }
  }

  for (const fx of state.fx) {
    fx.grow = Math.max(0, fx.grow - dt);
    fx.fast = Math.max(0, fx.fast - dt);
    fx.slowed = Math.max(0, fx.slowed - dt);
    fx.shield = Math.max(0, fx.shield - dt);
  }
  state.slowBall = Math.max(0, state.slowBall - dt);
  updateSelf(state, input, dt, cheats);
  if (foeInput) controlPad(state, 1, foeInput.dir, foeInput.y, dt, cheats);
  else updateFoe(state, dt, cheats);
  return out;
}

/* --------------------------------- hint ---------------------------------- */

/** Predicted ball path (walls and obstacles only), used by the hint overlay. */
export function predictTrajectory(
  state: PongState,
  cheats: PongCheats,
  seconds = 1.5,
): Array<{ x: number; y: number }> {
  if (state.phase !== "play") return [];
  const ball: Ball = { ...state.ball };
  const speed = ballSpeed(state, cheats);
  const dt = 1 / 120;
  const steps = Math.max(0, Math.floor(seconds / dt));
  const points: Array<{ x: number; y: number }> = [];
  for (let step = 0; step < steps; step += 1) {
    ball.x += ball.dx * speed * dt;
    ball.y += ball.dy * speed * dt;
    bounceWalls(ball);
    bounceObstacles(ball, state.level.obstacles);
    if (ball.x < -R * 3 || ball.x > W + R * 3) break;
    if (step % 5 === 0) points.push({ x: ball.x, y: ball.y });
  }
  return points;
}

/* ---------------------------- level validation --------------------------- */

export function levelProblems(level: PongLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 20) {
    problems.push(`Target ${level.target} must be an integer between 1 and 20.`);
  }
  if (!finite(level.aiSpeed) || level.aiSpeed < 60 || level.aiSpeed > 520) {
    problems.push(`AI speed ${level.aiSpeed} is out of range.`);
  }
  if (!finite(level.aiErr) || level.aiErr < 0 || level.aiErr > 120) {
    problems.push(`AI error ${level.aiErr} is out of range.`);
  }
  if (!finite(level.speedMult) || level.speedMult < 0.5 || level.speedMult > 2) {
    problems.push(`Ball speed multiplier ${level.speedMult} is out of range.`);
  }
  if (!finite(level.pickupEvery) || level.pickupEvery < 0 || level.pickupEvery > 30) {
    problems.push(`Pickup cadence ${level.pickupEvery} is out of range.`);
  }
  if (!Number.isInteger(level.pickupMax) || level.pickupMax < 0 || level.pickupMax > 5) {
    problems.push(`Pickup max ${level.pickupMax} must be an integer between 0 and 5.`);
  }
  for (const type of level.pickups) {
    if (!ABILITY_TYPES.includes(type)) problems.push(`Unknown pickup type "${type}".`);
  }
  const mods = level.modifiers;
  if (!finite(mods.padScale) || mods.padScale < 0.5 || mods.padScale > 2) {
    problems.push(`Player paddle scale ${mods.padScale} is out of range.`);
  }
  if (!finite(mods.aiPadScale) || mods.aiPadScale < 0.5 || mods.aiPadScale > 2) {
    problems.push(`AI paddle scale ${mods.aiPadScale} is out of range.`);
  }
  if (!finite(mods.pickupDur) || mods.pickupDur < 0.5 || mods.pickupDur > 3) {
    problems.push(`Pickup duration multiplier ${mods.pickupDur} is out of range.`);
  }
  for (const o of level.obstacles) {
    if (![o.x, o.y, o.w, o.h].every(finite) || o.w <= 0 || o.h <= 0) {
      problems.push("Obstacle has invalid geometry.");
      continue;
    }
    if (o.x < 0 || o.y < 0 || o.x + o.w > W || o.y + o.h > H) {
      problems.push("Obstacle leaves the court.");
    }
    if (o.x < PADX + PW + R || o.x + o.w > W - PADX - PW - R) {
      problems.push("Obstacle overlaps a paddle column.");
    }
  }
  if (!level.note.trim()) problems.push("Level note is empty.");
  return problems;
}

/** The legacy fairness rule: a straight lane through the middle stays open. */
export function centerCorridorOpen(level: PongLevel): boolean {
  const half = R + 4;
  return level.obstacles.every((o) => o.y + o.h <= H / 2 - half || o.y >= H / 2 + half);
}

/** Arcade level: valid, with the guaranteed center corridor. */
export function isLevelSolvable(level: PongLevel): boolean {
  return levelProblems(level).length === 0 && centerCorridorOpen(level);
}

/* ---------------------------- endless generator -------------------------- */

/** Legacy deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GeneratedLayout {
  idx: number;
  name: string;
  speedMult: number;
  aiSpeed: number;
  aiErr: number;
  obstacles: Obstacle[];
}

/**
 * Legacy random arena layout. Both patterns keep the middle corridor open:
 * gates always contain the center line and block bands never reach it.
 */
export function genLevel(idx: number, rand: () => number = Math.random): GeneratedLayout {
  const r = rand;
  const speedMult = Math.min(1.35, 0.92 + idx * 0.035 + r() * 0.06);
  const aiSpeed = Math.min(330, 220 + idx * 9 + r() * 24);
  const aiErr = Math.max(14, 34 - idx * 2);
  const obstacles: Obstacle[] = [];
  let name = "Classic Court";
  if (idx > 1) {
    if (r() < 0.5) {
      const twin = idx >= 4 && r() < 0.5;
      const xs = twin
        ? [243 + (r() * 40 - 20), 397 + (r() * 40 - 20)]
        : [320 + (r() * 120 - 60)];
      for (const cx of xs) {
        const gap = 128 + r() * 44;
        const gc = H / 2 + (r() * 64 - 32);
        const w = 16;
        const x = Math.round(cx - w / 2);
        const topH = Math.round(gc - gap / 2 - 24);
        const botY = Math.round(gc + gap / 2);
        if (topH > 18) obstacles.push({ x, y: 24, w, h: topH });
        if (H - 24 - botY > 18) obstacles.push({ x, y: botY, w, h: H - 24 - botY });
      }
      name = twin ? "Twin Gates" : "Single Gate";
    } else {
      const n = 1 + Math.floor(r() * Math.min(3, 1 + idx / 2));
      const names = ["Skyline", "Low Tide", "Stalactites", "Drift Blocks"];
      name = names[Math.floor(r() * names.length)] ?? "Drift Blocks";
      for (let i = 0; i < n; i += 1) {
        for (let tries = 0; tries < 12; tries += 1) {
          const w = Math.round(18 + r() * 14);
          const h = Math.round(44 + r() * 70);
          const x = Math.round(clamp(W * 0.3 + r() * W * 0.4 - w / 2, 150, 490 - w));
          const y = Math.round(r() < 0.5 ? 24 + r() * 26 : H - 24 - h - r() * 26);
          const hit = obstacles.some(
            (o) =>
              x < o.x + o.w + 12 &&
              x + w > o.x - 12 &&
              y < o.y + o.h + 12 &&
              y + h > o.y - 12,
          );
          if (!hit) {
            obstacles.push({ x, y, w, h });
            break;
          }
        }
      }
    }
  }
  return { idx, name, speedMult, aiSpeed, aiErr, obstacles };
}

/** Endless 101+ generator, ported from the legacy genEndlessLevel(). */
export function generateEndlessLevel(num: number): PongLevel {
  const n = clampLevel(num);
  const k = n - CAMPAIGN_LEVELS;
  const tier = Math.floor((k - 1) / 10);
  const cycle = (k - 1) % 5;
  const rnd = mulberry32((n * 2654435761) >>> 0);
  const base = genLevel(n, rnd);
  const pickupSets: readonly (readonly AbilityType[])[] = [
    ["grow", "fast"],
    ["slow", "ball"],
    ["shield"],
    ["grow", "shield", "fast"],
    ["slow", "ball", "shield"],
  ];
  const labels = ["Gate", "Twin", "Speed", "Shield", "Final"];
  return {
    id: n,
    name: `Tier ${tier + 1} \u00b7 ${labels[cycle] ?? "Gate"}`,
    target: Math.min(11, 9 + Math.min(2, Math.floor(tier / 3)) + (cycle === 4 ? 1 : 0)),
    aiSpeed: Math.min(380, 322 + tier * 5),
    aiErr: Math.max(6, 16 - tier),
    speedMult: Math.min(1.55, 1.32 + tier * 0.02),
    obstacles: base.obstacles,
    pickups: [...(pickupSets[cycle] ?? ["grow"])],
    pickupEvery: Math.max(2.5, 6 - tier * 0.3),
    pickupMax: Math.min(3, 1 + Math.floor(tier / 4) + (cycle === 2 ? 1 : 0)),
    modifiers: {
      padScale: 1 - Math.min(0.12, tier * 0.01),
      aiPadScale: 1 + Math.min(0.15, tier * 0.015),
      pickupDur: 1,
    },
    note: `Endless generator \u00b7 tier ${tier + 1}`,
    endless: true,
  };
}
