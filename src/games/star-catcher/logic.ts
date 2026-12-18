/*
 * Pure Star Catcher rules, ported from Gaming/star-catcher.js.
 *
 * The legacy game is an arena flight game: steer the rocket, catch stars and
 * dodge asteroids. This file keeps the legacy constants, the safety envelope
 * that makes every mission fair, the deterministic level generator, asteroid /
 * star spawning and the match simulation. No Phaser, no DOM: the Phaser scene,
 * the campaign validator and the unit tests share it.
 */

/* ------------------------------- constants ------------------------------- */

export const ARENA_W = 800;
export const ARENA_H = 520;
export const HEALTH = 3;
export const MAX_SPEED = 340;
export const ACCEL = 430;
export const ROCKET_R = 15;
export const STAR_R = 26;
export const TURN = 12;
export const STAGGER_MS = 1200;
export const MAX_ASTEROIDS = 14;
export const MAX_TARGET = 20;
export const CAMPAIGN_TOTAL = 100;
export const DEFAULT_MIX: AsteroidMix = [44, 24, 20, 12];

/* Player boost (left click) and gun (right click). */
export const BOOST_ACCEL = 1.8;
export const BOOST_MAX = 1.2;
/** Energy units per second: a full tank lasts ~1.4 s, refills in ~3 s. */
export const BOOST_DRAIN = 1 / 1.4;
export const BOOST_REGEN = 1 / 3;
export const FIRE_COOLDOWN_MS = 300;
export const BULLET_SPEED = 520;
export const BULLET_LIFE = 0.9;
export const BULLET_R = 3;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export function hitTest(ax: number, ay: number, ar: number, bx: number, by: number, br: number): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const rr = ar + br;
  return dx * dx + dy * dy < rr * rr;
}

/* --------------------------------- levels -------------------------------- */

export type AsteroidMix = [number, number, number, number];

export interface LevelConfig {
  target: number;
  timeMs: number;
  spawnStart: number;
  spawnFloor: number;
  ramp: number;
  speedMul: number;
  maxAsts: number;
  mix?: AsteroidMix;
}

export interface StarCatcherLevelData extends LevelConfig {
  id: number;
  name: string;
  mix: AsteroidMix;
}

/*
 * Safety envelope ported from the legacy game: the rocket always outruns the
 * fastest asteroid, the field stays capped, spawn spacing has a floor and the
 * timer allows at least 3.2 s per star plus a buffer.
 */
export function levelSolvable(c: LevelConfig): boolean {
  const finite = [c.target, c.timeMs, c.spawnStart, c.spawnFloor, c.ramp, c.speedMul, c.maxAsts].every(
    Number.isFinite,
  );
  return (
    finite &&
    c.target >= 1 &&
    c.target <= MAX_TARGET &&
    c.timeMs >= c.target * 3200 + 6000 &&
    260 * c.speedMul <= MAX_SPEED * 0.85 &&
    c.spawnFloor >= 500 &&
    c.maxAsts >= 1 &&
    c.maxAsts <= MAX_ASTEROIDS &&
    c.spawnStart > 0 &&
    c.ramp >= 0 &&
    c.speedMul > 0
  );
}

/** Structural and safety problems with one level (empty = valid). */
export function levelProblems(def: StarCatcherLevelData): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1) problems.push("Level id must be a positive integer.");
  if (typeof def.name !== "string" || !def.name.trim()) problems.push("Level name is empty.");
  for (const [key, value] of [
    ["target", def.target],
    ["timeMs", def.timeMs],
    ["spawnStart", def.spawnStart],
    ["spawnFloor", def.spawnFloor],
    ["ramp", def.ramp],
    ["speedMul", def.speedMul],
    ["maxAsts", def.maxAsts],
  ] as const) {
    if (!Number.isFinite(value)) problems.push(`Level ${key} must be a finite number.`);
  }
  const mix: readonly number[] = Array.isArray(def.mix) ? def.mix : [];
  if (mix.length !== 4 || mix.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    problems.push("Spawn mix must be four non-negative weights.");
  } else if (mix.reduce((sum, weight) => sum + weight, 0) <= 0) {
    problems.push("Spawn mix needs a positive total weight.");
  }
  if (!levelSolvable(def)) {
    problems.push("Level exceeds the safety envelope (time, asteroid speed, spawn floor, density or target).");
  }
  return problems;
}

