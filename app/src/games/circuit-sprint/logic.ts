/*
 * Pure Circuit Sprint rules, track geometry, physics and AI. Ported from
 * Gaming/circuit-sprint.js (W = 880, H = 520, 120 Hz fixed step) so the
 * migrated game drives exactly like the legacy canvas version.
 *
 * No Phaser, no DOM: shared by session.ts, the Phaser scene, the campaign
 * validator and the unit tests.
 */

export const VIEW_W = 880;
export const VIEW_H = 520;
/** Half the track width in world units. */
export const HALF = 40;
export const DEFAULT_LAPS = 3;
export const GATES = 10;
export const GATE_R = 85;
export const GRIP = 240;
export const STEER_RATE = 3.0;
export const COAST = 22;
export const GRASS_CAP = 90;
export const GRASS_DRAG = 340;
/** Legacy fixed timestep: 120 simulation steps per second. */
export const STEP_MS = 1000 / 120;
export const TAU = Math.PI * 2;
export const PLAYER_TOP = 260;
export const KART_COLORS = ["#3b82f6", "#f97316", "#22c55e"] as const;

export type Weather = "clear" | "breeze" | "dusk" | "heat" | "storm";
export type Obstacle = "none" | "cones" | "oil" | "barriers";

export const WEATHERS: readonly Weather[] = ["clear", "breeze", "dusk", "heat", "storm"];
export const OBSTACLES: readonly Obstacle[] = ["none", "cones", "oil", "barriers"];

export interface Vec {
  x: number;
  y: number;
}

/** Control point of a track: [x, y] in the legacy 880x520 world. */
export type TrackPoint = [number, number];

export interface TrackDef {
  id: string;
  name: string;
  pts: readonly TrackPoint[];
}

export interface Rival {
  name: string;
  /** Top speed the bot kart can reach. */
  top: number;
  /** Legacy difficulty knob (kept in the data; the AI derives pace from `top`). */
  skill: number;
}

export interface CircuitLevelData {
  name: string;
  track: TrackDef;
  laps: number;
  rivals: readonly Rival[];
  targetTime: number;
  targetPos: number;
  weather: Weather;
  obstacle: Obstacle;
  /** True for generated levels 101+. */
  endless?: boolean;
}

/** A sampled, closed racing line with cumulative distances and curvature. */
export interface Track {
  id: string;
  name: string;
  pts: Vec[];
  seg: number[];
  cum: number[];
  L: number;
  m: number;
  tan: Vec[];
  curv: number[];
  gates: Vec[];
}

export interface Kart {
  x: number;
  y: number;
  /** Heading in radians. */
  h: number;
  /** Speed in world units per second. */
  sp: number;
  steer: number;
  lap: number;
  /** Next gate to pass (0 = the start/finish gate). */
  gate: number;
  idx: number;
  s: number;
  /** Distance from the racing line (grass when > HALF). */
  off: number;
  prog: number;
  fin: boolean;
  finMs: number;
  top: number;
}

export interface Controls {
  up: boolean;
  down: boolean;
  steer: number;
}

export type CheatKey = "turbo" | "grip" | "grass" | "slow" | "ghost" | "auto";
export type Cheats = Record<CheatKey, boolean>;

export const CHEAT_KEYS: readonly CheatKey[] = ["turbo", "grip", "grass", "slow", "ghost", "auto"];

export function emptyCheats(): Cheats {
  return { turbo: false, grip: false, grass: false, slow: false, ghost: false, auto: false };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Wraps an angle to (-PI, PI], the legacy wrapA. */
export function wrapAngle(angle: number): number {
  let a = (angle + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

/** Mulberry32: the seeded RNG used by the legacy endless generator. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates on a copy; the legacy grid shuffle with an injectable RNG. */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a !== undefined && b !== undefined) {
      result[i] = b;
      result[j] = a;
    }
  }
  return result;
}

function at<T>(items: readonly T[], index: number, fallback: T): T {
  if (items.length === 0) return fallback;
  const wrapped = ((index % items.length) + items.length) % items.length;
  return items[wrapped] ?? fallback;
}

const SEGMENTS_PER_POINT = 26;
const ORIGIN: Vec = { x: 0, y: 0 };

