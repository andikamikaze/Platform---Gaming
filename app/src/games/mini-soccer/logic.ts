/*
 * Pure Mini Soccer rules, pitch geometry, ball physics and bot AI, ported
 * from Gaming/mini-soccer.js. No Phaser, no DOM: shared by the play session,
 * the Phaser scene, the campaign validator and unit tests.
 *
 * Teams attack sideways: team 0 (blue) attacks the right goal, team 1 (red)
 * attacks the left goal.
 */

/* ------------------------------- geometry ------------------------------- */

export interface Vec {
  x: number;
  y: number;
}

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const W = 880;
export const H = 520;
export const LEFT = 40;
export const RIGHT = 840;
export const TOP = 40;
export const BOT = 480;
export const CX = (LEFT + RIGHT) / 2;
export const CY = (TOP + BOT) / 2;

/** Half height of the goal mouth. */
export const MOUTH_HALF = 52;
export const BALL_R = 8;
export const PLAYER_R = 13;
/** Control / dribble radius. */
export const CTRL_R = 30;
export const KICK_MIN = 300;
export const KICK_MAX = 650;
export const SLIDE_SPEED = 440;
export const SLIDE_TIME = 0.32;
export const SLIDE_CD = 1.25;
export const STUN_TIME = 0.55;
export const BALL_FRICTION = 215;
export const P_ACC = 1250;
export const P_FRIC = 5.2;
export const P_SPEED = 238;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Mulberry32: deterministic RNG shared by level generation and tests. */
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

/* ------------------------------- collision ------------------------------- */

/**
 * Circle vs axis-aligned rectangle. Pushes the body out; when `bounce` is set
 * the velocity is reflected with the legacy restitution.
 */
export function circleRect(o: Body, r: number, rect: Obstacle, bounce: boolean): boolean {
  const cx = clamp(o.x, rect.x, rect.x + rect.w);
  const cy = clamp(o.y, rect.y, rect.y + rect.h);
  const dx = o.x - cx;
  const dy = o.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= r) return false;
  if (d < 0.0001) {
    const l = o.x - rect.x;
    const rr = rect.x + rect.w - o.x;
    const t = o.y - rect.y;
    const bb = rect.y + rect.h - o.y;
    const m = Math.min(l, rr, t, bb);
    if (m === l) {
      o.x = rect.x - r;
      if (bounce && o.vx > 0) o.vx = -o.vx * 0.65;
    } else if (m === rr) {
      o.x = rect.x + rect.w + r;
      if (bounce && o.vx < 0) o.vx = -o.vx * 0.65;
    } else if (m === t) {
      o.y = rect.y - r;
      if (bounce && o.vy > 0) o.vy = -o.vy * 0.65;
    } else {
      o.y = rect.y + rect.h + r;
      if (bounce && o.vy < 0) o.vy = -o.vy * 0.65;
    }
    return true;
  }
  const nx = dx / d;
  const ny = dy / d;
  o.x = cx + nx * r;
  o.y = cy + ny * r;
  if (bounce) {
    const vn = o.vx * nx + o.vy * ny;
    if (vn < 0) {
      o.vx -= 1.65 * vn * nx;
      o.vy -= 1.65 * vn * ny;
    }
  }
  return true;
}

/**
 * BFS grid check: is there a path from the kickoff spot to the front of the
 * right goal? Obstacles are inflated by player + ball radius so the lane
 * really fits. Ported from the legacy level generator.
 */
export function levelSolvable(obstacles: readonly Obstacle[], mouthHalf = MOUTH_HALF): boolean {
  const cell = 20;
  const cols = Math.ceil((RIGHT - LEFT) / cell);
  const rows = Math.ceil((BOT - TOP) / cell);
  const pad = PLAYER_R + BALL_R + 2;
  const blocked = new Uint8Array(cols * rows);
  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      const x = LEFT + gx * cell + cell / 2;
      const y = TOP + gy * cell + cell / 2;
      for (const ob of obstacles) {
        if (x > ob.x - pad && x < ob.x + ob.w + pad && y > ob.y - pad && y < ob.y + ob.h + pad) {
          blocked[gy * cols + gx] = 1;
          break;
        }
      }
    }
  }
  const sx = Math.floor((CX - LEFT) / cell);
  const sy = Math.floor((CY - TOP) / cell);
  const start = sy * cols + sx;
  if (blocked[start]) return false;
  const stack = [start];
  const seen = new Uint8Array(cols * rows);
  seen[start] = 1;
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (stack.length) {
    const c = stack.pop();
    if (c === undefined) break;
    const gx = c % cols;
    const gy = (c / cols) | 0;
    const wx = LEFT + gx * cell + cell / 2;
    const wy = TOP + gy * cell + cell / 2;
    if (wx > RIGHT - 70 && wy > CY - mouthHalf + 12 && wy < CY + mouthHalf - 12) return true;
    for (const [dx, dy] of dirs) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = ny * cols + nx;
      if (!blocked[ni] && !seen[ni]) {
        seen[ni] = 1;
        stack.push(ni);
      }
    }
  }
  return false;
}

