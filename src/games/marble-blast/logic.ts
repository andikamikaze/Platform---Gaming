/*
 * Pure Marble Blast rules, spiral-track physics and chain reactions, ported
 * from Gaming/marble-blast.js. No Phaser, no DOM: shared by the scene, the
 * campaign data and the unit tests.
 *
 * The legacy game mixed Math.random() into the loaded/next marble stream.
 * The port is deterministic: every level seeds its own queue and shooter
 * stream, so a level always deals the same marbles.
 */

export const COLOR_HEX = ["#ef6a6a", "#f2b544", "#4fc08d", "#5aa2f0", "#b78af7"] as const;
export const WILD = -1;

export const MARBLE_RADIUS = 13;
export const MARBLE_SPACING = 26;
export const BOARD_W = 640;
export const BOARD_H = 430;
export const CENTER_X = 320;
export const CENTER_Y = 215;

export const SHOT_SPEED = 460;
export const SPAWN_SPEED = 90;
export const DRAG = 5;
export const PUSH_BONUS = 6;
export const MAGNET_SPEED = 70;
export const RESTITUTION = 0.85;

export const CAMPAIGN_LEVELS = 100;

export interface Point {
  x: number;
  y: number;
}

/* ---------------------------------- spiral --------------------------------- */

export interface SpiralConfig {
  turns: number;
  outer: number;
  inner: number;
  dir: number;
  start: number;
}

export interface SpiralPath {
  points: Point[];
  cumulative: number[];
  total: number;
}

const PATH_SAMPLES = 760;

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** Samples the legacy Archimedean spiral (outer end -> inner drain). */
export function buildPath(config: SpiralConfig): SpiralPath {
  const outer = finiteOr(config.outer, 184);
  const inner = finiteOr(config.inner, 36);
  const turns = Math.max(0.5, finiteOr(config.turns, 2.4));
  const dir = config.dir === -1 ? -1 : 1;
  const start = finiteOr(config.start, 0.75) * Math.PI * 2;
  const points: Point[] = [];
  for (let i = 0; i <= PATH_SAMPLES; i += 1) {
    const t = i / PATH_SAMPLES;
    const radius = outer + (inner - outer) * t;
    const angle = dir * t * turns * Math.PI * 2 + start;
    points.push({
      x: CENTER_X + radius * Math.cos(angle),
      y: CENTER_Y + radius * Math.sin(angle),
    });
  }
  const cumulative: number[] = [0];
  for (let i = 1; i <= PATH_SAMPLES; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const previous = cumulative[i - 1] ?? 0;
    cumulative.push(
      previous + Math.hypot((b?.x ?? 0) - (a?.x ?? 0), (b?.y ?? 0) - (a?.y ?? 0)),
    );
  }
  return { points, cumulative, total: cumulative[PATH_SAMPLES] ?? 0 };
}