export function isLevelSolvable(def: StarCatcherLevelData): boolean {
  return levelProblems(def).length === 0;
}

/** Spawn interval decays with elapsed time but never drops below the floor. */
export function spawnInterval(cfg: LevelConfig, elapsedMs: number): number {
  return Math.max(cfg.spawnFloor, cfg.spawnStart - Math.floor(elapsedMs / 1000) * cfg.ramp);
}

/* ------------------------------- seeded RNG ------------------------------ */

export type Random = () => number;

/** mulberry32, identical to the legacy rng(seed) helper. */
export function createSeededRandom(seed: number): Random {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Serializable RNG state used by the live match. */
export interface Rng {
  state: number;
}

export function createRng(seed: number): Rng {
  return { state: seed >>> 0 };
}

export function nextRandom(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* --------------------------- endless generator --------------------------- */

/**
 * Deterministic endless mission for level 101+ (legacy makeLevel). Candidates
 * that fail the safety envelope are relaxed and retried, exactly like the
 * legacy generator.
 */
export function makeLevel(level: number, seed: number): LevelConfig {
  const n = Math.max(1, Math.floor(level));
  const r = createSeededRandom(seed);
  let candidate: LevelConfig = {
    target: 8,
    timeMs: 36000,
    spawnStart: 1500,
    spawnFloor: 900,
    ramp: 10,
    speedMul: 1,
    maxAsts: 6,
  };
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const target = 8 + Math.min(10, n + Math.floor(r() * 3));
    candidate = {
      target,
      timeMs: Math.round((target * (3400 + r() * 900) + 9000) / 1000) * 1000,
      spawnStart: 1500 - Math.min(500, (n - 1) * 60) + r() * 250,
      spawnFloor: Math.max(520, 900 - n * 45 - r() * 120),
      ramp: 10 + Math.min(14, n * 1.5) + r() * 6,
      speedMul: 1 + Math.min(0.1, (n - 1) * 0.015 + r() * 0.03),
      maxAsts: Math.min(MAX_ASTEROIDS, 6 + Math.ceil(n * 0.8) + Math.floor(r() * 3)),
    };
    if (levelSolvable(candidate)) return candidate;
    candidate.speedMul *= 0.95;
    candidate.spawnFloor += 40;
    candidate.maxAsts -= 1;
    candidate.timeMs += 4000;
  }
  return candidate;
}

/** Copies a level config so cheat actions never mutate campaign data. */
export function copyConfig(level: LevelConfig): LevelConfig {
  return {
    target: level.target,
    timeMs: level.timeMs,
    spawnStart: level.spawnStart,
    spawnFloor: level.spawnFloor,
    ramp: level.ramp,
    speedMul: level.speedMul,
    maxAsts: level.maxAsts,
    mix: level.mix ? ([...level.mix] as AsteroidMix) : undefined,
  };
}

/* --------------------------------- spawning ------------------------------- */

export interface Point {
  x: number;
  y: number;
}

export type AsteroidKind = "rock" | "ice" | "iron" | "comet";

export interface Crater {
  cx: number;
  cy: number;
  cr: number;
}

export interface Asteroid extends Point {
  id: number;
  kind: AsteroidKind;
  vx: number;
  vy: number;
  r: number;
  /** Remaining hits: iron takes two bullets, everything else one. */
  hp: number;
  pts: Array<[number, number]>;
  craters: Crater[];
  /** Degrees for rocks, velocity angle for comets. */
  rot: number;
  spin: number;
  /** Ice weave amplitude / frequency / phase. */
  wa: number;
  wf: number;
  wp: number;
}

/** Picks the spawn point farthest from every obstacle (legacy spawnStar). */
export function spawnStar(rnd: Random, w: number, h: number, avoid: readonly Point[] = []): Point {
  let best: Point = { x: w / 2, y: h / 2 };
  let bestD = -1;
  for (let i = 0; i < 60; i += 1) {
    const x = 50 + rnd() * (w - 100);
    const y = 50 + rnd() * (h - 100);
    let d = Number.POSITIVE_INFINITY;
    for (const a of avoid) d = Math.min(d, Math.hypot(a.x - x, a.y - y));
    if (d > bestD) {
      bestD = d;
      best = { x, y };
    }
    if (d >= 130) return { x, y };
  }
  return best;
}

/*
 * Four asteroid variants from the legacy game: rock (standard drifter), ice
 * (small, fast, weaving), iron (big, slow) and comet (very fast, straight).
 */
export function spawnAsteroid(rnd: Random, w: number, h: number, cfg: LevelConfig): Asteroid {
  const mix = cfg.mix ?? DEFAULT_MIX;
  const total = mix[0] + mix[1] + mix[2] + mix[3] || 1;
  const roll = rnd() * total;
  const kind: AsteroidKind =
    roll < mix[0] ? "rock" : roll < mix[0] + mix[1] ? "ice" : roll < mix[0] + mix[1] + mix[2] ? "iron" : "comet";

  let r: number;
  let sp: number;
  let verts: number;
  let nCr: number;
  if (kind === "rock") {
    r = 10 + rnd() * 8;
    sp = 70 + rnd() * 80;
    verts = 7 + Math.floor(rnd() * 3);
    nCr = 1 + Math.floor(rnd() * 2);
  } else if (kind === "ice") {
    r = 7 + rnd() * 5;
    sp = 130 + rnd() * 80;
    verts = 6;
    nCr = 0;
  } else if (kind === "iron") {
    r = 16 + rnd() * 8;
    sp = 45 + rnd() * 50;
    verts = 8 + Math.floor(rnd() * 3);
    nCr = 2 + Math.floor(rnd() * 2);
  } else {
    r = 6 + rnd() * 4;
    sp = 180 + rnd() * 80;
    verts = 0;
    nCr = 0;
  }
  sp *= cfg.speedMul;

  const side = Math.floor(rnd() * 4);
  let x: number;
  let y: number;
  if (side === 0) {
    x = rnd() * w;
    y = -24;
  } else if (side === 1) {
    x = w + 24;
    y = rnd() * h;
  } else if (side === 2) {
    x = rnd() * w;
    y = h + 24;
  } else {
    x = -24;
    y = rnd() * h;
  }
  const tx = w * (0.2 + 0.6 * rnd());
  const ty = h * (0.2 + 0.6 * rnd());
  const d = Math.hypot(tx - x, ty - y) || 1;
  const vx = ((tx - x) / d) * sp;
  const vy = ((ty - y) / d) * sp;

  const pts: Array<[number, number]> = [];
  for (let i = 0; i < verts; i += 1) {
    const ang = (i / verts) * Math.PI * 2;
    let f: number;
    if (kind === "ice") f = (i % 2 ? 0.55 : 1.0) + rnd() * 0.1;
    else if (kind === "iron") f = 0.82 + 0.22 * rnd();
    else f = 0.72 + 0.34 * rnd();
    pts.push([Number((Math.cos(ang) * r * f).toFixed(1)), Number((Math.sin(ang) * r * f).toFixed(1))]);
  }
  const craters: Crater[] = [];
  for (let i = 0; i < nCr; i += 1) {
    craters.push({
      cx: Number(((rnd() - 0.5) * r * 0.9).toFixed(1)),
      cy: Number(((rnd() - 0.5) * r * 0.9).toFixed(1)),
      cr: Number((r * (0.12 + rnd() * 0.14)).toFixed(1)),
    });
  }

  return {
    id: 0,
    kind,
    x,
    y,
    vx,
    vy,
    r,
    hp: kind === "iron" ? 2 : 1,
    pts,
    craters,
    rot: kind === "comet" ? (Math.atan2(vy, vx) * 180) / Math.PI : rnd() * 360,
    spin: kind === "comet" ? 0 : (rnd() - 0.5) * (kind === "iron" ? 80 : 160),
    wa: kind === "ice" ? 30 + rnd() * 30 : 0,
    wf: kind === "ice" ? 1.5 + rnd() * 1.5 : 0,
    wp: rnd() * Math.PI * 2,
  };
}

/* ---------------------------------- ships --------------------------------- */

export interface Aim {
  x: number;
  y: number;
}

export interface ShipInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  aim: Aim | null;
  boost: boolean;
  fire: boolean;
}

