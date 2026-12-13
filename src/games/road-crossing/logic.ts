/*
 * Pure Road Crossing rules, row generator, traffic physics and race state,
 * ported from Gaming/road-crossing.js. No Phaser, no DOM: shared by the play
 * session, the Phaser scene, the campaign validator and the unit tests.
 *
 * The player hops up an endless road, dodging cars, riding logs, waiting for
 * trains and slipping over ice while the camera keeps moving forward. Every
 * generated row keeps a guaranteed-safe column path and the generator is
 * audited (rest rows, car gaps, log coverage, train windows, tree paths) so a
 * level is always winnable.
 */

export const COLS = 10;
export const CELL = 40;
export const W = COLS * CELL;
export const VIS = 14;
export const H = VIS * CELL;
export const TARGET = 40;
export const LIVES = 3;

export const HOP_MS = 150;
export const FAST_HOP_MS = 70;
export const SLIDE_MS = 75;
export const INVULN_MS = 1600;
export const COUNTDOWN_MS = 3000;
export const RELEASE_STAGGER = 700;
export const CAM_DELAY = 2200;
export const CAM_MIN = 0.3;
export const CAM_MAX = 0.52;
/** Fixed simulation step used by the session and the tests. */
export const STEP_MS = 1000 / 60;
export const CAMPAIGN_LEVELS = 100;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Legacy mulberry32 seeded RNG. */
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

/* ------------------------------- row model -------------------------------- */

export type RowType = "grass" | "road" | "river" | "rail" | "ice";

export interface GrassRow {
  type: "grass";
  sub: "plain" | "trees";
  cols?: number[];
  path: number;
}

export interface RoadRow {
  type: "road";
  sub: "truck" | "highway" | "cars";
  dir: 1 | -1;
  speed: number;
  n: number;
  len: number;
  off: number;
  gapMin: number;
  path: number;
}

export interface RiverRow {
  type: "river";
  sub: "pads" | "rapids" | "logs";
  dir: 1 | -1;
  speed: number;
  n: number;
  len: number;
  off: number;
  pads?: number[];
  gapMax?: number;
  path: number;
}

export interface RailRow {
  type: "rail";
  sub: "rail";
  dir: 1 | -1;
  period: number;
  phase: number;
  len: number;
  speed: number;
  warn: number;
  path: number;
}

export interface IceRow {
  type: "ice";
  sub: "plain";
  path: number;
}

export type RowSpec = GrassRow | RoadRow | RiverRow | RailRow | IceRow;

/** Movable item spec shared by cars, logs and trains. */
export interface MovingSpec {
  len: number;
  n: number;
  off: number;
  speed: number;
  dir: number;
}

/* ----------------------------- band weighting ------------------------------ */

export type BandName =
  | "warm"
  | "safe"
  | "breather"
  | "road"
  | "traffic"
  | "river"
  | "rail"
  | "ice"
  | "mixed"
  | "gauntlet";

export const BAND_ORDER: readonly RowType[] = ["grass", "road", "river", "rail", "ice"];

export const BANDS: Record<BandName, readonly number[]> = {
  warm: [0.4, 0.4, 0.12, 0.04, 0.04],
  safe: [0.86, 0.14, 0.0, 0.0, 0.0],
  breather: [0.55, 0.25, 0.15, 0.03, 0.02],
  road: [0.2, 0.55, 0.13, 0.08, 0.04],
  traffic: [0.14, 0.68, 0.08, 0.08, 0.02],
  river: [0.16, 0.22, 0.48, 0.08, 0.06],
  rail: [0.2, 0.24, 0.1, 0.38, 0.08],
  ice: [0.18, 0.24, 0.12, 0.08, 0.38],
  mixed: [0.2, 0.32, 0.22, 0.16, 0.1],
  gauntlet: [0.1, 0.34, 0.26, 0.2, 0.1],
};

export type PlanSegment = readonly [BandName, number];

/** Legacy bandWeights(): repeating band plan indexed from row 3. */
export function bandWeights(plan: readonly PlanSegment[], i: number): readonly number[] | null {
  if (plan.length === 0) return null;
  let total = 0;
  for (const segment of plan) total += segment[1];
  if (!total) return null;
  let index = i - 3;
  index = ((index % total) + total) % total;
  for (const segment of plan) {
    if (index < segment[1]) return BANDS[segment[0]] ?? null;
    index -= segment[1];
  }
  return null;
}

export interface WorldConfig {
  key: string;
  target: number;
  plan: readonly PlanSegment[];
  checkpoints?: readonly number[];
  /** Traffic speed multiplier. */
  traffic: number;
  /** Difficulty ramp divisor. */
  pressure: number;
}