/** Point at a travelled distance along the path. */
export function posAt(path: SpiralPath, distance: number): Point {
  const d = Math.max(0, Math.min(path.total, distance));
  const cumulative = path.cumulative;
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((cumulative[mid] ?? 0) < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(1, lo);
  const before = cumulative[i - 1] ?? 0;
  const after = cumulative[i] ?? before + 1;
  const t = (d - before) / Math.max(1e-9, after - before);
  const p = path.points[i - 1] ?? { x: CENTER_X, y: CENTER_Y };
  const q = path.points[i] ?? p;
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
}

export function tangentAt(path: SpiralPath, distance: number): Point {
  const p = posAt(path, Math.max(0, distance - 3));
  const q = posAt(path, Math.min(path.total, distance + 3));
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

/* ----------------------------------- rng ---------------------------------- */

export interface RngState {
  a: number;
}

/** Deterministic mulberry32 stream (identical to the legacy generator). */
export function createSeededRandom(seed: number): RngState {
  return { a: seed >>> 0 };
}

export function nextRandom(rng: RngState): number {
  let a = rng.a | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  rng.a = a >>> 0;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export type RandomFn = () => number;

export function seededRandom(seed: number): RandomFn {
  const state = createSeededRandom(seed);
  return () => nextRandom(state);
}

/** Legacy-named alias used by the level generator. */
export function mulberry32(seed: number): RandomFn {
  return seededRandom(seed);
}

/* ------------------------------ marble chain ------------------------------ */

export interface Marble {
  c: number;
  d: number;
  v: number;
  spin: number;
  magnet: boolean;
}

export interface Run {
  i0: number;
  i1: number;
  len: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  c: number;
  owner: number;
  spin: number;
}

export interface FxEvent {
  id: number;
  x: number;
  y: number;
  c: number;
  big: boolean;
  score: number;
}

export interface Notice {
  id: number;
  text: string;
}

export interface MarbleCheats {
  freeze: boolean;
  slow: boolean;
  wild: boolean;
  assist: boolean;
}

export type MarblePhase = "aim" | "flight" | "settle" | "clear" | "end";

export interface MarbleResult {
  kind: "drain" | "clear";
  winner: number;
}

/** Everything the rules need from a campaign level. */
export interface MarbleLevelRules {
  path: SpiralConfig;
  counts: readonly number[];
  target: number;
  par: number;
  speed: number;
  spawnEvery: number;
}

export interface MarbleModel {
  level: number;
  path: SpiralPath;
  holeD: number;
  balls: Marble[];
  queue: number[];
  shots: { cur: number; next: number };
  proj: Projectile | null;
  phase: MarblePhase;
  spawnIn: number;
  spawnEvery: number;
  speed: number;
  target: number;
  par: number;
  score: number;
  shotsFired: number;
  combo: number;
  lastOwner: number;
  settleT: number;
  clearT: number;
  cheats: MarbleCheats;
  cheated: boolean;
  result: MarbleResult | null;
  fx: FxEvent[];
  fxSeq: number;
  notice: Notice | null;
  noticeSeq: number;
  rng: RngState;
}

export function colorsOf(balls: readonly Marble[]): number[] {
  return balls.map((ball) => ball.c);
}

/** Longest same-colour run through `index`, when it reaches `min`. */
export function runAt(colors: readonly number[], index: number, min = 3): Run | null {
  if (index < 0 || index >= colors.length) return null;
  const color = colors[index];
  let i0 = index;
  let i1 = index;
  while (i0 > 0 && colors[i0 - 1] === color) i0 -= 1;
  while (i1 < colors.length - 1 && colors[i1 + 1] === color) i1 += 1;
  const len = i1 - i0 + 1;
  return len >= min ? { i0, i1, len } : null;
}

export function presentColors(balls: readonly Marble[], queue: readonly number[]): number[] {
  const out: number[] = [];
  for (const ball of balls) if (!out.includes(ball.c)) out.push(ball.c);
  if (out.length === 0) for (const color of queue) if (!out.includes(color)) out.push(color);
  return out;
}

/** Picks a colour that exists on the board (the legacy fairness rule). */
export function pickColor(
  rnd: RandomFn,
  balls: readonly Marble[],
  queue: readonly number[],
  avoid?: number,
): number {
  const present = presentColors(balls, queue);
  if (present.length === 0) return 0;
  let color = present[Math.floor(rnd() * present.length)] ?? present[0] ?? 0;
  if (avoid !== undefined && present.length > 1 && color === avoid) {
    color = present[(present.indexOf(color) + 1) % present.length] ?? color;
  }
  return color;
}

/**
 * Builds the incoming marble stream: every colour appears exactly its count
 * times, interleaved smoothly instead of dealt as same-colour pairs. Uses
 * smooth weighted round-robin (weight = colour count) with random tie-breaks,
 * and avoids three of a colour in a row while another colour is available.
 * Per-colour totals stay multiples of 3, so the chain can always be cleared.
 */
export function genQueue(rnd: RandomFn, counts: readonly number[]): number[] {
  const weights = counts.map((count) => Math.max(0, Math.floor(count)));
  const total = weights.reduce((sum, count) => sum + count, 0);
  const remaining = weights.slice();
  const current = weights.map(() => 0);
  const out: number[] = [];
  let last = -1;
  let beforeLast = -1;
  const isTriple = (color: number): boolean => color === last && color === beforeLast;

  for (let n = 0; n < total; n += 1) {
    for (let c = 0; c < current.length; c += 1) current[c] = (current[c] ?? 0) + (weights[c] ?? 0);
    const options = current
      .map((value, color) => ({ color, value }))
      .filter((entry) => (remaining[entry.color] ?? 0) > 0)
      .sort((a, b) => b.value - a.value);
    if (options.length === 0) break;
    const top = options[0]?.value ?? 0;
    const tied = options.filter((entry) => entry.value === top);
    let pool = tied.filter((entry) => !isTriple(entry.color));
    if (pool.length === 0) {
      const best = options.find((entry) => !isTriple(entry.color));
      if (best) {
        pool = options.filter((entry) => entry.value === best.value && !isTriple(entry.color));
      }
    }
    if (pool.length === 0) pool = tied;
    const picked = pool[Math.floor(rnd() * pool.length)] ?? pool[0];
    if (!picked) break;
    out.push(picked.color);
    remaining[picked.color] = (remaining[picked.color] ?? 0) - 1;
    current[picked.color] = (current[picked.color] ?? 0) - total;
    beforeLast = last;
    last = picked.color;
  }
  return out;
}

export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `Level ${index}` : `Endless ${index}`;
}

/* --------------------------------- events --------------------------------- */

export function notice(model: MarbleModel, text: string): void {
  model.noticeSeq += 1;
  model.notice = { id: model.noticeSeq, text };
}

function pushFx(model: MarbleModel, event: Omit<FxEvent, "id">): void {
  model.fxSeq += 1;
  model.fx.push({ id: model.fxSeq, ...event });
  if (model.fx.length > 12) model.fx.shift();
}

/* ------------------------------ state factory ----------------------------- */

export function createModel(rules: MarbleLevelRules, levelNumber: number, seed: number): MarbleModel {
  const path = buildPath(rules.path);
  const model: MarbleModel = {
    level: Math.max(1, Math.floor(levelNumber)),
    path,
    holeD: path.total - 24,
    balls: [],
    queue: [],
    shots: { cur: 0, next: 0 },
    proj: null,
    phase: "aim",
    spawnIn: 0.2,
    spawnEvery: Math.max(0.05, rules.spawnEvery),
    speed: Math.max(1, rules.speed),
    target: Math.max(0, Math.floor(rules.target)),
    par: Math.max(0, Math.floor(rules.par)),
    score: 0,
    shotsFired: 0,
    combo: 0,
    lastOwner: 0,
    settleT: 0,
    clearT: 0,
    cheats: { freeze: false, slow: false, wild: false, assist: false },
    cheated: false,
    result: null,
    fx: [],
    fxSeq: 0,
    notice: null,
    noticeSeq: 0,
    rng: createSeededRandom(seed ^ 0x9e3779b9),
  };
  const levelRnd = seededRandom(seed);
  model.queue = genQueue(levelRnd, rules.counts);
  model.shots.cur = pickColor(levelRnd, model.balls, model.queue);
  model.shots.next = pickColor(levelRnd, model.balls, model.queue, model.shots.cur);
  notice(model, `${levelLabel(model.level)} · ${model.target} marbles`);
  return model;
}

/* -------------------------------- physics --------------------------------- */

/** Contacts only ever shove the front ball forward (legacy collide). */
function collide(model: MarbleModel, index: number): void {
  const front = model.balls[index - 1];
  const rear = model.balls[index];
  if (!front || !rear) return;
  const gap = front.d - rear.d;
  if (gap < MARBLE_SPACING - 0.05) {
    front.d += MARBLE_SPACING - gap;
    if (rear.v > front.v) {
      const vf = front.v;
      const vr = rear.v;
      front.v = ((1 - RESTITUTION) * vf + (1 + RESTITUTION) * vr) / 2;
      rear.v = ((1 + RESTITUTION) * vf + (1 - RESTITUTION) * vr) / 2;
    }
  }
}

function popRun(model: MarbleModel, run: Run, owner: number, reaction: boolean): void {
  const removed = model.balls.splice(run.i0, run.len);
  if (removed.length === 0) return;
  if (reaction) model.combo += 1;
  const gained = removed.length * 10 * (1 + model.combo);
  model.score += gained;
  if (run.i0 > 0 && run.i0 < model.balls.length) {
    const next = model.balls[run.i0];
    if (next) next.magnet = true;
  }
  for (let j = run.i0; j < model.balls.length; j += 1) {
    const ball = model.balls[j];
    if (ball) ball.v += 20;
  }
  const mid = removed[Math.floor(removed.length / 2)];
  if (mid) {
    const p = posAt(model.path, mid.d);
    pushFx(model, {
      x: p.x,
      y: p.y,
      c: removed[0]?.c ?? mid.c,
      big: model.combo > 0,
      score: gained,
    });
  }
  void owner;
}

/** One simulated frame of the chain: spawning, crawl, contacts, magnet pops. */
export function simulate(model: MarbleModel, dt: number): void {
  const timeScale = model.cheats.slow ? 0.35 : 1;
  const frozen = model.cheats.freeze;
  const crawl = frozen ? 0 : model.speed * timeScale;

  if (!frozen && model.queue.length > 0) {
    model.spawnIn -= dt * timeScale;
    if (model.spawnIn <= 0) {
      const rear = model.balls[model.balls.length - 1];
      if (!rear || rear.d >= MARBLE_SPACING) {
        const color = model.queue.shift();
        if (color !== undefined) {
          model.balls.push({ c: color, d: 0, v: SPAWN_SPEED * timeScale, spin: 0, magnet: false });
        }
        model.spawnIn = model.spawnEvery;
      } else {
        model.spawnIn = 0;
      }
    }
  }

  let magnetFrom = Number.POSITIVE_INFINITY;
  for (let i = 0; i < model.balls.length; i += 1) {
    if (model.balls[i]?.magnet) {
      magnetFrom = i;
      break;
    }
  }

  const last = model.balls.length - 1;
  for (let i = 0; i < model.balls.length; i += 1) {
    const ball = model.balls[i];
    if (!ball) continue;
    let target = crawl;
    if (i === last && !frozen) target += PUSH_BONUS * timeScale;
    if (i >= magnetFrom && !frozen) target = Math.max(target, crawl + MAGNET_SPEED * timeScale);
    ball.v += (target - ball.v) * Math.min(1, DRAG * dt);
    if (frozen) ball.v = 0;
    if (ball.v < 0) ball.v = 0;
    ball.d += ball.v * dt;
    ball.spin += (ball.v * dt) / MARBLE_RADIUS;
  }

  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 1; i < model.balls.length; i += 1) collide(model, i);
    for (let i = model.balls.length - 1; i >= 1; i -= 1) collide(model, i);
  }

  /* Magnet gaps closing -> chain reactions. */
  let guard = 0;
  let again = true;
  while (again && guard < 12) {
    guard += 1;
    again = false;
    for (let i = 1; i < model.balls.length; i += 1) {
      const ball = model.balls[i];
      if (!ball?.magnet) continue;
      const front = model.balls[i - 1];
      if (!front || front.d - ball.d > MARBLE_SPACING + 0.6) continue;
      ball.magnet = false;
      if (front.c === ball.c) {
        const run = runAt(colorsOf(model.balls), i, 3);
        if (run) {
          popRun(model, run, model.lastOwner, true);
          again = true;
          break;
        }
      }
    }
  }
}

