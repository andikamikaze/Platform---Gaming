/*
 * Pure Slot Cars rules, track geometry, car physics and bot AI. Ported from
 * Gaming/slot-cars.js (880x520 board, 120 Hz fixed step) so the migrated game
 * drives exactly like the legacy canvas version.
 *
 * No Phaser, no DOM: shared by session.ts, the Phaser scene, the campaign
 * validator and the unit tests.
 */

export const VIEW_W = 880;
export const VIEW_H = 520;
export const TOP_SPEED = 250;
export const ACCEL = 150;
export const DECEL = 118;
export const CRASH_MS = 2000;
export const CRASH_TOL = 4;
export const RACE_TIMEOUT_MS = 5 * 60 * 1000;
export const TAU = Math.PI * 2;
/** Legacy fixed timestep: 120 simulation steps per second. */
export const STEP_MS = 1000 / 120;
export const CAR_COLORS = ["#f59e0b", "#38bdf8", "#22c55e", "#f472b6"] as const;
export const BOT_NAMES = ["Rusty", "Viper", "Bolt", "Nitro"] as const;
/** Lateral offsets of the four slot lanes from the track centerline. */
export const LANES = [-19, -7, 7, 19] as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function rad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Mulberry32: the seeded RNG used by the legacy generator and race rolls. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------- track primitives ------------------------------ */

export type SegmentType = "straight" | "curve";

/** One piece of the slot track. `len` is the arc length in world units. */
export interface TrackSegment {
  type: SegmentType;
  len: number;
  /** Maximum speed the car can hold through this piece. */
  safeSpeed: number;
  radius?: number;
  /** 1 = left-hand loop direction, -1 = mirrored (figure-8 lobes). */
  dir?: number;
}

export interface TrackDef {
  segments: readonly TrackSegment[];
}

export interface TrackSpan {
  index: number;
  type: SegmentType;
  safeSpeed: number;
  radius: number;
  dir: number;
  startS: number;
  endS: number;
}

export interface TrackPoint {
  x: number;
  y: number;
}

export interface TrackSample extends TrackPoint {
  /** Unit tangent. */
  tx: number;
  ty: number;
  /** Unit normal (left of the tangent). */
  nx: number;
  ny: number;
}

/** The sampled, scaled centerline used by both simulation and rendering. */
export interface BuiltTrack {
  pts: TrackPoint[];
  cum: number[];
  L: number;
  m: number;
  spans: TrackSpan[];
  scale: number;
  turns: number;
  closed: boolean;
  gap: number;
  headingError: number;
}

/** Safe-speed template used by the endless generator and tests. */
export function turn(totalDeg: number, radius: number, safes: readonly number[] = [140], dir = 1): TrackSegment[] {
  const n = Math.max(1, safes.length);
  const per = totalDeg / n;
  const r = Math.round(radius * 10) / 10;
  // len is derived from the stored radius/angle (never rounded) so the loop
  // closes exactly: dA = len / radius recovers the intended angle.
  const len = r * rad(Math.abs(per));
  const out: TrackSegment[] = [];
  for (let i = 0; i < n; i += 1) {
    out.push({ type: "curve", len, safeSpeed: Math.round(safes[i] ?? 140), radius: r, dir: totalDeg < 0 ? -dir : dir });
  }
  return out;
}

function segStraight(len: number, safeSpeed = TOP_SPEED): TrackSegment {
  return { type: "straight", len: round1(len), safeSpeed: Math.round(safeSpeed) };
}

export interface OvalOptions {
  straight?: number;
  radius?: number;
  safesA?: readonly number[];
  safesB?: readonly number[];
  straightSafe?: number;
}

export interface RoundedOptions {
  w?: number;
  h?: number;
  radius?: number;
  cornerPieces?: number;
  cornerSafes?: readonly number[];
  straightSafe?: number;
}

export interface HairpinOptions {
  w?: number;
  h?: number;
  r1?: number;
  r2?: number;
  safesW?: readonly number[];
  safesH?: readonly number[];
  straightSafe?: number;
}