export const DEFAULT_WORLD: WorldConfig = {
  key: "classic",
  target: TARGET,
  plan: [],
  traffic: 1,
  pressure: 1,
};

/* ------------------------------- level model ------------------------------- */

export interface LevelMods {
  cam: number;
  traffic: number;
  pressure: number;
  bot: number;
}

/** One campaign trek: distance target, band plan, difficulty mods and seed. */
export interface RoadLevel {
  id: number;
  name: string;
  target: number;
  lives: number;
  checkpoints: readonly number[];
  plan: readonly PlanSegment[];
  mods: LevelMods;
  note: string;
  seed: number;
  endless?: boolean;
}

/** Legacy worldFor(): the generator configuration derived from a level. */
export function worldFor(level: RoadLevel): WorldConfig {
  return {
    key: (level.endless ? "endless" : "lv") + level.id,
    target: level.target,
    plan: level.plan,
    checkpoints: level.checkpoints,
    traffic: level.mods.traffic,
    pressure: level.mods.pressure,
  };
}

/* ------------------------------ row generator ------------------------------ */

export interface RowStream {
  rows: RowSpec[];
  path: number[];
}

export function createRowStream(): RowStream {
  return { rows: [], path: [] };
}

/** Rows are generated on demand and cached, exactly like the legacy levelCache. */
export function rowFor(stream: RowStream, seed: number, i: number, world: WorldConfig): RowSpec {
  const index = Math.max(0, Math.floor(i));
  while (stream.rows.length <= index) genRow(stream, seed, stream.rows.length, world);
  const row = stream.rows[index];
  if (!row) throw new Error(`Row ${index} was not generated.`);
  return row;
}