function catmullRom(p0: TrackPoint, p1: TrackPoint, p2: TrackPoint, p3: TrackPoint, t: number): Vec {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number): number =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) };
}

function indexAt(cum: readonly number[], distance: number): number {
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((cum[mid] ?? 0) <= distance) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Point on the racing line at arc length `s`, with tangent and normal. */
export function pointAt(
  track: Track,
  s: number,
): { x: number; y: number; tx: number; ty: number; nx: number; ny: number } {
  const wrapped = ((s % track.L) + track.L) % track.L;
  const i = indexAt(track.cum, wrapped);
  const segLength = track.seg[i] ?? 0;
  const t = segLength > 0 ? (wrapped - (track.cum[i] ?? 0)) / segLength : 0;
  const a = track.pts[i] ?? ORIGIN;
  const b = track.pts[(i + 1) % track.m] ?? a;
  const tangent = track.tan[i] ?? { x: 1, y: 0 };
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: tangent.x,
    ty: tangent.y,
    nx: -tangent.y,
    ny: tangent.x,
  };
}

/** Arc-length position -> sample index (legacy T.idxAt). */
export function trackIndexAt(track: Track, s: number): number {
  const wrapped = ((s % track.L) + track.L) % track.L;
  return indexAt(track.cum, wrapped);
}

/**
 * Builds the sampled racing line from control points: Catmull-Rom, reversed
 * to run clockwise, rotated so the start sits at the bottom-middle, then
 * cumulative distances, tangents, curvature and the 10 gates. Ported 1:1.
 */
export function buildTrack(def: TrackDef): Track {
  const control = def.pts;
  const n = control.length;
  const sampled: Vec[] = [];
  for (let i = 0; i < n; i += 1) {
    const origin: TrackPoint = [0, 0];
    const p0 = at(control, i - 1, origin);
    const p1 = at(control, i, origin);
    const p2 = at(control, i + 1, origin);
    const p3 = at(control, i + 2, origin);
    for (let j = 0; j < SEGMENTS_PER_POINT; j += 1) {
      sampled.push(catmullRom(p0, p1, p2, p3, j / SEGMENTS_PER_POINT));
    }
  }
  sampled.reverse();

  let bestIndex = 0;
  let bestDistance = Infinity;
  sampled.forEach((point, index) => {
    const d = (point.x - 440) ** 2 + (point.y - 462) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      bestIndex = index;
    }
  });
  const pts = sampled.slice(bestIndex).concat(sampled.slice(0, bestIndex));
  const m = pts.length;

  const seg: number[] = [];
  const cum: number[] = [0];
  for (let i = 0; i < m; i += 1) {
    const a = pts[i] ?? ORIGIN;
    const b = pts[(i + 1) % m] ?? a;
    seg.push(Math.hypot(b.x - a.x, b.y - a.y));
    if (i > 0) cum.push((cum[i - 1] ?? 0) + (seg[i - 1] ?? 0));
  }
  const L = (cum[m - 1] ?? 0) + (seg[m - 1] ?? 0);

  const tan: Vec[] = [];
  for (let i = 0; i < m; i += 1) {
    const next = pts[(i + 1) % m] ?? ORIGIN;
    const prev = pts[(i - 1 + m) % m] ?? next;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    tan.push({ x: dx / d, y: dy / d });
  }

  const curv: number[] = [];
  for (let i = 0; i < m; i += 1) {
    const nextTan = at(tan, i + 1, { x: 1, y: 0 });
    const prevTan = at(tan, i - 1, { x: 1, y: 0 });
    const da = wrapAngle(Math.atan2(nextTan.y, nextTan.x) - Math.atan2(prevTan.y, prevTan.x));
    const span = (seg[(i - 1 + m) % m] ?? 0) + (seg[i] ?? 0);
    curv.push(Math.abs(da) / (span || 1));
  }

  const track: Track = { id: def.id, name: def.name, pts, seg, cum, L, m, tan, curv, gates: [] };
  for (let gate = 0; gate < GATES; gate += 1) {
    track.gates.push(pointAt(track, (gate * L) / GATES));
  }
  return track;
}

/**
 * Nearest sample around a hint index (legacy ±50 window) with a full scan
 * fallback when the kart is more than 140 units away.
 */