/* -------------------------------- levels -------------------------------- */

export type DiffKey = "easy" | "normal" | "hard";

export interface DiffConfig {
  sp: number;
  acc: number;
  noise: number;
  slideP: number;
  range: number;
}

export const DIFFS: Record<DiffKey, DiffConfig> = {
  easy: { sp: 170, acc: 820, noise: 96, slideP: 0.012, range: 250 },
  normal: { sp: 202, acc: 900, noise: 60, slideP: 0.03, range: 275 },
  hard: { sp: 236, acc: 1010, noise: 30, slideP: 0.055, range: 300 },
};

/** One campaign level: a match challenge (target goals, clock, arena). */
export interface SoccerLevel {
  n: number;
  diff: DiffKey;
  /** Goals the blue team must score before the clock runs out. */
  target: number;
  /** Seconds. */
  time: number;
  /** AI defenders; the opponent team is 1 keeper + defs. */
  defs: number;
  obstacles: Obstacle[];
  seed?: number;
  endless?: boolean;
  predefined?: boolean;
}

export function isDiffKey(value: string): value is DiffKey {
  return value === "easy" || value === "normal" || value === "hard";
}

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: SoccerLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.n) || level.n < 1) problems.push("Level number must be a positive integer.");
  if (!isDiffKey(level.diff)) problems.push(`Unknown AI profile "${level.diff}".`);
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 9) {
    problems.push(`Target ${level.target} must be an integer between 1 and 9.`);
  }
  if (!Number.isFinite(level.time) || level.time < 15 || level.time > 300) {
    problems.push(`Time ${level.time} must be between 15 and 300 seconds.`);
  }
  if (!Number.isInteger(level.defs) || level.defs < 0 || level.defs > 5) {
    problems.push(`Defender count ${level.defs} must be an integer between 0 and 5.`);
  }
  if (!Array.isArray(level.obstacles)) {
    problems.push("Obstacles must be an array.");
    return problems;
  }
  const pad = PLAYER_R + BALL_R;
  level.obstacles.forEach((ob, index) => {
    if (![ob.x, ob.y, ob.w, ob.h].every((v) => Number.isFinite(v)) || ob.w <= 0 || ob.h <= 0) {
      problems.push(`Obstacle ${index + 1} has an invalid size or position.`);
      return;
    }
    if (ob.x < LEFT || ob.x + ob.w > RIGHT || ob.y < TOP || ob.y + ob.h > BOT) {
      problems.push(`Obstacle ${index + 1} leaves the pitch.`);
    }
    if (ob.x - pad < CX && ob.x + ob.w + pad > CX && ob.y - pad < CY && ob.y + ob.h + pad > CY) {
      problems.push(`Obstacle ${index + 1} blocks the kickoff spot.`);
    }
  });
  return problems;
}

/** A level is solvable when it is valid and a ball lane exists to the goal. */
export function isLevelSolvable(level: SoccerLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return levelSolvable(level.obstacles, MOUTH_HALF);
}

/**
 * Deterministic endless generator for level 101+, ported from the legacy
 * game. The seed is derived from the level number, never Math.random().
 * It retries until the BFS finds a lane and falls back to an open pitch.
 */
export function generateEndlessLevel(num: number): SoccerLevel {
  const n = Math.max(101, Math.floor(Number(num) || 101));
  const seed = (Math.imul(n, 0x9e3779b1) + 0x85ebca6b) >>> 0;
  const rnd = mulberry32(((seed >>> 0) ^ (Math.imul(n, 0x9e3779b1) >>> 0)) >>> 0);
  const tier = n - 100;
  const defs = 4;
  const target = Math.min(7, 5 + Math.floor(tier / 25));
  const time = Math.max(30, 40 - Math.floor(tier / 12) * 2);
  let want = Math.min(5 + Math.floor(tier / 10), 8);
  let obstacles: Obstacle[] = [];
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (attempt > 0 && attempt % 8 === 0) want = Math.max(0, want - 1);
    obstacles = [];
    for (let i = 0; i < want; i += 1) {
      for (let t = 0; t < 8; t += 1) {
        const w = Math.round(28 + rnd() * 62);
        const h = Math.round(28 + rnd() * 84);
        const x = Math.round(470 + rnd() * (RIGHT - 80 - 470 - w));
        const y = Math.round(TOP + 22 + rnd() * (BOT - TOP - 44 - h));
        const cand: Obstacle = { x, y, w, h };
        let ok = true;
        for (const o of obstacles) {
          if (
            cand.x < o.x + o.w + 40 &&
            cand.x + cand.w > o.x - 40 &&
            cand.y < o.y + o.h + 40 &&
            cand.y + cand.h > o.y - 40
          ) {
            ok = false;
            break;
          }
        }
        if (ok) {
          obstacles.push(cand);
          break;
        }
      }
    }
    if (levelSolvable(obstacles, MOUTH_HALF)) break;
    if (attempt === 59) obstacles = [];
  }
  return {
    n,
    seed,
    target,
    time,
    defs,
    obstacles,
    diff: "hard",
    endless: true,
  };
}