function genRow(stream: RowStream, seed: number, i: number, world: WorldConfig): void {
  const random = mulberry32((seed ^ ((i * 0x9e3779b9) >>> 0)) >>> 0);
  const s0 = random();
  const previousPath = i > 0 ? (stream.path[i - 1] ?? 4) : 4;
  const path = clamp(previousPath + (s0 < 0.33 ? -1 : s0 < 0.66 ? 0 : 1), 1, 8);
  stream.path[i] = path;
  const rows = stream.rows;
  const previous = rows[i - 1];
  const back = (test: (row: RowSpec) => boolean): number => {
    let count = 0;
    for (let j = i - 1; j >= 0; j -= 1) {
      const row = rows[j];
      if (!row || !test(row)) break;
      count += 1;
    }
    return count;
  };

  if (i < 3 || i % 7 === 6 || i >= world.target) {
    rows[i] = { type: "grass", sub: "plain", path };
    return;
  }
  if (world.checkpoints && world.checkpoints.includes(i)) {
    rows[i] = { type: "grass", sub: "plain", path };
    return;
  }

  const riverStreak = back((row) => row.type === "river");
  const roadStreak = back((row) => row.type === "road");
  const iceStreak = back((row) => row.type === "ice");
  const d = Math.min(1, i / (55 / (world.pressure || 1)));
  let type: RowType;
  if (riverStreak >= 2 || iceStreak >= 2 || roadStreak >= 3) {
    type = "grass";
  } else {
    const roll = random();
    const weights = bandWeights(world.plan, i);
    if (weights) {
      let acc = 0;
      type = "ice";
      for (let k = 0; k < BAND_ORDER.length; k += 1) {
        acc += weights[k] ?? 0;
        if (roll < acc) {
          type = BAND_ORDER[k] ?? "ice";
          break;
        }
      }
    } else {
      type = roll < 0.24 ? "grass" : roll < 0.55 ? "road" : roll < 0.76 ? "river" : roll < 0.88 ? "rail" : "ice";
    }
  }
  if (type === "rail" && previous && (previous.type === "rail" || previous.type === "river")) type = "road";
  if (type === "river" && previous && previous.type === "rail") type = "grass";

  if (type === "grass") {
    const flatBefore = previous && ((previous.type === "grass" && previous.sub !== "trees") || previous.type === "ice");
    if (flatBefore && random() < 0.4) {
      const candidates: number[] = [];
      for (let c = 0; c < COLS; c += 1) if (Math.abs(c - path) > 1) candidates.push(c);
      for (let j = candidates.length - 1; j > 0; j -= 1) {
        const k = Math.floor(random() * (j + 1));
        const a = candidates[j];
        const b = candidates[k];
        if (a !== undefined && b !== undefined) {
          candidates[j] = b;
          candidates[k] = a;
        }
      }
      let cols = candidates.slice(0, 2 + Math.floor(random() * 2)).sort((a, b) => a - b);
      if (cols.length === 3 && cols[1] === (cols[0] ?? 0) + 1 && cols[2] === (cols[1] ?? 0) + 1) {
        cols = [cols[0] ?? 0, cols[2] ?? 0];
      }
      rows[i] = { type: "grass", sub: "trees", cols, path };
      return;
    }
    rows[i] = { type: "grass", sub: "plain", path };
    return;
  }
  if (type === "ice") {
    rows[i] = { type: "ice", sub: "plain", path };
    return;
  }

  const traffic = world.traffic || 1;
  if (type === "road") {
    const s = random();
    const sub = s < 0.18 + 0.1 * d ? "truck" : s < 0.36 + 0.2 * d ? "highway" : "cars";
    let len: number;
    let speed: number;
    let gapMin: number;
    if (sub === "truck") {
      len = 88 + Math.floor(random() * 16);
      speed = Math.round((46 + Math.floor(random() * 26)) * traffic);
      gapMin = 132;
    } else if (sub === "highway") {
      len = 44;
      speed = Math.round((135 + Math.floor(random() * 45)) * traffic);
      gapMin = 118;
    } else {
      len = 46 + Math.floor(random() * 12);
      speed = Math.round((62 + Math.floor(random() * 50) + Math.floor(d * 30)) * traffic);
      gapMin = 112;
    }
    const span = W + len + 60;
    const n = clamp(Math.floor(span / (len + gapMin)), 1, 4);
    rows[i] = {
      type: "road",
      sub,
      dir: random() < 0.5 ? 1 : -1,
      speed,
      n,
      len,
      off: random() * 600,
      gapMin,
      path,
    };
    return;
  }

  if (type === "river") {
    const s = random();
    const sub = s < 0.22 ? "pads" : s < 0.4 + 0.1 * d ? "rapids" : "logs";
    if (sub === "pads") {
      const c2 = clamp((path + 5) % COLS, 1, COLS - 2);
      const pads = [...new Set([path - 1, path, path + 1, c2 - 1, c2, c2 + 1])].sort((a, b) => a - b);
      rows[i] = {
        type: "river",
        sub,
        len: 100,
        speed: Math.round(36 * traffic),
        n: 2,
        dir: random() < 0.5 ? 1 : -1,
        off: random() * 600,
        pads,
        path,
      };
      return;
    }
    let len: number;
    let speed: number;
    let gapMax: number;
    if (sub === "rapids") {
      len = 118 + Math.floor(random() * 36);
      speed = Math.round((72 + Math.floor(random() * 24)) * traffic);
      gapMax = 78;
    } else {
      len = 92 + Math.floor(random() * 40);
      speed = Math.round((34 + Math.floor(random() * 26)) * traffic);
      gapMax = 84;
    }
    const span = W + len + 60;
    const n = clamp(Math.ceil(span / (len + gapMax)), 2, 4);
    rows[i] = {
      type: "river",
      sub,
      len,
      speed,
      n,
      dir: random() < 0.5 ? 1 : -1,
      off: random() * 600,
      gapMax,
      path,
    };
    return;
  }

  rows[i] = {
    type: "rail",
    sub: "rail",
    dir: random() < 0.5 ? 1 : -1,
    period: 5.6 + random() * 2.8,
    phase: random() * 10,
    len: 260,
    speed: 520 + Math.floor(random() * 80),
    warn: 1.5,
    path,
  };
}

/* ------------------------------ level audit -------------------------------- */

/** Independent audit of the fairness constraints (empty array = fair). */
export function auditLevel(seed: number, upto: number, world: WorldConfig = DEFAULT_WORLD): string[] {
  const issues: string[] = [];
  const stream = createRowStream();
  const rows: RowSpec[] = [];
  for (let i = 0; i < upto; i += 1) rows.push(rowFor(stream, seed, i, world));
  for (let i = 0; i < upto; i += 1) {
    const spec = rows[i];
    const previous = rows[i - 1];
    if (!spec) continue;
    if (i >= 3 && i < world.target && i % 7 === 6 && (spec.type !== "grass" || spec.sub !== "plain")) {
      issues.push(`${i}:rest`);
    }
    if (spec.type === "rail") {
      if (previous && (previous.type === "rail" || previous.type === "river")) issues.push(`${i}:rail-after`);
      if (spec.period - (W + spec.len) / spec.speed - spec.warn < 2.4) issues.push(`${i}:rail-window`);
    }
    if (spec.type === "river" && previous && previous.type === "rail") issues.push(`${i}:river-after-rail`);
    if (spec.type === "road" && (W + spec.len + 60) / spec.n - spec.len < spec.gapMin - 0.5) {
      issues.push(`${i}:road-gap`);
    }
    if (spec.type === "river" && spec.sub !== "pads") {
      const gap = (W + spec.len + 60) / spec.n - spec.len;
      if (gap > (spec.gapMax ?? 0) + 0.5 || gap / spec.speed > 2.6) issues.push(`${i}:log-gap`);
    }
    if (spec.type === "river" && spec.sub === "pads") {
      if (![spec.path - 1, spec.path, spec.path + 1].every((c) => (spec.pads ?? []).includes(c))) {
        issues.push(`${i}:pads`);
      }
    }
    if (spec.type === "grass" && spec.sub === "trees") {
      const cols = spec.cols ?? [];
      if (cols.length > 3 || [spec.path - 1, spec.path, spec.path + 1].some((c) => cols.includes(c))) {
        issues.push(`${i}:trees`);
      }
      if (!previous || !((previous.type === "grass" && previous.sub !== "trees") || previous.type === "ice")) {
        issues.push(`${i}:trees-prev`);
      }
    }
  }
  return issues;
}