export function nearest(track: Track, x: number, y: number, hint: number): { i: number; d: number; s: number } {
  let best = Infinity;
  let bestIndex = hint;
  for (let offset = -50; offset <= 50; offset += 1) {
    const i = (((hint + offset) % track.m) + track.m) % track.m;
    const p = track.pts[i] ?? ORIGIN;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < best) {
      best = d;
      bestIndex = i;
    }
  }
  if (best > 19600) {
    for (let i = 0; i < track.m; i += 1) {
      const p = track.pts[i] ?? ORIGIN;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < best) {
        best = d;
        bestIndex = i;
      }
    }
  }
  return { i: bestIndex, d: Math.sqrt(best), s: track.cum[bestIndex] ?? 0 };
}

/** Grid karts: shuffled legacy slots (-40, -85, -130 along the line). */
export function makeKarts(track: Track, level: CircuitLevelData, random: () => number): Kart[] {
  const order = shuffle([0, 1, 2], random);
  const tops = [PLAYER_TOP, level.rivals[0]?.top ?? 226, level.rivals[1]?.top ?? 213];
  const slots: readonly (readonly [number, number])[] = [
    [-40, -0.35],
    [-85, 0.35],
    [-130, -0.35],
  ];
  return [0, 1, 2].map((index) => {
    const slot = slots[order[index] ?? index] ?? slots[0] ?? [-40, 0];
    const [s, offset] = slot;
    const point = pointAt(track, s);
    return {
      x: point.x + point.nx * offset * HALF,
      y: point.y + point.ny * offset * HALF,
      h: Math.atan2(point.ty, point.tx),
      sp: 0,
      steer: 0,
      lap: 0,
      gate: 1,
      idx: trackIndexAt(track, s),
      s,
      off: 0,
      prog: s,
      fin: false,
      finMs: 0,
      top: tops[index] ?? PLAYER_TOP,
    };
  });
}

export interface KartStats {
  max: number;
  accel: number;
  brake: number;
  grip: number;
  grassCap: number;
}

/** Human kart stats, including the legacy cheat modifiers. */
export function playerStats(cheats: Cheats): KartStats {
  return {
    max: cheats.turbo ? 330 : PLAYER_TOP,
    accel: cheats.turbo ? 230 : 150,
    brake: 300,
    grip: cheats.grip ? 560 : GRIP,
    grassCap: cheats.grass ? 210 : GRASS_CAP,
  };
}

/**
 * Highest speed the grip limit still allows for the upcoming curvature.
 * `cap` is the kart's top speed for this race.
 */
export function safeSpeed(track: Track, kart: Kart, cap: number): number {
  let maxCurvature = 1e-4;
  for (let s = kart.s + 15; s < kart.s + 60 + kart.sp * 0.55; s += 15) {
    maxCurvature = Math.max(maxCurvature, track.curv[trackIndexAt(track, s)] ?? 0);
  }
  return clamp(Math.sqrt((GRIP * 0.9) / maxCurvature), 95, cap);
}

/**
 * Bot driver: aim ahead on the line, steer away from nearby karts, brake for
 * upcoming corners and rubber-band toward the player. Ported 1:1 (the legacy
 * `online` branch is dropped: this game is local-only).
 */
export function aiControl(track: Track, karts: readonly Kart[], index: number, cheats: Cheats): Controls {
  const kart = karts[index];
  if (!kart) return { up: false, down: false, steer: 0 };
  const aim = pointAt(track, kart.s + 70 + kart.sp * 0.33);
  const tangent = track.tan[kart.idx] ?? { x: 1, y: 0 };
  let shift = Math.sin(kart.s * 0.008 + index * 2.4) * 0.3 * HALF;
  for (const other of karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const forward = dx * Math.cos(kart.h) + dy * Math.sin(kart.h);
    const lateral = -dx * Math.sin(kart.h) + dy * Math.cos(kart.h);
    if (forward > 0 && forward < 70 && Math.abs(lateral) < 26) {
      shift += (lateral > 0 ? -1 : 1) * 0.55 * HALF;
    }
  }
  const ax = aim.x - tangent.y * shift;
  const ay = aim.y + tangent.x * shift;
  const steer = clamp(wrapAngle(Math.atan2(ay - kart.y, ax - kart.x) - kart.h) * 2.5, -1, 1);

  let top = kart.top;
  if (index !== 0) {
    top += clamp(((karts[0]?.prog ?? 0) - kart.prog) / 60, -12, 14);
    if (cheats.slow) top *= 0.72;
  }
  const targetSpeed = safeSpeed(track, kart, top);
  return { up: kart.sp < targetSpeed - 2, down: kart.sp > targetSpeed + 6, steer };
}