export interface Figure8Options {
  straight?: number;
  radius?: number;
  straight2?: number;
  radius2?: number;
  safes1?: readonly number[];
  safes2?: readonly number[];
  safes3?: readonly number[];
  safes4?: readonly number[];
  straightSafe?: number;
}

export const TRACK_TEMPLATES = {
  oval(options: OvalOptions = {}): TrackSegment[] {
    const {
      straight = 320,
      radius = 150,
      safesA = [180, 140],
      safesB = [170, 135],
      straightSafe = TOP_SPEED,
    } = options;
    return [
      segStraight(straight, straightSafe),
      ...turn(180, radius, safesA, 1),
      segStraight(straight, straightSafe),
      ...turn(180, radius, safesB, 1),
    ];
  },
  rounded(options: RoundedOptions = {}): TrackSegment[] {
    const {
      w = 420,
      h = 230,
      radius = 95,
      cornerPieces = 2,
      cornerSafes = [170, 130],
      straightSafe = TOP_SPEED,
    } = options;
    const corner = (k: number): TrackSegment[] =>
      turn(
        90,
        radius,
        Array.from({ length: cornerPieces }, (_, i) => cornerSafes[(k + i) % cornerSafes.length] ?? 130),
        1,
      );
    return [
      segStraight(w, straightSafe),
      ...corner(0),
      segStraight(h, straightSafe),
      ...corner(1),
      segStraight(w, straightSafe),
      ...corner(2),
      segStraight(h, straightSafe),
      ...corner(3),
    ];
  },
  hairpin(options: HairpinOptions = {}): TrackSegment[] {
    const {
      w = 380,
      h = 230,
      r1 = 95,
      r2 = 44,
      safesW = [150],
      safesH = [95, 82],
      straightSafe = TOP_SPEED,
    } = options;
    // Half-loop with a 180 degree net turn, repeated: closes exactly and gives
    // a rounded rectangle with two wide corners and two tight hairpin corners.
    const half = [
      segStraight(w, straightSafe),
      ...turn(90, r1, safesW, 1),
      segStraight(h, straightSafe),
      ...turn(90, r2, safesH, 1),
    ];
    return [...half, ...half];
  },
  figure8(options: Figure8Options = {}): TrackSegment[] {
    const {
      straight = 200,
      radius = 100,
      straight2 = 200,
      radius2 = 100,
      safes1 = [160, 120],
      safes2 = [150, 110],
      safes3 = [145, 105],
      safes4 = [135, 98],
      straightSafe = TOP_SPEED,
    } = options;
    const lobe = (
      a: number,
      r: number,
      sa: readonly number[],
      sb: readonly number[],
      dir: number,
    ): TrackSegment[] => [
      segStraight(a, straightSafe),
      ...turn(180, r, sa, dir),
      segStraight(a, straightSafe),
      ...turn(180, r, sb, dir),
    ];
    return [
      ...lobe(straight, radius, safes1, safes2, 1),
      ...lobe(straight2, radius2, safes3, safes4, -1),
    ];
  },
};

/**
 * Build the drivable centerline from a segment list and fit it to the canvas.
 * Same sampling and fitting as the legacy buildTrackPath.
 */