/** Legacy resolveSeed(): walk candidates until one passes the audit. */
export function resolveSeed(base: number, world: WorldConfig): number {
  const start = (base >>> 0) || 1;
  for (let t = 0; t < 24; t += 1) {
    const seed = (start + Math.imul(t, 0x9e3779b9)) >>> 0 || 1;
    if (auditLevel(seed, world.target + VIS, world).length === 0) return seed;
  }
  return start;
}

/* ----------------------------- item physics -------------------------------- */

export function itemX(spec: MovingSpec, t: number, k: number): number {
  const span = W + spec.len + 60;
  const gap = span / spec.n;
  let x = spec.off + k * gap + (t / 1000) * spec.speed * spec.dir;
  x = ((x % span) + span) % span;
  return x - spec.len;
}

export function carHit(spec: RoadRow, x: number, t: number): boolean {
  for (let k = 0; k < spec.n; k += 1) {
    const cx = itemX(spec, t, k);
    if (x > cx - 12 && x < cx + spec.len + 12) return true;
  }
  return false;
}

export function logAt(spec: RiverRow, x: number, t: number): { x: number; vx: number } | null {
  for (let k = 0; k < spec.n; k += 1) {
    const lx = itemX(spec, t, k);
    if (x > lx + 7 && x < lx + spec.len - 7) return { x: lx, vx: spec.speed * spec.dir };
  }
  return null;
}

export function padAt(spec: RiverRow, x: number): boolean {
  return (spec.pads ?? []).some((c) => Math.abs(x - (c * CELL + 20)) <= 15);
}

export function treeAt(spec: RowSpec, col: number): boolean {
  return spec.type === "grass" && spec.sub === "trees" && (spec.cols ?? []).includes(col);
}

export interface TrainState {
  x: number | null;
  warn: boolean;
}

export function trainState(spec: RailRow, t: number): TrainState {
  const p = spec.period;
  const cycle = (((t / 1000 + spec.phase) % p) + p) % p;
  const cross = (W + spec.len) / spec.speed;
  if (cycle < cross) {
    return { x: spec.dir === 1 ? -spec.len + cycle * spec.speed : W - cycle * spec.speed, warn: false };
  }
  return { x: null, warn: cycle > p - spec.warn };
}

export function railHit(spec: RailRow, x: number, t: number): boolean {
  const train = trainState(spec, t);
  return train.x !== null && x > train.x - 12 && x < train.x + spec.len + 12;
}

export function colOf(p: { x: number }): number {
  return clamp(Math.round((p.x - 20) / CELL), 0, COLS - 1);
}

/* -------------------------------- the run ---------------------------------- */

export type RunPhase = "intro" | "countdown" | "running" | "finished";

export interface RunCheats {
  god: boolean;
  slow: boolean;
  freeze: boolean;
  fast: boolean;
}

export function emptyCheats(): RunCheats {
  return { god: false, slow: false, freeze: false, fast: false };
}

export interface PlayerState {
  row: number;
  x: number;
  lives: number;
  maxRow: number;
  alive: boolean;
  invulnUntil: number;
  nextHopAt: number;
  releaseAt: number;
  slide: { dr: number; dc: number; nextAt: number } | null;
  fx: { kind: string; x: number; row: number; until: number } | null;
  cpNext: number;
}

export type HopOutcome = "moved" | "blocked" | "ignored" | "finished";