export const NO_INPUT: ShipInput = {
  up: false,
  down: false,
  left: false,
  right: false,
  aim: null,
  boost: false,
  fire: false,
};

export interface Ship {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ang: number;
  tAng: number;
  hp: number;
  stars: number;
  alive: boolean;
  unlockAt: number;
  inv: number;
  /** Boost energy 0..1 and gun cooldown in ms (player seat). */
  boost: number;
  fireCd: number;
  /** Bot jitter timer / angle. */
  jt: number;
  ja: number;
}

export function freshShip(x: number, y: number): Ship {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    ang: -Math.PI / 2,
    tAng: -Math.PI / 2,
    hp: HEALTH,
    stars: 0,
    alive: true,
    unlockAt: 0,
    inv: 0,
    boost: 1,
    fireCd: 0,
    jt: 0,
    ja: 0,
  };
}

/* ---------------------------------- match --------------------------------- */

export type StarMode = "solo" | "duel";
export type StarPhase = "count" | "play" | "clear" | "over";

export interface CheatFlags {
  god: boolean;
  slow: boolean;
  magnet: boolean;
  freeze: boolean;
}

export function defaultCheats(): CheatFlags {
  return { god: false, slow: false, magnet: false, freeze: false };
}

export function anyCheats(cheats: CheatFlags): boolean {
  return cheats.god || cheats.slow || cheats.magnet || cheats.freeze;
}