export function buildTrackPath(
  track: TrackDef | null | undefined,
  width = VIEW_W,
  height = VIEW_H,
  padX = 76,
  padY = 72,
): BuiltTrack {
  const segs = track && Array.isArray(track.segments) ? track.segments : [];
  const raw: Array<TrackPoint & { s: number }> = [{ x: 0, y: 0, s: 0 }];
  let x = 0;
  let y = 0;
  let h = 0;
  let s = 0;
  const spans: TrackSpan[] = [];

  for (let si = 0; si < segs.length; si += 1) {
    const seg = segs[si];
    if (!seg) continue;
    const len = Math.max(1, Number(seg.len) || 1);
    const isCurve = seg.type === "curve";
    const radius = isCurve ? Math.max(8, Number(seg.radius) || 60) : 0;
    const dir = isCurve && Number(seg.dir) < 0 ? -1 : 1;
    const R = radius * dir;
    const dA = isCurve ? len / R : 0;
    const n = Math.max(2, Math.ceil(len / 2));
    const startS = s;
    for (let i = 0; i < n; i += 1) {
      if (isCurve) {
        const da = dA / n;
        const a = h;
        x += R * (Math.sin(a + da) - Math.sin(a));
        y += R * (Math.cos(a) - Math.cos(a + da));
        h += da;
      } else {
        const dl = len / n;
        x += Math.cos(h) * dl;
        y += Math.sin(h) * dl;
      }
      s += len / n;
      raw.push({ x, y, s });
    }
    spans.push({
      index: si,
      type: isCurve ? "curve" : "straight",
      safeSpeed: Math.max(40, Number(seg.safeSpeed) || (isCurve ? 140 : TOP_SPEED)),
      radius,
      dir,
      startS,
      endS: s,
    });
  }

  const gap = Math.hypot(x, y);
  const hn = ((h % TAU) + TAU) % TAU;
  const headingError = Math.min(hn, TAU - hn);
  const loop = raw.slice(0, -1);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of loop) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (loop.length === 0) {
    minX = 0;
    minY = 0;
    maxX = 1;
    maxY = 1;
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const scale = Math.min((width - padX * 2) / bw, (height - padY * 2) / bh);
  const ox = width / 2 - ((minX + maxX) / 2) * scale;
  const oy = height / 2 - ((minY + maxY) / 2) * scale;
  const pts = loop.map((p) => ({ x: p.x * scale + ox, y: p.y * scale + oy }));
  const m = pts.length;
  const cum = loop.map((p) => p.s * scale);
  const L = s * scale;
  const spansScaled = spans.map((sp) => ({ ...sp, startS: sp.startS * scale, endS: sp.endS * scale }));
  return {
    pts,
    cum,
    L,
    m,
    spans: spansScaled,
    scale,
    turns: Math.round(h / TAU),
    closed: gap < 1e-6 && headingError < 1e-6,
    gap,
    headingError,
  };
}

/** Position, tangent and normal at arc length `s` (wraps around the loop). */
export function pointAt(T: BuiltTrack, s: number): TrackSample {
  if (T.m === 0 || T.L <= 0) return { x: 0, y: 0, tx: 1, ty: 0, nx: 0, ny: 1 };
  const wrapped = ((s % T.L) + T.L) % T.L;
  let lo = 0;
  let hi = T.m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((T.cum[mid] ?? 0) <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = T.pts[lo] ?? { x: 0, y: 0 };
  const b = T.pts[(lo + 1) % T.m] ?? a;
  const next = lo + 1 < T.m ? (T.cum[lo + 1] ?? T.L) : T.L;
  const base = T.cum[lo] ?? 0;
  const segLen = next - base;
  const t = segLen > 0 ? (wrapped - base) / segLen : 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: dx / d,
    ty: dy / d,
    nx: -dy / d,
    ny: dx / d,
  };
}