function makePlayer(slot: number, lives: number): PlayerState {
  return {
    row: 0,
    x: (slot === 0 ? 3 : 6) * CELL + 20,
    lives,
    maxRow: 0,
    alive: true,
    invulnUntil: 0,
    nextHopAt: 0,
    releaseAt: 0,
    slide: null,
    fx: null,
    cpNext: 0,
  };
}

/**
 * One race against the bot: two runners share the same generated world, the
 * camera never stops and the first to the target row (or the last one alive)
 * wins. Everything is driven by a seeded RNG so a replay is identical.
 */
export class RoadRun {
  readonly level: RoadLevel;
  readonly world: WorldConfig;
  readonly seed: number;

  phase: RunPhase = "intro";
  gt = 0;
  camY = 0;
  cdEnd = 0;
  camStartAt = 0;
  finishGt = 0;
  firstMover: 0 | 1;
  slots: [number, number];
  pnum: [number, number];
  players: [PlayerState, PlayerState];
  winner: number | null = null;
  reason = "";
  cleared = false;
  nextLevel: number | null = null;
  cheats: RunCheats = emptyCheats();
  cheatsUsed = false;
  /** Short event messages (checkpoint, lost life, GO) for the view to toast. */
  messages: string[] = [];

  private readonly stream: RowStream = createRowStream();
  private readonly rng: () => number;
  private botNext = 0;
  private botForward = 0;

  constructor(level: RoadLevel, seedOverride?: number) {
    this.level = level;
    this.world = worldFor(level);
    this.seed = seedOverride ?? resolveSeed(level.seed, this.world);
    const initRng = mulberry32((this.seed ^ 0x5bd1e995) >>> 0);
    const flip = initRng() < 0.5;
    this.firstMover = initRng() < 0.5 ? 0 : 1;
    this.slots = flip ? [0, 1] : [1, 0];
    this.pnum = initRng() < 0.5 ? [1, 2] : [2, 1];
    this.players = [makePlayer(flip ? 0 : 1, level.lives), makePlayer(flip ? 1 : 0, level.lives)];
    this.rng = mulberry32((this.seed ^ 0x9e3779b9) >>> 0);
  }

  get player(): PlayerState {
    return this.players[0];
  }

  get rival(): PlayerState {
    return this.players[1];
  }

  playerAt(index: number): PlayerState {
    return index === 1 ? this.players[1] : this.players[0];
  }

  rowAt(i: number): RowSpec {
    return rowFor(this.stream, this.seed, i, this.world);
  }

  nameOf(actor: number): string {
    return actor === 0 ? "You" : "Bot";
  }

  slotOf(actor: number): number {
    return actor === 1 ? (this.slots[1] ?? 1) : (this.slots[0] ?? 0);
  }

  pnumOf(actor: number): number {
    return actor === 1 ? (this.pnum[1] ?? 2) : (this.pnum[0] ?? 1);
  }

  beginCountdown(): void {
    if (this.phase !== "intro") return;
    this.phase = "countdown";
    this.cdEnd = this.gt + COUNTDOWN_MS;
    this.camStartAt = this.cdEnd + CAM_DELAY;
    const first = this.playerAt(this.firstMover);
    const second = this.playerAt(1 - this.firstMover);
    first.releaseAt = this.cdEnd;
    second.releaseAt = this.cdEnd + RELEASE_STAGGER;
    this.messages.push(`Get ready - ${this.nameOf(this.firstMover)} moves first`);
  }

  hop(actor: number, dr: number, dc: number): HopOutcome {
    if (this.phase !== "running") return "ignored";
    const p = this.playerAt(actor);
    if (!p.alive) return "ignored";
    const stepR = Math.sign(dr);
    const stepC = Math.sign(dc);
    if ((stepR !== 0) === (stepC !== 0)) return "ignored";
    if (this.gt < p.releaseAt || this.gt < p.nextHopAt || p.slide) return "ignored";
    return this.performHop(actor, stepR, stepC);
  }

  private performHop(actor: number, dr: number, dc: number): HopOutcome {
    const p = this.playerAt(actor);
    const nextRow = p.row + dr;
    const nextCol = clamp(colOf(p) + dc, 0, COLS - 1);
    if (nextRow < 0 || nextRow < Math.floor(this.camY)) return "blocked";
    const spec = this.rowAt(nextRow);
    if (treeAt(spec, nextCol)) {
      p.nextHopAt = this.gt + 120;
      return "blocked";
    }
    p.row = nextRow;
    p.x = nextCol * CELL + 20;
    p.maxRow = Math.max(p.maxRow, nextRow);
    p.nextHopAt = this.gt + (this.cheats.fast && actor === 0 ? FAST_HOP_MS : HOP_MS);
    p.slide = spec.type === "ice" ? { dr, dc, nextAt: this.gt + SLIDE_MS } : null;
    this.updateCheckpoint(actor);
    this.stepPlayer(actor, 0);
    if (p.alive && p.maxRow >= this.level.target) {
      this.finish(actor, `${this.nameOf(actor)} reached row ${this.level.target}.`);
      return "finished";
    }
    return "moved";
  }