/* ------------------------------ match state ------------------------------ */

export type TeamId = 0 | 1;
export type Role = "gk" | "def" | "atk";
export type MatchPhase = "lobby" | "toss" | "kickoff" | "play" | "goal" | "clear" | "fail" | "end";
export type MessageTone = "ink" | "blue" | "red";

export interface PlayerState extends Body {
  team: TeamId;
  role: Role;
  num: number;
  /** Facing unit vector. */
  fx: number;
  fy: number;
  stun: number;
  slide: number;
  /** Slide cooldown. */
  scd: number;
  /** Kick cooldown. */
  kcd: number;
  charge: number;
}

export type BallState = Body;

export interface MatchMessage {
  text: string;
  tone: MessageTone;
  t: number;
}

export interface HumanInput {
  x: number;
  y: number;
  /** Aim override (mouse / touch) is active. */
  ao: boolean;
  ax: number;
  ay: number;
  /** Shoot charge held. */
  held: boolean;
  /** Shoot released this step. */
  rel: boolean;
  /** Slide edge. */
  sl: boolean;
  /** Pass edge. */
  pa: boolean;
  /** Switch player edge. */
  sw: boolean;
}

export interface HumanSeat {
  team: TeamId;
  slot: number;
  inp: HumanInput;
}

export const NO_HUMAN_INPUT: HumanInput = {
  x: 0,
  y: 0,
  ao: false,
  ax: CX,
  ay: CY,
  held: false,
  rel: false,
  sl: false,
  pa: false,
  sw: false,
};

export function blankInput(): HumanInput {
  return { ...NO_HUMAN_INPUT };
}

export interface CheatFlags {
  speed?: boolean;
  power?: boolean;
  magnet?: boolean;
  tame?: boolean;
  freeze?: boolean;
  biggoal?: boolean;
  notime?: boolean;
  noclip?: boolean;
}

export type SoccerEventType =
  | "kick"
  | "pass"
  | "slide"
  | "tackle"
  | "goal"
  | "clear"
  | "fail"
  | "end";

export interface SoccerEvent {
  type: SoccerEventType;
  team?: TeamId;
  x?: number;
  y?: number;
}

export interface MatchState {
  v: number;
  type: "match" | "level";
  phase: MatchPhase;
  phaseT: number;
  t: number;
  dur: number;
  size: number;
  oppSize: number;
  diff: DiffKey;
  level: SoccerLevel | null;
  mouthHalf: number;
  players: PlayerState[];
  ball: BallState;
  owner: number;
  lock: number;
  score: [number, number];
  kick: TeamId;
  ctrl: number;
  msg: MatchMessage | null;
  pend: "clear" | null;
  seq: number;
  random: () => number;
  events: SoccerEvent[];
}

function emit(s: MatchState, type: SoccerEventType, data: Omit<SoccerEvent, "type"> = {}): void {
  s.events.push({ type, ...data });
  if (s.events.length > 80) s.events.shift();
}

/** Returns and clears the queued render/audio events. */
export function drainEvents(s: MatchState): SoccerEvent[] {
  const out = s.events;
  s.events = [];
  return out;
}

export function setMessage(s: MatchState, text: string, tone: MessageTone, t: number): void {
  s.msg = { text, tone, t };
}

export function buildTeam(teamIdx: TeamId, size: number): PlayerState[] {
  const dir = teamIdx === 0 ? 1 : -1;
  const roles: Role[] = [];
  if (size >= 2) roles.push("gk");
  const m = size - roles.length;
  const defs = Math.floor(m / 2);
  const atks = m - defs;
  for (let i = 0; i < defs; i += 1) roles.push("def");
  for (let i = 0; i < atks; i += 1) roles.push("atk");
  return roles.map((role, i) => ({
    team: teamIdx,
    role,
    num: i + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    fx: dir,
    fy: 0,
    stun: 0,
    slide: 0,
    scd: 0,
    kcd: 0,
    charge: 0,
  }));
}

export function outfieldSlots(s: MatchState, team: TeamId): number[] {
  const slots: number[] = [];
  s.players.forEach((p, i) => {
    if (p.team === team && p.role !== "gk") slots.push(i);
  });
  return slots;
}