export interface RaceStep {
  track: Track;
  laps: number;
  raceMs: number;
  cheats: Cheats;
  humanIndex: number;
}

function applyPhysics(
  step: RaceStep,
  kart: Kart,
  controls: Controls,
  dt: number,
  human: boolean,
): void {
  const stats: KartStats = human
    ? playerStats(step.cheats)
    : { max: kart.top, accel: 110, brake: 260, grip: GRIP, grassCap: GRASS_CAP };

  kart.steer += (controls.steer - kart.steer) * Math.min(1, dt * 12);
  if (controls.up) kart.sp += stats.accel * dt;
  else kart.sp -= COAST * dt;
  if (controls.down) kart.sp -= stats.brake * dt;
  if (kart.sp < 0) kart.sp = 0;

  const cap = kart.off > HALF ? stats.grassCap : stats.max;
  if (kart.sp > cap) kart.sp = Math.max(cap, kart.sp - GRASS_DRAG * dt);

  // Grip limit: turning too hard at speed widens the line instead of spinning.
  let w = kart.steer * STEER_RATE;
  const maxW = stats.grip / Math.max(kart.sp, 50);
  w = clamp(w, -maxW, maxW);
  kart.h += w * dt;
  kart.sp -= Math.abs(w) * kart.sp * 0.06 * dt;

  kart.x = clamp(kart.x + Math.cos(kart.h) * kart.sp * dt, 12, VIEW_W - 12);
  kart.y = clamp(kart.y + Math.sin(kart.h) * kart.sp * dt, 12, VIEW_H - 12);

  const near = nearest(step.track, kart.x, kart.y, kart.idx);
  kart.idx = near.i;
  kart.off = near.d;
  kart.s = near.s;

  const gate = step.track.gates[kart.gate];
  if (gate && (kart.x - gate.x) ** 2 + (kart.y - gate.y) ** 2 < GATE_R * GATE_R) {
    if (kart.gate === 0) {
      kart.lap += 1;
      kart.gate = 1;
      if (kart.lap >= step.laps) {
        kart.fin = true;
        kart.finMs = step.raceMs;
      }
    } else {
      kart.gate = (kart.gate + 1) % GATES;
    }
  }

  // The 220 threshold covers the grid starting behind the line (s ~ -130).
  kart.prog = kart.lap * step.track.L + (kart.s > step.track.L - 220 ? kart.s - step.track.L : kart.s);
}

/** One fixed simulation tick for every kart plus kart-kart collisions. */
export function stepRace(
  step: RaceStep,
  karts: Kart[],
  humanControls: Controls,
  dt: number,
): boolean {
  const controls = karts.map((_kart, index) => {
    if (index === step.humanIndex) {
      return step.cheats.auto ? aiControl(step.track, karts, index, step.cheats) : humanControls;
    }
    return aiControl(step.track, karts, index, step.cheats);
  });

  karts.forEach((kart, index) => {
    if (kart.fin) return;
    applyPhysics(step, kart, controls[index] ?? humanControls, dt, index === step.humanIndex);
  });

  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      if (step.cheats.ghost && (i === step.humanIndex || j === step.humanIndex)) continue;
      const a = karts[i];
      const b = karts[j];
      if (!a || !b) continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 30) {
        const push = (30 - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x += ux * push;
        a.y += uy * push;
        b.x -= ux * push;
        b.y -= uy * push;
        a.sp *= 0.97;
        b.sp *= 0.97;
      }
    }
  }

  return karts.some((kart) => kart.fin);
}

/** Finish order: finishers by time, then everyone else by race progress. */
export function raceOrder(karts: readonly Kart[]): number[] {
  return karts
    .map((_, index) => index)
    .sort((a, b) => {
      const ka = karts[a];
      const kb = karts[b];
      if (!ka || !kb) return 0;
      if (ka.fin && kb.fin) return ka.finMs - kb.finMs;
      if (ka.fin) return -1;
      if (kb.fin) return 1;
      return kb.prog - ka.prog;
    });
}