  private updateCheckpoint(actor: number): void {
    if (actor !== 0 || this.phase === "finished") return;
    const p = this.players[0];
    const checkpoints = this.level.checkpoints;
    while (p.cpNext < checkpoints.length && p.maxRow >= (checkpoints[p.cpNext] ?? Infinity)) {
      const row = checkpoints[p.cpNext] ?? 0;
      p.cpNext += 1;
      p.lives = Math.min(this.level.lives, p.lives + 1);
      p.invulnUntil = Math.max(p.invulnUntil, this.gt + 1200);
      this.messages.push(`Checkpoint row ${row} · +1 life`);
    }
  }

  stepPlayer(actor: number, wdt: number): void {
    const p = this.playerAt(actor);
    if (!p.alive || this.phase !== "running" || this.gt < p.releaseAt) return;
    if (p.slide && this.gt >= p.slide.nextAt) {
      const { dr, dc } = p.slide;
      const nextRow = p.row + dr;
      const nextCol = clamp(colOf(p) + dc, 0, COLS - 1);
      const spec = this.rowAt(nextRow);
      if (
        spec.type === "ice" &&
        !treeAt(spec, nextCol) &&
        nextRow >= Math.floor(this.camY) &&
        (nextRow !== p.row || nextCol !== colOf(p))
      ) {
        p.row = nextRow;
        p.x = nextCol * CELL + 20;
        p.maxRow = Math.max(p.maxRow, nextRow);
        p.slide.nextAt = this.gt + SLIDE_MS;
        this.updateCheckpoint(actor);
        if (p.maxRow >= this.level.target) {
          this.finish(actor, `${this.nameOf(actor)} reached row ${this.level.target}.`);
          return;
        }
      } else {
        p.slide = null;
      }
    }
    const spec = this.rowAt(p.row);
    const invulnerable = this.gt < p.invulnUntil || this.god(actor);
    if (spec.type === "river") {
      if (!padAt(spec, p.x)) {
        const log = logAt(spec, p.x, this.gt);
        if (log) {
          p.x += log.vx * wdt;
          if (p.x < 10 || p.x > W - 10) {
            this.hitPlayer(actor, "Fell off the log", "splash");
            return;
          }
          if (!logAt(spec, p.x, this.gt) && !padAt(spec, p.x)) {
            this.hitPlayer(actor, "Swept away by the river", "splash");
            return;
          }
        } else if (!invulnerable) {
          this.hitPlayer(actor, "Swept away by the river", "splash");
          return;
        }
      }
    } else if (!invulnerable && spec.type === "road" && carHit(spec, p.x, this.gt)) {
      this.hitPlayer(actor, "Flattened by traffic", "crash");
      return;
    } else if (!invulnerable && spec.type === "rail" && railHit(spec, p.x, this.gt)) {
      this.hitPlayer(actor, "Hit by the train", "zap");
      return;
    }
    if (p.row < this.camY - 0.55) this.hitPlayer(actor, "Left behind by the camera", "cam");
  }

  private respawn(actor: number, startRow?: number, invMs?: number): void {
    const p = this.playerAt(actor);
    let r = Math.max(startRow ?? p.row, Math.floor(this.camY) + 2);
    while (r < this.level.target) {
      const spec = this.rowAt(r);
      if (spec.type === "grass" || spec.type === "ice") {
        const candidates = [spec.path, spec.path - 1, spec.path + 1, ...[...Array(COLS).keys()]];
        const col = candidates.find((c) => c >= 0 && c < COLS && !treeAt(spec, c));
        if (col !== undefined) {
          p.row = r;
          p.x = col * CELL + 20;
          break;
        }
      }
      r += 1;
    }
    if (r >= this.level.target) {
      p.row = this.level.target - 1;
      p.x = this.rowAt(this.level.target - 1).path * CELL + 20;
    }
    p.maxRow = Math.max(p.maxRow, p.row);
    p.invulnUntil = this.gt + (invMs ?? INVULN_MS);
    p.slide = null;
  }