export function placeFormation(s: MatchState, kickTeam: TeamId): void {
  const counts: Array<Record<Role, number>> = [
    { gk: 0, def: 0, atk: 0 },
    { gk: 0, def: 0, atk: 0 },
  ];
  for (const p of s.players) {
    const c = counts[p.team];
    if (c) c[p.role] += 1;
  }
  const seen: Array<Record<Role, number>> = [
    { gk: 0, def: 0, atk: 0 },
    { gk: 0, def: 0, atk: 0 },
  ];
  let kicked = false;
  const spread = (n: number, i: number): number =>
    n <= 1 ? CY : TOP + 95 + i * ((BOT - TOP - 190) / (n - 1));
  for (const p of s.players) {
    const dir = p.team === 0 ? 1 : -1;
    const gx = p.team === 0 ? LEFT : RIGHT;
    const seenTeam = seen[p.team];
    const countTeam = counts[p.team];
    const idx = seenTeam ? seenTeam[p.role]++ : 0;
    const cnt = countTeam ? countTeam[p.role] : 1;
    let x: number;
    let y: number;
    if (p.role === "gk") {
      x = gx + dir * 26;
      y = CY;
    } else if (p.role === "def") {
      x = gx + dir * 150;
      y = spread(cnt, idx);
    } else {
      x = CX - dir * 110;
      y = spread(cnt, idx);
    }
    if (kickTeam === p.team && p.role === "atk" && !kicked) {
      x = CX - dir * (CTRL_R + 8);
      y = CY;
      kicked = true;
    }
    p.x = clamp(x, LEFT + PLAYER_R, RIGHT - PLAYER_R);
    p.y = clamp(y, TOP + PLAYER_R, BOT - PLAYER_R);
    p.vx = 0;
    p.vy = 0;
    p.fx = dir;
    p.fy = 0;
    p.stun = 0;
    p.slide = 0;
    p.scd = 0;
    p.kcd = 0;
    p.charge = 0;
  }
  s.ball.x = CX;
  s.ball.y = CY;
  s.ball.vx = 0;
  s.ball.vy = 0;
  s.owner = -1;
  s.lock = 0.25;
}

export interface MatchOptions {
  type?: "match" | "level";
  level?: SoccerLevel | null;
  size?: number;
  diff?: DiffKey;
  dur?: number;
  random?: () => number;
}

/** Builds a fresh match, already placed and with the kickoff overlay set. */
export function createMatch(options: MatchOptions = {}): MatchState {
  const random = options.random ?? Math.random;
  const level = options.level ?? null;
  const type: "match" | "level" = level ? "level" : (options.type ?? "match");
  const size = clamp(Math.round(options.size ?? 3), 1, 5);
  const oppSize = type === "level" && level ? 1 + level.defs : size;
  const diff: DiffKey = type === "level" && level ? level.diff : (options.diff ?? "normal");
  const dur = clamp(Math.round(options.dur ?? 90), 30, 300);
  const players = [...buildTeam(0, size), ...buildTeam(1, oppSize)];
  const s: MatchState = {
    v: 2,
    type,
    phase: "lobby",
    phaseT: 0,
    t: type === "level" && level ? level.time : dur,
    dur,
    size,
    oppSize,
    diff,
    level,
    mouthHalf: MOUTH_HALF,
    players,
    ball: { x: CX, y: CY, vx: 0, vy: 0 },
    owner: -1,
    lock: 0,
    score: [0, 0],
    kick: 0,
    ctrl: 0,
    msg: null,
    pend: null,
    seq: 0,
    random,
    events: [],
  };
  const outs = outfieldSlots(s, 0);
  const atk = players.findIndex((p) => p.team === 0 && p.role === "atk");
  s.ctrl = atk >= 0 ? atk : (outs[0] ?? 0);
  if (type === "level" && level) {
    s.kick = 0;
    placeFormation(s, 0);
    s.phase = "kickoff";
    s.phaseT = 1.2;
    setMessage(s, `LEVEL ${level.n} \u2014 CETAK ${level.target} GOL`, "ink", 1.2);
  } else {
    s.kick = random() < 0.5 ? 0 : 1;
    placeFormation(s, s.kick);
    s.phase = "toss";
    s.phaseT = 1.6;
    setMessage(
      s,
      s.kick === 0 ? "UNDIAN: KAMU KICK OFF!" : "UNDIAN: BOT KICK OFF",
      s.kick === 0 ? "blue" : "red",
      1.6,
    );
  }
  return s;
}

/* ------------------------------ ball physics ----------------------------- */

/**
 * Pure ball step: friction, wall/obstacle bounce and goal detection.
 * Returns the scoring team index (0 right goal, 1 left goal) or null.
 */