export interface Star extends Point {
  id: number;
}

export interface Bullet extends Point {
  id: number;
  owner: number;
  vx: number;
  vy: number;
  life: number;
}

export interface SoloClearResult {
  kind: "clear";
  gained: number;
  left: number;
}

export interface RoundOverResult {
  kind: "over";
  winner: number | null;
  reason: string;
}

export type RoundResult = SoloClearResult | RoundOverResult;

export interface StarMatch {
  mode: StarMode;
  phase: StarPhase;
  race: boolean;
  level: number;
  seed: number;
  cfg: LevelConfig;
  rng: Rng;
  /** Elapsed play time in ms (countdown excluded). */
  gt: number;
  countT: number;
  nextSpawn: number;
  nextId: number;
  /** Coin-toss winner in race mode. */
  first: number;
  ships: Ship[];
  stars: Star[];
  asts: Asteroid[];
  bullets: Bullet[];
  result: RoundResult | null;
  score: number;
  cheated: boolean;
  cheats: CheatFlags;
}

export interface MatchOptions {
  levelIndex: number;
  level: LevelConfig;
  mode: StarMode;
  seed: number;
}

export function baseShips(mode: StarMode): Ship[] {
  return mode === "solo"
    ? [freshShip(ARENA_W / 2, ARENA_H / 2)]
    : [freshShip(ARENA_W * 0.28, ARENA_H / 2), freshShip(ARENA_W * 0.72, ARENA_H / 2)];
}

/** Respawns a star away from ships, the other star and every asteroid. */
export function newStar(st: StarMatch, skipId: number): Star {
  const avoid: Point[] = [];
  for (const ship of st.ships) if (ship.alive) avoid.push({ x: ship.x, y: ship.y });
  for (const star of st.stars) if (star.id !== skipId) avoid.push(star);
  for (const ast of st.asts) avoid.push(ast);
  const p = spawnStar(() => nextRandom(st.rng), ARENA_W, ARENA_H, avoid);
  return { id: st.nextId++, x: p.x, y: p.y };
}