  private hitPlayer(actor: number, reason: string, kind: string): void {
    const p = this.playerAt(actor);
    if (!p.alive) return;
    if (this.god(actor)) {
      this.respawn(actor, p.row, 900);
      return;
    }
    p.lives -= 1;
    p.fx = { kind, x: p.x, row: p.row, until: this.gt + 550 };
    if (p.lives <= 0) {
      p.alive = false;
      const other = this.playerAt(1 - actor);
      if (!other.alive) this.finish(null, "Both runners are down.");
      else this.finish(1 - actor, `${this.nameOf(actor)} ran out of lives.`);
      return;
    }
    this.respawn(actor);
    this.messages.push(`${this.nameOf(actor)} lost a life - ${reason.toLowerCase()}`);
  }

  private finish(winner: number | null, reason: string): void {
    if (this.phase === "finished") return;
    this.phase = "finished";
    this.winner = winner;
    this.reason = reason;
    this.finishGt = this.gt;
  }

  private god(actor: number): boolean {
    return this.cheats.god && actor === 0;
  }

  /* --------------------------------- bot ---------------------------------- */

  private botSafe(p: PlayerState, dr: number, dc: number, look: number): boolean {
    const nextRow = p.row + dr;
    const nextCol = clamp(colOf(p) + dc, 0, COLS - 1);
    if (nextRow < 0 || nextRow < Math.floor(this.camY)) return false;
    const spec = this.rowAt(nextRow);
    const nx = nextCol * CELL + 20;
    const t = this.gt;
    if (spec.type === "grass") return !treeAt(spec, nextCol);
    if (spec.type === "ice") return true;
    if (spec.type === "road") return !carHit(spec, nx, t) && (look === 0 || !carHit(spec, nx, t + look));
    if (spec.type === "rail") {
      for (const tt of look === 0 ? [t] : [t, t + look]) {
        const train = trainState(spec, tt);
        if (train.x !== null || train.warn) return false;
      }
      return true;
    }
    if (spec.type === "river") return padAt(spec, nx) || Boolean(logAt(spec, nx, t));
    return true;
  }

  private botThink(): void {
    if (this.phase !== "running") return;
    const p = this.players[1];
    if (!p.alive || this.gt < p.releaseAt || p.slide || this.gt < this.botNext) return;
    const spec = this.rowAt(p.row);
    const botMult = Math.max(0.4, this.level.mods.bot || 1);
    const urgent = p.row - this.camY < 2.0;
    let danger = false;
    if (spec.type === "road") danger = carHit(spec, p.x, this.gt + 300);
    else if (spec.type === "rail") {
      const train = trainState(spec, this.gt + 300);
      danger = train.x !== null || train.warn;
    } else if (spec.type === "river" && !padAt(spec, p.x)) {
      const log = logAt(spec, p.x, this.gt);
      danger = !log || !logAt(spec, p.x + log.vx * 0.2, this.gt + 200);
    }
    const idle = (): void => {
      this.botNext = this.gt + (300 + this.rng() * 260) / botMult;
    };
    const tryHop = (dr: number, dc: number): boolean => {
      if (dr === 1 && this.gt < this.botForward && !urgent && !danger) return false;
      this.hop(1, dr, dc);
      if (dr === 1) this.botForward = this.gt + (480 + this.rng() * 340) / botMult;
      this.botNext = this.gt + (180 + this.rng() * 160) / botMult;
      return true;
    };
    if (this.rng() < 0.12 && !urgent && !danger) {
      idle();
      return;
    }
    const look = urgent ? 0 : 260;
    if (this.botSafe(p, 1, 0, look)) {
      if (tryHop(1, 0)) return;
    } else if (this.rng() < 0.04 && spec.type !== "river" && !urgent) {
      if (tryHop(1, 0)) return;
    }
    if (danger) {
      for (const dc of this.rng() < 0.5 ? [-1, 1] : [1, -1]) {
        if (this.botSafe(p, 0, dc, 120) && tryHop(0, dc)) return;
      }
      if (this.botSafe(p, -1, 0, 120) && tryHop(-1, 0)) return;
      if (this.botSafe(p, 1, 0, 0) && tryHop(1, 0)) return;
    } else {
      const next = this.rowAt(p.row + 1);
      const column = colOf(p);
      if ((spec.type === "grass" || spec.type === "ice") && next.type === "river" && !padAt(next, p.x) && !logAt(next, p.x, this.gt + 300)) {
        for (const dc of [-1, 1]) {
          const nc = column + dc;
          if (nc >= 0 && nc < COLS && !treeAt(spec, nc) && (padAt(next, nc * CELL + 20) || logAt(next, nc * CELL + 20, this.gt + 200))) {
            if (tryHop(0, dc)) return;
          }
        }
      } else if ((spec.type === "grass" || spec.type === "ice") && treeAt(next, column)) {
        for (const dc of [-1, 1]) {
          const nc = column + dc;
          if (nc >= 0 && nc < COLS && !treeAt(spec, nc) && !treeAt(next, nc)) {
            if (tryHop(0, dc)) return;
          }
        }
      }
    }
    idle();
  }