export function stepBall(
  b: BallState,
  dt: number,
  obstacles: readonly Obstacle[],
  mouthHalf: number,
  noclip: boolean,
  friction = BALL_FRICTION,
): TeamId | null {
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 0) {
    const ns = Math.max(0, sp - friction * dt);
    b.vx *= ns / sp;
    b.vy *= ns / sp;
  }
  if (!noclip) {
    for (const ob of obstacles) circleRect(b, BALL_R, ob, true);
  }
  if (b.y < TOP + BALL_R) {
    b.y = TOP + BALL_R;
    b.vy = Math.abs(b.vy) * 0.72;
  }
  if (b.y > BOT - BALL_R) {
    b.y = BOT - BALL_R;
    b.vy = -Math.abs(b.vy) * 0.72;
  }
  const y0 = CY - mouthHalf;
  const y1 = CY + mouthHalf;
  const inMouth = b.y > y0 + 3 && b.y < y1 - 3;
  let goal: TeamId | null = null;
  if (b.x < LEFT + BALL_R) {
    if (inMouth) {
      if (b.x < LEFT - 6) goal = 1;
    } else {
      b.x = LEFT + BALL_R;
      b.vx = Math.abs(b.vx) * 0.72;
    }
  }
  if (b.x > RIGHT - BALL_R) {
    if (inMouth) {
      if (b.x > RIGHT + 6) goal = 0;
    } else {
      b.x = RIGHT - BALL_R;
      b.vx = -Math.abs(b.vx) * 0.72;
    }
  }
  return goal;
}

/* -------------------------------- actions -------------------------------- */

function tryKick(s: MatchState, p: PlayerState, i: number, dir: Vec, charge: number, cheats: CheatFlags | null): boolean {
  const b = s.ball;
  if (s.owner !== i && dist(p, b) > CTRL_R + 8) return false;
  let pow = KICK_MIN + (KICK_MAX - KICK_MIN) * clamp(charge, 0, 1);
  if (cheats?.power && p.team === 0) pow *= 1.55;
  b.vx = dir.x * pow;
  b.vy = dir.y * pow;
  s.owner = -1;
  s.lock = 0.22;
  p.charge = 0;
  emit(s, "kick", { team: p.team, x: b.x, y: b.y });
  return true;
}

function tryPass(s: MatchState, p: PlayerState, i: number): void {
  if (s.owner !== i && dist(p, s.ball) > CTRL_R + 8) return;
  const dir = p.team === 0 ? 1 : -1;
  let best: PlayerState | null = null;
  let bestScore = -1e9;
  let bestDist = 0;
  s.players.forEach((q, j) => {
    if (j === i || q.team !== p.team || q.role === "gk") return;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 50 || d > 470) return;
    const score = dx * dir - Math.abs(dy) * 0.35 - d * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = q;
      bestDist = d;
    }
  });
  if (best) {
    const mate = best as PlayerState;
    const tx = mate.x + mate.vx * 0.25 - p.x;
    const ty = mate.y + mate.vy * 0.25 - p.y;
    const m = Math.hypot(tx, ty) || 1;
    const pow = clamp(bestDist * 1.7, 280, 500);
    s.ball.vx = (tx / m) * pow;
    s.ball.vy = (ty / m) * pow;
  } else {
    s.ball.vx = p.fx * 300;
    s.ball.vy = p.fy * 300;
  }
  s.owner = -1;
  s.lock = 0.18;
  p.charge = 0;
  emit(s, "pass", { team: p.team, x: s.ball.x, y: s.ball.y });
}

export interface AiDecision {
  mx: number;
  my: number;
  aim: Vec | null;
  shoot: boolean;
  ch: number;
  slide: boolean;
  pass: boolean;
}

/**
 * Per-player bot brain: the keeper guards the line, the chaser hunts the ball
 * and the others hold supporting positions. Ported from the legacy aiThink.
 */