/** 1-based live position of one kart. */
export function racePosition(karts: readonly Kart[], index: number): number {
  const mine = karts[index]?.prog ?? 0;
  return 1 + karts.reduce((count, kart, i) => count + (i !== index && kart.prog > mine ? 1 : 0), 0);
}

/** Legacy HUD time format: one decimal plus "s". */
export function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds)) return "\u2013";
  return `${seconds.toFixed(1)}s`;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: CircuitLevelData): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!level.track.id.trim()) problems.push("Track id is empty.");
  if (!level.track.name.trim()) problems.push("Track name is empty.");

  const points = level.track.pts;
  if (points.length < 6 || points.length > 64) {
    problems.push(`Track needs 6-64 control points, got ${points.length}.`);
  }
  points.forEach((point, index) => {
    const [x, y] = point;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      problems.push(`Point ${index + 1} is not numeric.`);
    } else if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) {
      problems.push(`Point ${index + 1} (${x},${y}) is outside the ${VIEW_W}x${VIEW_H} world.`);
    }
  });
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (!a || !b) continue;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 4) {
      problems.push(`Points ${i + 1} and ${((i + 1) % points.length) + 1} are too close together.`);
    }
  }

  if (!Number.isInteger(level.laps) || level.laps < 1 || level.laps > 10) {
    problems.push(`Laps ${level.laps} must be an integer between 1 and 10.`);
  }
  if (!Number.isInteger(level.targetPos) || level.targetPos < 1 || level.targetPos > 3) {
    problems.push(`Target position ${level.targetPos} must be 1-3.`);
  }
  if (!Number.isFinite(level.targetTime) || level.targetTime <= 0 || level.targetTime > 9999) {
    problems.push(`Target time ${level.targetTime} is out of range.`);
  }
  if (!WEATHERS.includes(level.weather)) problems.push(`Unknown weather "${String(level.weather)}".`);
  if (!OBSTACLES.includes(level.obstacle)) problems.push(`Unknown obstacle "${String(level.obstacle)}".`);
  if (level.rivals.length < 1 || level.rivals.length > 3) {
    problems.push(`Expected 1-3 rivals, got ${level.rivals.length}.`);
  }
  level.rivals.forEach((rival, index) => {
    if (!rival.name.trim()) problems.push(`Rival ${index + 1} has no name.`);
    if (!Number.isFinite(rival.top) || rival.top < 100 || rival.top > 400) {
      problems.push(`Rival ${index + 1} top speed ${rival.top} is out of range.`);
    }
    if (!Number.isFinite(rival.skill) || rival.skill < 0 || rival.skill > 1) {
      problems.push(`Rival ${index + 1} skill ${rival.skill} must be 0-1.`);
    }
  });

  if (problems.length > 0) return problems;

  const track = buildTrack(level.track);
  if (!Number.isFinite(track.L) || track.L < 800 || track.L > 12000) {
    problems.push(`Track length ${Math.round(track.L)} is out of range.`);
  }
  if (track.seg.some((segment) => !Number.isFinite(segment) || segment <= 0)) {
    problems.push("Track has a zero-length segment.");
  }
  for (let gate = 0; gate < track.gates.length; gate += 1) {
    const a = track.gates[gate];
    const b = track.gates[(gate + 1) % track.gates.length];
    if (a && b && Math.hypot(a.x - b.x, a.y - b.y) < 12) {
      problems.push(`Gates ${gate + 1} and ${((gate + 1) % track.gates.length) + 1} overlap.`);
    }
  }
  return problems;
}

/**
 * A level is solvable when the geometry is valid and the target time is not
 * below the physical minimum (track length x laps at the player's top speed).
 * A race is skill based, so this is the conservative guarantee that the target
 * can be reached at all.
 */
export function isLevelSolvable(level: CircuitLevelData): boolean {
  if (levelProblems(level).length > 0) return false;
  const track = buildTrack(level.track);
  const minimum = (track.L * level.laps) / PLAYER_TOP;
  return level.targetTime >= minimum + 2;
}