  /* ------------------------------- ticking -------------------------------- */

  /** Advances the world by `dtMs` of real time (the session feeds fixed steps). */
  step(dtMs: number): void {
    const dt = Math.max(0, dtMs) / 1000;
    const scale = this.cheats.slow ? 0.45 : 1;
    this.gt += dt * 1000 * scale;
    const wdt = dt * scale;
    if (this.phase === "countdown" && this.gt >= this.cdEnd) {
      this.phase = "running";
      this.messages.push(`GO! ${this.nameOf(this.firstMover)} moves first`);
    }
    if (this.phase === "running") {
      if (this.gt >= this.camStartAt) {
        let leader = 0;
        for (const p of this.players) if (p.alive) leader = Math.max(leader, p.row, p.maxRow);
        let speed = (CAM_MIN + (CAM_MAX - CAM_MIN) * clamp(leader / this.level.target, 0, 1)) * (this.level.mods.cam || 1);
        if (this.cheats.freeze) speed = 0;
        this.camY += wdt * speed;
        const follow = leader - (VIS - 3);
        if (this.camY < follow) this.camY += (follow - this.camY) * Math.min(1, dt * 8);
      }
      this.stepPlayer(0, wdt);
      this.stepPlayer(1, wdt);
      this.botThink();
    }
  }

  drainMessages(): string[] {
    return this.messages.splice(0, this.messages.length);
  }

  /** Applies an instant cheat button (lives / warp) to the human runner. */
  applyCheatAction(kind: "lives" | "warp"): void {
    const p = this.players[0];
    this.cheatsUsed = true;
    if (kind === "lives") {
      p.lives = Math.min(9, p.lives + 3);
      this.messages.push("+3 lives");
    }
    if (kind === "warp" && this.phase === "running" && p.alive) {
      this.respawn(0, Math.min(p.row + 5, this.level.target - 1), 900);
      this.messages.push("Warped +5 rows");
    }
  }

  /**

   * Hint rows: the guaranteed-safe column path for the rows just ahead.
   */
  hintRows(fromRow: number, count = VIS): Array<{ row: number; col: number }> {
    const rows: Array<{ row: number; col: number }> = [];
    const start = Math.max(0, Math.floor(fromRow));
    for (let i = start; i < start + count && i <= this.level.target; i += 1) {
      rows.push({ row: i, col: this.rowAt(i).path });
    }
    return rows;
  }
}

/* ------------------------------- validation -------------------------------- */

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: RoadLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.target) || level.target < 12 || level.target > 400) {
    problems.push(`Target ${level.target} must be between 12 and 400 rows.`);
  }
  if (!Number.isInteger(level.lives) || level.lives < 1 || level.lives > 9) {
    problems.push("Lives must be an integer between 1 and 9.");
  }
  if (!Array.isArray(level.checkpoints)) {
    problems.push("Checkpoints must be an array.");
  } else {
    for (const checkpoint of level.checkpoints) {
      if (!Number.isInteger(checkpoint) || checkpoint < 1 || checkpoint >= level.target) {
        problems.push(`Checkpoint ${checkpoint} must be an integer inside the trek.`);
      }
    }
  }
  for (const segment of level.plan) {
    if (!(segment[0] in BANDS)) problems.push(`Unknown band "${String(segment[0])}".`);
    if (!Number.isFinite(segment[1]) || segment[1] < 1) problems.push("Band lengths must be positive.");
  }
  const mods = level.mods;
  if (!Number.isFinite(mods.cam) || mods.cam < 0.5 || mods.cam > 2) problems.push("Camera modifier out of range 0.5-2.");
  if (!Number.isFinite(mods.traffic) || mods.traffic < 0.5 || mods.traffic > 2) problems.push("Traffic modifier out of range 0.5-2.");
  if (!Number.isFinite(mods.pressure) || mods.pressure < 0.5 || mods.pressure > 2) problems.push("Pressure modifier out of range 0.5-2.");
  if (!Number.isFinite(mods.bot) || mods.bot < 0.4 || mods.bot > 1.5) problems.push("Bot modifier out of range 0.4-1.5.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push("Seed must be an unsigned 32-bit integer.");
  }
  return problems;
}

/** A level is solvable when its audited world has no fairness violations. */
export function isLevelSolvable(level: RoadLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  const world = worldFor(level);
  const seed = resolveSeed(level.seed, world);
  return auditLevel(seed, world.target + VIS, world).length === 0;
}