function hitChain(model: MarbleModel, index: number, projectile: Projectile): void {
  const ball = model.balls[index];
  if (!ball) return;
  const p = posAt(model.path, ball.d);
  const tangent = tangentAt(model.path, ball.d);
  const ahead = (projectile.x - p.x) * tangent.x + (projectile.y - p.y) * tangent.y > 0;
  let color = projectile.c;
  let min = 3;
  if (color === WILD) {
    color = ball.c;
    min = 2; /* rainbow shot pops any pair */
  }
  const at = ahead ? index : index + 1;
  const d = Math.max(0, ahead ? ball.d + MARBLE_SPACING : ball.d - MARBLE_SPACING);
  model.balls.splice(at, 0, {
    c: color,
    d,
    v: Math.max(ball.v, model.speed) + 30,
    spin: 0,
    magnet: false,
  });
  for (let pass = 0; pass < 6; pass += 1) {
    for (let i = 1; i < model.balls.length; i += 1) collide(model, i);
  }
  const run = runAt(colorsOf(model.balls), at, min);
  if (run) popRun(model, run, projectile.owner, false);
  model.lastOwner = projectile.owner;
  model.proj = null;
  model.phase = "settle";
  model.settleT = 0.5;
}

function flightStep(model: MarbleModel, dt: number, timeScale: number): void {
  const p = model.proj;
  if (!p) return;
  const distance = SHOT_SPEED * timeScale * dt;
  const steps = Math.max(1, Math.ceil(distance / 9));
  for (let k = 0; k < steps && model.proj; k += 1) {
    p.x += (p.vx * distance) / steps;
    p.y += (p.vy * distance) / steps;
    p.spin += distance / steps / MARBLE_RADIUS;
    let hit = -1;
    for (let i = 0; i < model.balls.length; i += 1) {
      const ball = model.balls[i];
      if (!ball) continue;
      const bp = posAt(model.path, ball.d);
      const dx = p.x - bp.x;
      const dy = p.y - bp.y;
      const reach = 2 * MARBLE_RADIUS - 3;
      if (dx * dx + dy * dy < reach * reach) {
        hit = i;
        break;
      }
    }
    if (hit >= 0) {
      hitChain(model, hit, p);
      break;
    }
    if (p.x < -40 || p.x > BOARD_W + 40 || p.y < -40 || p.y > BOARD_H + 40) {
      model.proj = null;
      model.phase = "settle";
      model.settleT = 0.2;
      break;
    }
  }
}