export function aiThink(
  s: MatchState,
  p: PlayerState,
  i: number,
  cfg: DiffConfig,
  chaser: readonly number[],
  obstacles: readonly Obstacle[],
): AiDecision {
  const b = s.ball;
  const dir = p.team === 0 ? 1 : -1;
  const goalX = p.team === 0 ? RIGHT : LEFT;
  const out: AiDecision = { mx: 0, my: 0, aim: null, shoot: false, ch: 0.6, slide: false, pass: false };
  const move = (tx: number, ty: number): void => {
    let dx = tx - p.x;
    let dy = ty - p.y;
    for (const ob of obstacles) {
      const cx = clamp(p.x, ob.x, ob.x + ob.w);
      const cy = clamp(p.y, ob.y, ob.y + ob.h);
      const ax = p.x - cx;
      const ay = p.y - cy;
      const d = Math.hypot(ax, ay);
      if (d < 64 && d > 0.001) {
        const w = (1 - d / 64) * 90;
        dx += (ax / d) * w;
        dy += (ay / d) * w;
      }
    }
    const m = Math.hypot(dx, dy);
    if (m > 4) {
      out.mx = dx / m;
      out.my = dy / m;
    }
  };
  if (p.role === "gk") {
    const gx = (p.team === 0 ? LEFT : RIGHT) + dir * 24;
    let tx = gx;
    let ty = clamp(b.y, CY - s.mouthHalf + 10, CY + s.mouthHalf - 10);
    const close = Math.abs(b.x - gx) < 120 && Math.abs(b.y - CY) < s.mouthHalf + 70;
    if (close) {
      tx = gx + dir * 26;
      ty = b.y;
    }
    move(tx, ty);
    const d = dist(p, b);
    if (d < CTRL_R + 6 && Math.hypot(b.vx, b.vy) < 430 && p.kcd <= 0) {
      out.shoot = true;
      out.ch = 0.85;
      p.kcd = 0.8;
      out.aim = { x: p.x + dir * 320, y: CY + (s.random() - 0.5) * 170 };
    } else if (close && p.scd <= 0 && Math.hypot(b.vx, b.vy) > 260 && b.vx * dir < -80 && d < 120 && s.random() < 0.35) {
      out.slide = true;
      out.aim = { x: b.x, y: b.y };
    }
    return out;
  }
  const isChaser = chaser[p.team] === i;
  const ownHalf = p.team === 0 ? b.x < CX : b.x > CX;
  if (s.owner === i) {
    const dGoal = Math.hypot(goalX - p.x, CY - p.y);
    if (dGoal < cfg.range && p.kcd <= 0) {
      out.shoot = true;
      out.ch = 0.55 + s.random() * 0.4;
      p.kcd = 0.75;
      out.aim = { x: goalX + dir * 12, y: CY + (s.random() - 0.5) * cfg.noise };
    } else {
      let pressed = false;
      for (const q of s.players) {
        if (q.team !== p.team && dist(q, p) < 46) {
          pressed = true;
          break;
        }
      }
      if (pressed && s.random() < 0.025) out.pass = true;
      move(goalX, CY + (p.y - CY) * 0.4);
    }
    return out;
  }
  if (isChaser || (p.role === "def" && ownHalf)) {
    move(b.x + b.vx * 0.12, b.y + b.vy * 0.12);
    const o = s.owner;
    const carrier = o >= 0 ? s.players[o] : undefined;
    if (carrier && carrier.team !== p.team && p.scd <= 0 && dist(p, carrier) < 52 && s.random() < cfg.slideP) {
      out.slide = true;
      out.aim = { x: b.x, y: b.y };
    }
    return out;
  }
  if (p.role === "def") {
    const gx = p.team === 0 ? LEFT : RIGHT;
    move(gx + (b.x - gx) * 0.35, CY + (b.y - CY) * 0.55);
  } else {
    const tx = clamp(b.x + dir * 130, LEFT + 60, RIGHT - 60);
    const off = (p.num % 2 ? 1 : -1) * 85;
    move(tx, clamp(b.y + off, TOP + 60, BOT - 60));
  }
  return out;
}

/* ------------------------------ simulation ------------------------------- */