export function createMatch(options: MatchOptions): StarMatch {
  const race = options.mode === "duel";
  const rng = createRng(options.seed);
  const match: StarMatch = {
    mode: options.mode,
    phase: "count",
    race,
    level: Math.max(1, Math.floor(options.levelIndex)),
    seed: options.seed >>> 0,
    cfg: copyConfig(options.level),
    rng,
    gt: 0,
    countT: race ? 3200 : 1400,
    nextSpawn: options.level.spawnStart,
    nextId: 1,
    first: race ? (nextRandom(rng) < 0.5 ? 0 : 1) : 0,
    ships: baseShips(options.mode),
    stars: [],
    asts: [],
    bullets: [],
    result: null,
    score: 0,
    cheated: false,
    cheats: defaultCheats(),
  };
  match.stars = [newStar(match, -1), newStar(match, -1)];
  return match;
}

/* -------------------------------- simulation ------------------------------ */

/** Rocket physics from the legacy game: accelerate, damp, cap, clamp, turn. */
export function physics(s: Ship, ax: number, ay: number, dt: number, accel: number, max: number): void {
  if (ax || ay) {
    const d = Math.hypot(ax, ay);
    s.vx += (ax / d) * accel * dt;
    s.vy += (ay / d) * accel * dt;
    s.tAng = Math.atan2(ay, ax);
  } else if (Math.hypot(s.vx, s.vy) > 30) {
    s.tAng = Math.atan2(s.vy, s.vx);
  }
  const fr = Math.exp(-2.6 * dt);
  s.vx *= fr;
  s.vy *= fr;
  const sp = Math.hypot(s.vx, s.vy);
  if (sp > max) {
    s.vx = (s.vx / sp) * max;
    s.vy = (s.vy / sp) * max;
  }
  s.x = clamp(s.x + s.vx * dt, 16, ARENA_W - 16);
  s.y = clamp(s.y + s.vy * dt, 16, ARENA_H - 16);
  const da = wrapPi(s.tAng - s.ang);
  const turn = TURN * dt;
  s.ang += clamp(da, -turn, turn);
}

/** Legacy bot: chase the nearest star, dodge asteroids, avoid the edges. */
export function botInput(s: Ship, st: StarMatch, dt: number): [number, number] {
  s.jt -= dt * 1000;
  if (s.jt <= 0) {
    s.jt = 300 + nextRandom(st.rng) * 250;
    s.ja = (nextRandom(st.rng) - 0.5) * 0.6;
  }
  let target: Point | null = null;
  let bd = Number.POSITIVE_INFINITY;
  for (const star of st.stars) {
    const d = Math.hypot(star.x - s.x, star.y - s.y);
    if (d < bd) {
      bd = d;
      target = star;
    }
  }
  if (!target) return [0, 0];
  let ax = (target.x - s.x) / (bd || 1);
  let ay = (target.y - s.y) / (bd || 1);
  const ca = Math.cos(s.ja);
  const sa = Math.sin(s.ja);
  const rx = ax * ca - ay * sa;
  ay = ax * sa + ay * ca;
  ax = rx;
  for (const a of st.asts) {
    const dx = s.x - a.x;
    const dy = s.y - a.y;
    const d = Math.hypot(dx, dy);
    const R = a.r + 120;
    if (d < R && d > 0.01) {
      const wgt = (1 - d / R) * 2.4;
      ax += (dx / d) * wgt;
      ay += (dy / d) * wgt;
    }
  }
  if (s.x < 60) ax += 0.8;
  if (s.x > ARENA_W - 60) ax -= 0.8;
  if (s.y < 60) ay += 0.8;
  if (s.y > ARENA_H - 60) ay -= 0.8;
  const L = Math.hypot(ax, ay) || 1;
  return [ax / L, ay / L];
}

/** One bullet from the rocket nose, aimed at the pointer when given. */
export function spawnBullet(st: StarMatch, ship: Ship, owner: number, aim: Aim | null = null): Bullet {
  let dx = Math.cos(ship.ang);
  let dy = Math.sin(ship.ang);
  if (aim) {
    const ax = aim.x - ship.x;
    const ay = aim.y - ship.y;
    const d = Math.hypot(ax, ay);
    if (d > 8) {
      dx = ax / d;
      dy = ay / d;
    }
  }
  const bullet: Bullet = {
    id: st.nextId++,
    owner,
    x: ship.x + dx * 18,
    y: ship.y + dy * 18,
    vx: dx * BULLET_SPEED,
    vy: dy * BULLET_SPEED,
    life: BULLET_LIFE,
  };
  st.bullets.push(bullet);
  return bullet;
}