/* -------------------------------- game flow ------------------------------- */

export function passTurn(model: MarbleModel): void {
  const present = presentColors(model.balls, model.queue);
  const shot = model.shots;
  const rnd: RandomFn = () => nextRandom(model.rng);
  if (present.length > 0) {
    if (!present.includes(shot.cur)) shot.cur = pickColor(rnd, model.balls, model.queue);
    if (!present.includes(shot.next) || shot.next === shot.cur) {
      shot.next = pickColor(rnd, model.balls, model.queue, shot.cur);
    }
  }
  model.phase = "aim";
}

export function levelCleared(model: MarbleModel): void {
  if (model.phase === "end" || model.phase === "clear") return;
  const par = model.par || 0;
  const parBonus = par > 0 && model.shotsFired <= par ? (par - model.shotsFired + 1) * 20 : 0;
  model.score += 100 + parBonus;
  const next = model.level + 1;
  model.phase = "clear";
  model.clearT = 1.2;
  notice(model, levelLabel(next));
}

export function endMatch(model: MarbleModel, kind: MarbleResult["kind"]): void {
  model.phase = "end";
  model.proj = null;
  model.result = { kind, winner: kind === "clear" ? 0 : -1 };
}

export function fireShot(model: MarbleModel, angle: number): boolean {
  if (model.phase !== "aim") return false;
  const a = Number(angle);
  if (!Number.isFinite(a)) return false;
  const color = model.cheats.wild ? WILD : model.shots.cur;
  model.proj = {
    x: CENTER_X + Math.cos(a) * 20,
    y: CENTER_Y + Math.sin(a) * 20,
    vx: Math.cos(a),
    vy: Math.sin(a),
    c: color,
    owner: 0,
    spin: 0,
  };
  model.shots.cur = model.shots.next;
  const rnd: RandomFn = () => nextRandom(model.rng);
  model.shots.next = pickColor(rnd, model.balls, model.queue, model.shots.cur);
  model.shotsFired += 1;
  model.combo = 0;
  model.lastOwner = 0;
  model.phase = "flight";
  return true;
}