/** Authoritative local simulation step. Mutates `s` in place. */
export function simulate(
  s: MatchState,
  dt: number,
  humans: readonly HumanSeat[],
  cheats: CheatFlags | null = null,
): void {
  if (s.msg) {
    s.msg.t -= dt;
    if (s.msg.t <= 0) s.msg = null;
  }
  if (s.phase === "toss" || s.phase === "kickoff" || s.phase === "goal") {
    s.phaseT -= dt;
    if (s.phaseT <= 0) {
      if (s.phase === "toss") {
        s.phase = "kickoff";
        s.phaseT = 0.9;
        setMessage(s, "KICK OFF!", "ink", 0.9);
      } else if (s.phase === "kickoff") {
        s.phase = "play";
      } else if (s.pend === "clear") {
        s.phase = "clear";
        s.pend = null;
        emit(s, "clear");
      } else {
        placeFormation(s, s.kick);
        s.phase = "kickoff";
        s.phaseT = 0.9;
        setMessage(s, "KICK OFF!", "ink", 0.9);
      }
    }
    return;
  }
  if (s.phase !== "play") return;

  s.mouthHalf = cheats?.biggoal ? 96 : MOUTH_HALF;
  if (!cheats?.notime) s.t -= dt;
  if (s.t <= 0) {
    s.t = 0;
    if (s.type === "level") {
      const target = s.level?.target ?? 0;
      if (s.score[0] >= target) {
        s.phase = "clear";
        emit(s, "clear");
      } else {
        s.phase = "fail";
        emit(s, "fail");
      }
    } else {
      s.phase = "end";
      emit(s, "end");
    }
    return;
  }

  const cfg = DIFFS[s.diff];
  const aiSp = cfg.sp + (s.type === "level" && s.level ? Math.min(50, (s.level.n - 1) * 5) : 0);
  const obstacles = s.level ? s.level.obstacles : [];

  const firstHuman = humans[0];
  if (firstHuman?.inp.sw) {
    firstHuman.inp.sw = false;
    const outs = outfieldSlots(s, 0);
    if (outs.length > 0) {
      const at = outs.indexOf(s.ctrl);
      s.ctrl = outs[(at + 1) % outs.length] ?? outs[0] ?? s.ctrl;
      firstHuman.slot = s.ctrl;
    }
  }

  const bySlot = new Map<number, HumanSeat>();
  for (const seat of humans) bySlot.set(seat.team * 100 + seat.slot, seat);

  const chaser: number[] = [-1, -1];
  const chaserDist: number[] = [1e9, 1e9];
  s.players.forEach((p, i) => {
    if (p.role === "gk") return;
    const d = dist(p, s.ball);
    if (d < (chaserDist[p.team] ?? 1e9)) {
      chaserDist[p.team] = d;
      chaser[p.team] = i;
    }
  });

  /* possession and sticky dribble */
  const b = s.ball;
  s.lock = Math.max(0, s.lock - dt);
  const ballSpeed = Math.hypot(b.vx, b.vy);
  if (s.owner >= 0) {
    const o = s.players[s.owner];
    if (!o || o.stun > 0 || o.slide > 0 || dist(o, b) > CTRL_R * 2.4 || ballSpeed > 420) s.owner = -1;
  }
  if (s.owner < 0 && s.lock <= 0 && ballSpeed < 360) {
    let best = -1;
    let bestDist = 1e9;
    s.players.forEach((p, i) => {
      if (p.stun > 0 || p.slide > 0) return;
      const cr = CTRL_R * (cheats?.magnet && p.team === 0 ? 2.1 : 1);
      const d = dist(p, b);
      if (d < cr && d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    s.owner = best;
  }
  if (s.owner >= 0) {
    const p = s.players[s.owner];
    if (p) {
      const stick = cheats?.magnet && p.team === 0 ? 17 : 11;
      const tx = p.x + p.fx * (PLAYER_R + BALL_R + 3);
      const ty = p.y + p.fy * (PLAYER_R + BALL_R + 3);
      b.vx = (tx - b.x) * stick + p.vx * 0.9;
      b.vy = (ty - b.y) * stick + p.vy * 0.9;
      const cs = Math.hypot(b.vx, b.vy);
      const cap = Math.hypot(p.vx, p.vy) + 80;
      if (cs > cap) {
        b.vx *= cap / cs;
        b.vy *= cap / cs;
      }
    }
  }

  s.players.forEach((p, i) => {
    p.scd = Math.max(0, p.scd - dt);
    p.kcd = Math.max(0, p.kcd - dt);
    const human = bySlot.get(p.team * 100 + i);
    let mx = 0;
    let my = 0;
    let aim: Vec | null = null;
    let shoot = false;
    let ch = 0;
    let slide = false;
    let pass = false;
    if (p.stun > 0) {
      p.stun -= dt;
    } else if (human) {
      const inp = human.inp;
      mx = inp.x;
      my = inp.y;
      if (inp.ao) aim = { x: inp.ax, y: inp.ay };
      if (inp.held) p.charge = Math.min(1, p.charge + dt / 0.7);
      if (inp.rel) {
        shoot = true;
        ch = p.charge;
        p.charge = 0;
        inp.rel = false;
      }
      if (inp.sl) {
        slide = true;
        inp.sl = false;
      }
      if (inp.pa) {
        pass = true;
        inp.pa = false;
      }
      if (!inp.held && !shoot) p.charge = Math.max(0, p.charge - dt * 3);
    } else {
      const d = aiThink(s, p, i, cfg, chaser, obstacles);
      mx = d.mx;
      my = d.my;
      aim = d.aim;
      shoot = d.shoot;
      ch = d.ch;
      slide = d.slide;
      pass = d.pass;
      if (cheats?.freeze && p.team === 1) {
        mx = 0;
        my = 0;
        shoot = false;
        slide = false;
        pass = false;
      }
    }
    if (aim) {
      const ax = aim.x - p.x;
      const ay = aim.y - p.y;
      const m = Math.hypot(ax, ay);
      if (m > 2) {
        p.fx = ax / m;
        p.fy = ay / m;
      }
    } else if (mx || my) {
      const m = Math.hypot(mx, my);
      p.fx = mx / m;
      p.fy = my / m;
    }
    if (slide && p.scd <= 0 && p.slide <= 0 && p.stun <= 0) {
      p.slide = SLIDE_TIME;
      p.scd = SLIDE_CD;
      p.vx = p.fx * SLIDE_SPEED;
      p.vy = p.fy * SLIDE_SPEED;
      if (s.owner === i) {
        s.owner = -1;
        s.lock = 0.1;
        b.vx += p.fx * 150;
        b.vy += p.fy * 150;
      }
      emit(s, "slide", { team: p.team, x: p.x, y: p.y });
    }
    if (p.slide > 0) {
      p.slide -= dt;
      p.vx -= p.vx * Math.min(1, 1.6 * dt);
      p.vy -= p.vy * Math.min(1, 1.6 * dt);
      if (p.slide <= 0) {
        p.slide = 0;
        p.stun = Math.max(p.stun, 0.12);
      }
    } else if (p.stun <= 0) {
      const m = Math.hypot(mx, my);
      const acc = human ? P_ACC : cfg.acc;
      if (m > 0.01) {
        p.vx += (mx / m) * acc * dt;
        p.vy += (my / m) * acc * dt;
      }
      p.vx -= p.vx * Math.min(1, P_FRIC * dt);
      p.vy -= p.vy * Math.min(1, P_FRIC * dt);
      const cap = human
        ? P_SPEED * (cheats?.speed ? 1.45 : 1)
        : p.role === "gk"
          ? aiSp * 0.95
          : aiSp;
      const v = Math.hypot(p.vx, p.vy);
      if (v > cap) {
        p.vx *= cap / v;
        p.vy *= cap / v;
      }
    } else {
      p.vx -= p.vx * Math.min(1, 6 * dt);
      p.vy -= p.vy * Math.min(1, 6 * dt);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, LEFT + PLAYER_R, RIGHT - PLAYER_R);
    p.y = clamp(p.y, TOP + PLAYER_R, BOT - PLAYER_R);
    if (p.role === "gk") {
      if (p.team === 0) p.x = Math.min(p.x, LEFT + 118);
      else p.x = Math.max(p.x, RIGHT - 118);
      p.y = clamp(p.y, CY - s.mouthHalf - 46, CY + s.mouthHalf + 46);
    }
    if (!(cheats?.noclip && p.team === 0)) {
      for (const ob of obstacles) circleRect(p, PLAYER_R, ob, false);
    }
    if (p.slide > 0 && s.owner !== i && dist(p, b) < PLAYER_R + BALL_R + 6) {
      const victim = s.owner;
      b.vx = p.fx * 330 + p.vx * 0.25;
      b.vy = p.fy * 330 + p.vy * 0.25;
      if (victim >= 0) {
        const vp = s.players[victim];
        if (vp) vp.stun = STUN_TIME;
      }
      s.owner = -1;
      s.lock = 0.22;
      emit(s, "tackle", { team: p.team, x: b.x, y: b.y });
    }
    if (shoot) {
      if (!tryKick(s, p, i, { x: p.fx, y: p.fy }, ch, cheats)) p.charge = 0;
    } else if (pass) {
      tryPass(s, p, i);
    }
  });

  /* separation between players + slide stun */
  for (let i = 0; i < s.players.length; i += 1) {
    for (let j = i + 1; j < s.players.length; j += 1) {
      const a = s.players[i];
      const c = s.players[j];
      if (!a || !c) continue;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2;
      if (d < min && d > 0.001) {
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        c.x += nx * push;
        c.y += ny * push;
        if (a.team !== c.team) {
          if (a.slide > 0 && c.slide <= 0) c.stun = Math.max(c.stun, 0.35);
          if (c.slide > 0 && a.slide <= 0) a.stun = Math.max(a.stun, 0.35);
        }
      }
    }
  }

  const friction = cheats?.tame ? BALL_FRICTION * 2.4 : BALL_FRICTION;
  const goal = stepBall(b, dt, obstacles, s.mouthHalf, Boolean(cheats?.noclip), friction);
  if (goal !== null) {
    s.score[goal] += 1;
    b.vx *= 0.15;
    b.vy *= 0.15;
    b.x = clamp(b.x, LEFT - 16, RIGHT + 16);
    s.owner = -1;
    s.lock = 0.4;
    s.kick = goal === 0 ? 1 : 0;
    s.phase = "goal";
    s.phaseT = 1.5;
    setMessage(s, goal === 0 ? "GOL! TIM BIRU" : "GOL! TIM MERAH", goal === 0 ? "blue" : "red", 1.5);
    emit(s, "goal", { team: goal, x: b.x, y: b.y });
    if (s.type === "level" && goal === 0 && s.score[0] >= (s.level?.target ?? 0)) s.pend = "clear";
  }
}