export function spanIndexAt(T: BuiltTrack, s: number): number {
  const spans = T.spans;
  if (spans.length === 0) return 0;
  const wrapped = ((s % T.L) + T.L) % T.L;
  let lo = 0;
  let hi = spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((spans[mid]?.startS ?? 0) <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** First curve at or ahead of `s`, with the distance to its start. */
export function nextCurve(T: BuiltTrack, s: number): (TrackSpan & { dist: number }) | null {
  const spans = T.spans;
  if (spans.length === 0 || T.L <= 0) return null;
  const wrapped = ((s % T.L) + T.L) % T.L;
  const cur = spanIndexAt(T, wrapped);
  for (let k = 0; k < spans.length; k += 1) {
    const sp = spans[(cur + k) % spans.length];
    if (!sp || sp.type !== "curve") continue;
    const dist = k === 0 ? 0 : (((sp.startS - wrapped) % T.L) + T.L) % T.L;
    return { ...sp, dist };
  }
  return null;
}

/** Nearest speed limit within `horizon` px (handles chained curves). */
export function lookahead(T: BuiltTrack, s: number, horizon: number): { limit: number; dist: number } {
  let best = { limit: TOP_SPEED, dist: Infinity };
  const spans = T.spans;
  if (spans.length === 0 || T.L <= 0) return best;
  const wrapped = ((s % T.L) + T.L) % T.L;
  const cur = spanIndexAt(T, wrapped);
  for (let k = 0; k < spans.length; k += 1) {
    const sp = spans[(cur + k) % spans.length];
    if (!sp || sp.type !== "curve") continue;
    const inside = k === 0 && wrapped >= sp.startS && wrapped < sp.endS;
    const dist = inside ? 0 : (((sp.startS - wrapped) % T.L) + T.L) % T.L;
    if (dist > horizon) break;
    if (sp.safeSpeed < best.limit) best = { limit: sp.safeSpeed, dist };
  }
  return best;
}

export function brakeDistance(from: number, to: number): number {
  return Math.max(0, (from * from - to * to) / (2 * DECEL));
}

/** Bot gas decision: full throttle unless a curve ahead needs braking. */
export function autoGas(car: Car, T: BuiltTrack): boolean {
  const { limit, dist } = lookahead(T, car.s, 320);
  const target = Math.min(car.top, limit);
  if (car.speed >= target - 0.5) return false;
  // already at the limiting curve: feed gas up to its safe speed
  if (dist <= 1) return true;
  return dist > brakeDistance(car.speed, target) + 16;
}

/* ------------------------------ car state -------------------------------- */

export interface CarOptions {
  lane?: number;
  top?: number;
  skill?: number;
  deslotRate?: number;
  isPlayer?: boolean;
}

export interface Car {
  i: number;
  lane: number;
  s: number;
  speed: number;
  lap: number;
  spanIdx: number;
  fin: boolean;
  finMs: number;
  crashes: number;
  crashMs: number;
  top: number;
  skill: number;
  deslotRate: number;
  isPlayer: boolean;
  lapStartMs: number;
  bestLapMs: number;
  lastLapMs: number;
}

export function makeCar(i: number, options: CarOptions = {}): Car {
  return {
    i,
    lane: options.lane ?? 0,
    s: 0,
    speed: 0,
    lap: 0,
    spanIdx: 0,
    fin: false,
    finMs: 0,
    crashes: 0,
    crashMs: 0,
    top: options.top ?? TOP_SPEED,
    skill: options.skill ?? 0.9,
    deslotRate: options.deslotRate ?? 0,
    isPlayer: Boolean(options.isPlayer),
    lapStartMs: 0,
    bestLapMs: Infinity,
    lastLapMs: 0,
  };
}

export interface CarStepContext {
  nowMs?: number;
  shouldCrash?: (car: Car, span: TrackSpan) => boolean;
  onCrash?: (car: Car, span: TrackSpan) => void;
  onLap?: (car: Car) => void;
}

/** One fixed-step car update: throttle, braking, lap counting and deslots. */
export function stepCar(car: Car, T: BuiltTrack, dt: number, gas: boolean, ctx: CarStepContext = {}): void {
  if (car.fin) return;
  if (T.L <= 0) return;
  if (car.crashMs > 0) {
    car.crashMs = Math.max(0, car.crashMs - dt * 1000);
    car.speed = 0;
    return;
  }
  const span = T.spans[car.spanIdx] ?? T.spans[0];
  const safeHere = span && span.type === "curve" ? span.safeSpeed : null;
  const cap = Math.min(car.top, safeHere !== null ? safeHere : TOP_SPEED);
  if (gas) car.speed = Math.min(cap, car.speed + ACCEL * dt);
  else car.speed = Math.max(0, car.speed - DECEL * dt);
  if (safeHere !== null) car.speed = Math.min(car.speed, safeHere);
  car.s += car.speed * dt;
  while (car.s >= T.L) {
    car.s -= T.L;
    car.lap += 1;
    if (ctx.nowMs !== undefined) {
      car.lastLapMs = ctx.nowMs - car.lapStartMs;
      if (car.lap > 0) car.bestLapMs = Math.min(car.bestLapMs, car.lastLapMs);
      car.lapStartMs = ctx.nowMs;
    }
    ctx.onLap?.(car);
  }
  const idx = spanIndexAt(T, car.s);
  if (idx !== car.spanIdx) {
    const ns = T.spans[idx];
    if (ns && ns.type === "curve" && (ctx.shouldCrash?.(car, ns) ?? false)) {
      car.crashMs = CRASH_MS;
      car.speed = 0;
      car.crashes += 1;
      car.s = ns.startS;
      car.spanIdx = idx;
      ctx.onCrash?.(car, ns);
      return;
    }
    car.spanIdx = idx;
  }
}

export function progressOf(car: Car, T: BuiltTrack): number {
  return car.lap * T.L + car.s;
}

/* ------------------------------- level data ------------------------------ */

export interface BotConfig {
  count: number;
  skill: number;
  deslotRate: number;
}

export interface TargetConfig {
  position: number;
  timeSec: number;
}

/** One campaign level: legacy LEVELS entry or endless generator output. */
export interface SlotCarsLevelData {
  id: number;
  name: string;
  track: TrackDef;
  laps: number;
  bots: BotConfig;
  target: TargetConfig;
  endless?: boolean;
}

/* --------------------------- reference race ------------------------------ */

export interface SimulationOptions {
  seed?: number;
}

export interface BotSimulation {
  fin: boolean;
  ms: number | null;
  crashes: number;
}

export interface SimulationResult {
  ms: number;
  position: number;
  crashes: number;
  finished: boolean;
  bots: BotSimulation[];
}

/**
 * Deterministic reference race: a clean reference driver (never deslots) vs
 * the level's bots (seeded deslot rolls). Same rules as the legacy
 * simulateLevel, used to validate targets and derive endless targets.
 */
export function simulateLevel(level: SlotCarsLevelData, options: SimulationOptions = {}): SimulationResult {
  const T = buildTrackPath(level.track);
  const laps = Math.max(1, Math.floor(level.laps) || 3);
  const random = mulberry32((options.seed ?? 1) >>> 0);
  const b = level.bots;
  const botCount = clamp(Math.floor(b.count) || 3, 1, 5);
  const cars: Car[] = [makeCar(0, { top: TOP_SPEED, deslotRate: 0, isPlayer: true })];
  for (let i = 0; i < botCount; i += 1) {
    cars.push(
      makeCar(i + 1, {
        top: TOP_SPEED * (b.skill ?? 0.9),
        skill: b.skill ?? 0.9,
        deslotRate: b.deslotRate ?? 0,
      }),
    );
  }

  const dt = 1 / 60;
  let ms = 0;
  while (ms < RACE_TIMEOUT_MS) {
    ms += dt * 1000;
    for (const car of cars) {
      if (car.fin) continue;
      stepCar(car, T, dt, autoGas(car, T), {
        shouldCrash(candidate, span) {
          const tooFast = candidate.speed > span.safeSpeed + CRASH_TOL;
          const unlucky = candidate.deslotRate > 0 && random() < candidate.deslotRate;
          return tooFast || unlucky;
        },
      });
      if (car.lap >= laps) {
        car.fin = true;
        car.finMs = ms;
      }
    }
    if (cars[0]?.fin) break;
  }

  const ref = cars[0];
  if (!ref) {
    return { ms: RACE_TIMEOUT_MS, position: 1, crashes: 0, finished: false, bots: [] };
  }
  let position: number;
  if (ref.fin) {
    position = 1 + cars.filter((car) => car !== ref && car.fin && car.finMs < ref.finMs).length;
  } else {
    position = 1 + cars.filter((car) => car !== ref && progressOf(car, T) > progressOf(ref, T)).length;
  }
  return {
    ms: ref.fin ? ref.finMs : RACE_TIMEOUT_MS,
    position,
    crashes: ref.crashes,
    finished: ref.fin,
    bots: cars.slice(1).map((car) => ({ fin: car.fin, ms: car.fin ? car.finMs : null, crashes: car.crashes })),
  };
}

/** Self-overlap metric (figure-8 tracks intentionally cross). */
export interface TrackQuality {
  minDist: number;
  closed: boolean;
  scale: number;
  length: number;
}

export function trackQuality(track: TrackDef): TrackQuality {
  const T = buildTrackPath(track);
  const pts = T.pts;
  const cum = T.cum;
  const n = pts.length;
  let minDist = Infinity;
  for (let i = 0; i < n; i += 3) {
    for (let j = i + 3; j < n; j += 3) {
      const arc = Math.abs((cum[j] ?? 0) - (cum[i] ?? 0));
      if (Math.min(arc, T.L - arc) < 140) continue; // near neighbours along the groove
      const p = pts[i];
      const q = pts[j];
      if (!p || !q) continue;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < minDist) minDist = d;
    }
  }
  return { minDist, closed: T.closed, scale: T.scale, length: T.L };
}

/* ------------------------------ validation ------------------------------- */

/** Structural problems with a level (empty array = valid). */
export function levelProblems(level: SlotCarsLevelData): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.id) || level.id < 1) problems.push(`Level id ${level.id} must be a positive integer.`);
  if (!Number.isFinite(level.laps) || level.laps < 1) problems.push(`Laps ${level.laps} must be at least 1.`);
  const bots = level.bots;
  if (!Number.isInteger(bots.count) || bots.count < 1 || bots.count > 5) {
    problems.push(`Bot count ${bots.count} must be an integer between 1 and 5.`);
  }
  if (!Number.isFinite(bots.skill) || bots.skill < 0 || bots.skill > 1) {
    problems.push(`Bot skill ${bots.skill} must be between 0 and 1.`);
  }
  if (!Number.isFinite(bots.deslotRate) || bots.deslotRate < 0 || bots.deslotRate > 0.5) {
    problems.push(`Bot deslot rate ${bots.deslotRate} must be between 0 and 0.5.`);
  }
  if (!Number.isFinite(level.target.position) || level.target.position < 1) {
    problems.push(`Target position ${level.target.position} must be at least 1.`);
  }
  if (!Number.isFinite(level.target.timeSec) || level.target.timeSec <= 0) {
    problems.push(`Target time ${level.target.timeSec} must be positive.`);
  }
  const segments = level.track.segments;
  if (segments.length === 0) problems.push("Track has no segments.");
  segments.forEach((segment, index) => {
    if (!Number.isFinite(segment.len) || segment.len <= 0) {
      problems.push(`Segment ${index} length ${segment.len} must be positive.`);
    }
    if (!Number.isFinite(segment.safeSpeed) || segment.safeSpeed <= 0) {
      problems.push(`Segment ${index} safe speed ${segment.safeSpeed} must be positive.`);
    }
    if (segment.type === "curve" && (!Number.isFinite(segment.radius ?? 0) || (segment.radius ?? 0) <= 0)) {
      problems.push(`Segment ${index} curve radius ${segment.radius ?? 0} must be positive.`);
    }
    if (segment.type !== "straight" && segment.type !== "curve") {
      problems.push(`Segment ${index} has unknown type.`);
    }
  });
  if (segments.length > 0 && !buildTrackPath(level.track).closed) {
    problems.push("Track does not close into a loop.");
  }
  return problems;
}

/**
 * A level is solvable when the clean reference driver finishes, never
 * crashes, and meets the target position and time. Static levels use the
 * legacy validation seed (1234 + index - 1); endless targets are derived from
 * the generator seeds, so those are checked too.
 */
export function isLevelSolvable(level: SlotCarsLevelData): boolean {
  if (levelProblems(level).length > 0) return false;
  const seeds = level.endless ? [level.id, level.id + 97, level.id + 211] : [1234 + level.id - 1];
  for (const seed of seeds) {
    const sim = simulateLevel(level, { seed });
    if (!sim.finished || sim.crashes > 0) return false;
    if (sim.position > level.target.position) return false;
    if (sim.ms / 1000 > level.target.timeSec) return false;
  }
  return true;
}