export function swapShot(model: MarbleModel): boolean {
  if (model.phase !== "aim") return false;
  const current = model.shots.cur;
  model.shots.cur = model.shots.next;
  model.shots.next = current;
  return true;
}

export type CheatKey = keyof MarbleCheats;
export type CheatAction = { key: CheatKey; on: boolean } | { key: "blast" | "pushback" | "skip" };

export function applyCheat(model: MarbleModel, action: CheatAction): void {
  if ("on" in action) {
    model.cheats[action.key] = action.on;
    if (action.on) model.cheated = true;
    return;
  }
  if (action.key === "blast") {
    model.cheated = true;
    const colors = colorsOf(model.balls);
    let color = model.shots.cur;
    if (!colors.includes(color)) {
      let best = -1;
      let bestCount = 0;
      for (const candidate of colors) {
        const count = colors.filter((x) => x === candidate).length;
        if (count > bestCount) {
          bestCount = count;
          best = candidate;
        }
      }
      color = best;
    }
    if (color >= 0) {
      const removed = model.balls.filter((ball) => ball.c === color);
      if (removed.length > 0) {
        model.balls = model.balls.filter((ball) => ball.c !== color);
        for (let i = 1; i < model.balls.length; i += 1) {
          const front = model.balls[i - 1];
          const ball = model.balls[i];
          if (front && ball && front.d - ball.d > MARBLE_SPACING + 1) ball.magnet = true;
        }
        model.score += removed.length * 5;
        for (const ball of removed.slice(0, 10)) {
          const p = posAt(model.path, ball.d);
          pushFx(model, { x: p.x, y: p.y, c: color, big: false, score: 0 });
        }
        const first = removed[0];
        if (first) {
          const p0 = posAt(model.path, first.d);
          pushFx(model, { x: p0.x, y: p0.y, c: color, big: true, score: removed.length * 5 });
        }
      }
    }
    return;
  }
  if (action.key === "pushback") {
    model.cheated = true;
    if (model.balls.length > 0) {
      const last = model.balls[model.balls.length - 1];
      const shift = Math.min(150, last?.d ?? 0);
      for (const ball of model.balls) ball.d -= shift;
      notice(model, "Chain pushed back");
    }
    return;
  }
  model.cheated = true;
  levelCleared(model);
}