export function finishSoloClear(st: StarMatch): void {
  if (st.phase !== "play") return;
  const left = Math.max(0, st.cfg.timeMs - st.gt);
  const ship = st.ships[0];
  const gained = st.cfg.target * 100 + (ship?.hp ?? 0) * 75 + Math.ceil(left / 1000) * 10;
  st.score += gained;
  st.result = { kind: "clear", gained, left: Math.ceil(left / 1000) };
  st.phase = "clear";
}

export function finishOver(st: StarMatch, winner: number | null, reason: string): void {
  if (st.phase === "over") return;
  st.phase = "over";
  st.result = { kind: "over", winner, reason };
}

/**
 * Advances the match one tick. `input` is the human seat input; the bot seat
 * in duel mode is driven by the ported legacy AI instead.
 */
export function stepMatch(st: StarMatch, dt: number, input: ShipInput = NO_INPUT): void {
  if (st.phase === "count") {
    st.countT -= dt * 1000;
    if (st.countT <= 0) {
      st.phase = "play";
      st.gt = 0;
      st.ships.forEach((ship, index) => {
        ship.unlockAt = st.race ? (index === st.first ? 0 : STAGGER_MS) : 0;
      });
    }
    return;
  }
  if (st.phase !== "play") return;

  st.gt += dt * 1000;
  if (st.gt >= st.cfg.timeMs) {
    if (st.race) {
      const a = st.ships[0]?.stars ?? 0;
      const b = st.ships[1]?.stars ?? 0;
      finishOver(st, a === b ? -1 : a > b ? 0 : 1, "Time ran out.");
    } else {
      finishOver(st, null, `Time ran out with ${st.ships[0]?.stars ?? 0} of ${st.cfg.target} stars.`);
    }
    return;
  }

  /* controls -> physics */
  st.ships.forEach((ship, index) => {
    if (!ship.alive) return;
    if (ship.fireCd > 0) ship.fireCd = Math.max(0, ship.fireCd - dt * 1000);
    const isBot = st.mode === "duel" && index === 1;
    let ax = 0;
    let ay = 0;
    let boosting = false;
    if (st.gt >= ship.unlockAt) {
      if (isBot) {
        [ax, ay] = botInput(ship, st, dt);
      } else {
        ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        ay = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        if (input.aim) {
          const dx = input.aim.x - ship.x;
          const dy = input.aim.y - ship.y;
          const d = Math.hypot(dx, dy);
          if (d > 14) {
            ax = dx / d;
            ay = dy / d;
          }
        }
        boosting = input.boost && ship.boost > 0 && (ax !== 0 || ay !== 0);
        if (input.fire && ship.fireCd <= 0) {
          spawnBullet(st, ship, index, input.aim);
          ship.fireCd = FIRE_COOLDOWN_MS;
        }
      }
    }
    if (boosting) ship.boost = Math.max(0, ship.boost - dt * BOOST_DRAIN);
    else ship.boost = Math.min(1, ship.boost + dt * BOOST_REGEN);
    physics(
      ship,
      ax,
      ay,
      dt,
      isBot ? ACCEL * 0.92 : boosting ? ACCEL * BOOST_ACCEL : ACCEL,
      isBot ? MAX_SPEED * 0.88 : boosting ? MAX_SPEED * BOOST_MAX : MAX_SPEED,
    );
  });

  /* asteroid spawn (density capped so the mission stays solvable) */
  if (st.gt >= st.nextSpawn) {
    if (st.asts.length < st.cfg.maxAsts) {
      const ast = spawnAsteroid(() => nextRandom(st.rng), ARENA_W, ARENA_H, st.cfg);
      ast.id = st.nextId++;
      st.asts.push(ast);
      st.nextSpawn = st.gt + spawnInterval(st.cfg, st.gt);
    } else {
      st.nextSpawn = st.gt + 250;
    }
  }

  /* asteroid movement + collisions */
  const slowF = st.cheats.slow ? 0.45 : 1;
  const frozen = st.cheats.freeze;
  for (let i = st.asts.length - 1; i >= 0; i -= 1) {
    const ast = st.asts[i];
    if (!ast) continue;
    if (!frozen) {
      ast.x += ast.vx * slowF * dt;
      ast.y += ast.vy * slowF * dt;
      if (ast.kind === "ice") {
        const sp = Math.hypot(ast.vx, ast.vy) || 1;
        const w = Math.cos(st.gt * 0.001 * ast.wf + ast.wp) * ast.wa;
        ast.x += (-ast.vy / sp) * w * slowF * dt;
        ast.y += (ast.vx / sp) * w * slowF * dt;
      }
      if (ast.kind === "comet") ast.rot = (Math.atan2(ast.vy, ast.vx) * 180) / Math.PI;
      else ast.rot += ast.spin * slowF * dt;
    }
    if (ast.x < -90 || ast.x > ARENA_W + 90 || ast.y < -90 || ast.y > ARENA_H + 90) {
      st.asts.splice(i, 1);
      continue;
    }
    for (let si = 0; si < st.ships.length; si += 1) {
      const ship = st.ships[si];
      if (!ship || !ship.alive || st.gt < ship.inv) continue;
      if (st.cheats.god && si === 0) continue;
      if (hitTest(ast.x, ast.y, ast.r * 0.85, ship.x, ship.y, ROCKET_R)) {
        ship.hp -= 1;
        st.asts.splice(i, 1);
        if (ship.hp <= 0) {
          ship.alive = false;
          if (st.race) finishOver(st, 1 - si, `${si === 0 ? "Your" : "Rival"} hull was destroyed.`);
          else finishOver(st, null, `Hull destroyed with ${ship.stars} of ${st.cfg.target} stars.`);
          return;
        }
        ship.inv = st.gt + 1400;
        const dx = ship.x - ast.x;
        const dy = ship.y - ast.y;
        const d = Math.hypot(dx, dy) || 1;
        ship.vx = (dx / d) * 260;
        ship.vy = (dy / d) * 260;
        break;
      }
    }
  }

  /* player bullets: fly, expire and break asteroids (no score) */
  for (let i = st.bullets.length - 1; i >= 0; i -= 1) {
    const bullet = st.bullets[i];
    if (!bullet) continue;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (
      bullet.life <= 0 ||
      bullet.x < -20 ||
      bullet.x > ARENA_W + 20 ||
      bullet.y < -20 ||
      bullet.y > ARENA_H + 20
    ) {
      st.bullets.splice(i, 1);
      continue;
    }
    for (let ai = st.asts.length - 1; ai >= 0; ai -= 1) {
      const ast = st.asts[ai];
      if (!ast) continue;
      if (!hitTest(bullet.x, bullet.y, BULLET_R, ast.x, ast.y, ast.r * 0.85)) continue;
      ast.hp -= 1;
      st.bullets.splice(i, 1);
      if (ast.hp <= 0) st.asts.splice(ai, 1);
      break;
    }
  }

  /* stars: magnet cheat + collection */
  const me = st.ships[0];
  for (let i = 0; i < st.stars.length; i += 1) {
    const star = st.stars[i];
    if (!star) continue;
    if (st.cheats.magnet && me?.alive) {
      const dx = me.x - star.x;
      const dy = me.y - star.y;
      const d = Math.hypot(dx, dy);
      if (d < 170 && d > 1) {
        star.x += (dx / d) * 260 * dt;
        star.y += (dy / d) * 260 * dt;
      }
    }
    for (let si = 0; si < st.ships.length; si += 1) {
      const ship = st.ships[si];
      if (!ship || !ship.alive) continue;
      if (hitTest(star.x, star.y, STAR_R - 10, ship.x, ship.y, ROCKET_R)) {
        ship.stars += 1;
        if (ship.stars >= st.cfg.target) {
          if (st.race) finishOver(st, si, "Star target reached first.");
          else finishSoloClear(st);
          return;
        }
        st.stars[i] = newStar(st, star.id);
        break;
      }
    }
  }
}