/** One frame of play: simulation, projectile flight and level/drain checks. */
export function stepModel(model: MarbleModel, dt: number): void {
  const delta = Math.max(0, Math.min(0.05, dt));
  const timeScale = model.cheats.slow ? 0.35 : 1;
  if (model.phase === "aim" || model.phase === "flight" || model.phase === "settle") {
    simulate(model, delta);
    if (model.proj) flightStep(model, delta, timeScale);
    if (model.phase === "settle") {
      model.settleT -= delta;
      const magnets = model.balls.some((ball) => ball.magnet);
      if (model.settleT <= 0 && (!magnets || model.settleT <= -1.2)) passTurn(model);
    }
    if (model.balls.length === 0 && model.queue.length === 0 && !model.proj) levelCleared(model);
    else if (model.balls.length > 0 && (model.balls[0]?.d ?? 0) >= model.holeD) endMatch(model, "drain");
  } else if (model.phase === "clear") {
    model.clearT -= delta;
  }
}

/* ---------------------------------- hint ---------------------------------- */

export interface PredictedHit {
  index: number;
  x: number;
  y: number;
}

export function marblePositions(model: MarbleModel): Point[] {
  return model.balls.map((ball) => posAt(model.path, ball.d));
}

/** First chain marble a straight shot would touch. */
export function predictHit(
  model: MarbleModel,
  angle: number,
  positions: readonly Point[] = marblePositions(model),
): PredictedHit | null {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const reach = 2 * MARBLE_RADIUS - 3;
  for (let distance = 20; distance <= 900; distance += 4) {
    const x = CENTER_X + dx * distance;
    const y = CENTER_Y + dy * distance;
    if (x < -40 || x > BOARD_W + 40 || y < -40 || y > BOARD_H + 40) return null;
    for (let i = 0; i < positions.length; i += 1) {
      const p = positions[i];
      if (!p) continue;
      const ddx = x - p.x;
      const ddy = y - p.y;
      if (ddx * ddx + ddy * ddy < reach * reach) return { index: i, x, y };
    }
  }
  return null;
}

export interface Hint {
  angle: number;
  pops: number;
}

/** Best sampled aim for the loaded marble: prefers a popping shot, then depth. */
export function findHint(model: MarbleModel, steps = 72): Hint | null {
  if (model.phase !== "aim") return null;
  const colors = colorsOf(model.balls);
  const positions = marblePositions(model);
  let best: Hint | null = null;
  let bestValue = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < steps; i += 1) {
    const angle = -Math.PI + (i / steps) * Math.PI * 2;
    const hit = predictHit(model, angle, positions);
    if (!hit) continue;
    const ball = model.balls[hit.index];
    if (!ball) continue;
    const p = positions[hit.index] ?? posAt(model.path, ball.d);
    const tangent = tangentAt(model.path, ball.d);
    const ahead = (hit.x - p.x) * tangent.x + (hit.y - p.y) * tangent.y > 0;
    const at = Math.min(colors.length, ahead ? hit.index : hit.index + 1);
    const color = model.cheats.wild ? ball.c : model.shots.cur;
    const min = model.cheats.wild ? 2 : 3;
    const probe = colors.slice();
    probe.splice(at, 0, color);
    const run = runAt(probe, at, min);
    const pops = run?.len ?? 0;
    const value = (pops > 0 ? 1000 + pops * 10 : 0) + ball.d / 10;
    if (value > bestValue) {
      bestValue = value;
      best = { angle, pops };
    }
  }
  return best;
}
