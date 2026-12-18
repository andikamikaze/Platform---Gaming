/*
 * Pure Rally Racer rules, track generation, car physics and bot AI, ported
 * from Gaming/rally-racer.js. No Phaser, no DOM: shared by the play session,
 * the campaign validator and the unit tests.
 *
 * The legacy game builds a closed rally circuit from a seed string, paints
 * surfaces (asphalt, gravel, dirt, snow), simulates a top-down car with grip,
 * nitro and damage, and validates every track by driving a bot one lap.
 */

export const TAU = Math.PI * 2;
/** Centreline sample spacing in world units (legacy S). */
export const SAMPLE_SPACING = 24;
/** Full track width in world units (legacy TW). */
export const TRACK_WIDTH = 130;
/** Minimum corner radius a generated track must keep (legacy MINR). */
export const MIN_RADIUS = 300;
/** Legacy fixed simulation step. */
export const FIXED_DT = 1 / 60;
export const CAMPAIGN_LEVELS = 100;
/** Car top speed before surface/damage modifiers (legacy 430). */
export const TOP_SPEED = 430;

export type Point = [number, number];

export type SurfaceId = "asphalt" | "gravel" | "dirt" | "mud" | "snow" | "grass";
export type SurfaceMode = "mixed" | "single" | "asphalt" | "gravel" | "dirt" | "mud" | "snow";

/** Track layout archetype: shapes how the circuit generator bends the loop. */
export type RallyStyle = "circuit" | "sprint" | "winding" | "technical";
/** Scenery theme: drives field colours and roadside decoration. */
export type RallyTheme = "fields" | "forest" | "highway" | "mountain" | "desert" | "village";

export const RALLY_STYLES: readonly RallyStyle[] = ["circuit", "sprint", "winding", "technical"];
export const RALLY_THEMES: readonly RallyTheme[] = [
  "fields",
  "forest",
  "highway",
  "mountain",
  "desert",
  "village",
];

export interface SurfaceSpec {
  name: string;
  color: string;
  grip: number;
  speed: number;
}

export const SURFACES: Record<SurfaceId, SurfaceSpec> = {
  asphalt: { name: "Asphalt", color: "#5d636b", grip: 1, speed: 1 },
  gravel: { name: "Gravel", color: "#a8a49b", grip: 0.62, speed: 0.93 },
  dirt: { name: "Dirt", color: "#a8805a", grip: 0.72, speed: 0.95 },
  mud: { name: "Mud", color: "#6b5636", grip: 0.34, speed: 0.82 },
  snow: { name: "Snow", color: "#e8eef3", grip: 0.42, speed: 0.88 },
  grass: { name: "Grass", color: "#5f7a44", grip: 0.5, speed: 0.55 },
};

export const SURFACE_MODES: readonly SurfaceMode[] = [
  "mixed",
  "single",
  "asphalt",
  "gravel",
  "dirt",
  "mud",
  "snow",
];

/** One campaign tuning entry; 101+ entries are generated. */
export interface RallyLevelData {
  id: number;
  name: string;
  seed: string;
  surface: SurfaceMode;
  /** Loop shape archetype (default circuit). */
  style?: RallyStyle;
  /** Scenery theme (default fields). */
  theme?: RallyTheme;
  laps: number;
  /** Target time = par (bot lap) x pace. */
  pace: number;
  rivals: number;
  skill: number;
  damage: boolean;
  notes: boolean;
  endless?: boolean;
}

export interface RallyCheats {
  nitro: boolean;
  nodmg: boolean;
  grip: boolean;
  speed: boolean;
  slow: boolean;
  assist: boolean;
}

export type RallyCheatKey = keyof RallyCheats;
export const CHEAT_KEYS: readonly RallyCheatKey[] = [
  "nitro",
  "nodmg",
  "grip",
  "speed",
  "slow",
  "assist",
];

export function emptyCheats(): RallyCheats {
  return { nitro: false, nodmg: false, grip: false, speed: false, slow: false, assist: false };
}

export function anyCheat(cheats: RallyCheats): boolean {
  return CHEAT_KEYS.some((key) => cheats[key]);
}

export interface RallyInput {
  steer: number;
  gas: boolean;
  brake: boolean;
  nitro: boolean;
  hand: boolean;
}

export function idleInput(): RallyInput {
  return { steer: 0, gas: false, brake: false, nitro: false, hand: false };
}

export interface PaceNote {
  i: number;
  txt: string;
}

/** A sampled, closed rally circuit with surfaces and pace notes. */
export interface RallyTrack {
  seed: string;
  style: RallyStyle;
  theme: RallyTheme;
  pts: Point[];
  N: number;
  /** Heading of the segment starting at each sample. */
  ang: number[];
  /** Approximate corner radius at each sample. */
  R: number[];
  surf: SurfaceId[];
  /** Checkpoint sample indexes (8 sectors). */
  cp: number[];
  notes: PaceNote[];
  /** Bot lap time used as the target baseline; null until validated. */
  par: number | null;
  bg: string;
  run: string;
  bounds: [number, number, number, number];
}

export interface RallyCar {
  name: string;
  color: string;
  human: number | null;
  x: number;
  y: number;
  a: number;
  vx: number;
  vy: number;
  vf: number;
  vl: number;
  idx: number;
  lastIdx: number;
  dist: number;
  prog: number;
  maxProg: number;
  lap: number;
  nextCp: number;
  lapStart: number;
  lapTimes: number[];
  finished: boolean;
  finishTime: number | null;
  nitro: number;
  nitroOn: boolean;
  dmg: number;
  bias: number;
  skill: number;
  lane: number;
  phase: number;
  sid: SurfaceId;
  skid: boolean;
  slot: number;
  wrong: boolean;
  remote: boolean;
  boost: number;
  pos: number;
  flash: { t: string; u: number } | null;
  /** Nearest point on the racing line (set by project). */
  qx: number;
  qy: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Wraps an angle to (-PI, PI], the legacy wrapA. */
export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

/** FNV-1a string hash used to seed the track RNG. */
export function hashString(text: string): number {
  let hash = 2166136261;
  for (const char of String(text)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Mulberry32: the seeded RNG used by the legacy track generator. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(ctrl: readonly Point[], steps: number): Point[] {
  const count = ctrl.length;
  const out: Point[] = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = ctrl[(i + count - 1) % count] ?? [0, 0];
    const p1 = ctrl[i] ?? [0, 0];
    const p2 = ctrl[(i + 1) % count] ?? [0, 0];
    const p3 = ctrl[(i + 2) % count] ?? [0, 0];
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

function resample(data: readonly Point[], step: number): Point[] {
  const n = data.length;
  if (n < 2) return data.map((point) => [point[0], point[1]] as Point);
  const cum: number[] = [0];
  for (let i = 1; i <= n; i += 1) {
    const a = data[i - 1] ?? [0, 0];
    const b = data[i % n] ?? a;
    cum.push((cum[i - 1] ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[n] ?? 0;
  const count = Math.max(3, Math.round(length / step));
  const out: Point[] = [];
  let j = 0;
  for (let k = 0; k < count; k += 1) {
    const s = (k * length) / count;
    while (j < n - 1 && (cum[j + 1] ?? 0) < s) j += 1;
    const a = data[j] ?? [0, 0];
    const b = data[(j + 1) % n] ?? a;
    const span = (cum[j + 1] ?? 0) - (cum[j] ?? 0);
    const t = (s - (cum[j] ?? 0)) / (span || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

function sampleRadii(points: readonly Point[]): number[] {
  const n = points.length;
  const radii: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = points[(i + n - 3) % n] ?? [0, 0];
    const b = points[i] ?? [0, 0];
    const c = points[(i + 3) % n] ?? [0, 0];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const cross = Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
    radii.push(cross < 1e-6 ? 1e6 : (ab * bc * ca) / (2 * cross));
  }
  return radii;
}

function isStarShaped(points: readonly Point[]): boolean {
  let sum = 0;
  const last = points[points.length - 1] ?? [0, 0];
  let prev = Math.atan2(last[1], last[0]);
  for (const point of points) {
    const angle = Math.atan2(point[1], point[0]);
    const delta = wrapAngle(angle - prev);
    if (Math.abs(sum) > 0 && delta * sum < 0) return false;
    sum += delta;
    prev = angle;
  }
  return Math.abs(Math.abs(sum) - TAU) < 0.5;
}

/**
 * Shape knobs per style. Circuit is exactly the legacy profile, so stage
 * geometry for the existing 100 levels does not change.
 */
interface StyleProfile {
  countMin: number;
  countSpread: number;
  variationStart: number;
  variationFloor: number;
  radiusX: number;
  radiusY: number;
  smoothing: number;
  attempts: number;
}

const STYLE_PROFILES: Record<RallyStyle, StyleProfile> = {
  circuit: {
    countMin: 9,
    countSpread: 5,
    variationStart: 0.5,
    variationFloor: 0.06,
    radiusX: 1900,
    radiusY: 1500,
    smoothing: 2,
    attempts: 16,
  },
  /* Few control points on a stretched loop: long flat straights. */
  sprint: {
    countMin: 6,
    countSpread: 3,
    variationStart: 0.24,
    variationFloor: 0.04,
    radiusX: 3400,
    radiusY: 1280,
    smoothing: 2,
    attempts: 16,
  },
  /* Many control points and little smoothing: a serpentine, berliku-liku. */
  winding: {
    countMin: 13,
    countSpread: 5,
    variationStart: 0.52,
    variationFloor: 0.06,
    radiusX: 1750,
    radiusY: 1450,
    smoothing: 1,
    attempts: 24,
  },
  /* Between the two: frequent direction changes without losing the flow. */
  technical: {
    countMin: 10,
    countSpread: 5,
    variationStart: 0.44,
    variationFloor: 0.05,
    radiusX: 1800,
    radiusY: 1500,
    smoothing: 1,
    attempts: 20,
  },
};

/** Surface pool per theme: mud favours the wet forest, asphalt the highway. */
const THEME_SURFACES: Record<RallyTheme, readonly SurfaceId[]> = {
  fields: ["asphalt", "gravel", "dirt", "snow"],
  forest: ["dirt", "gravel", "mud", "asphalt"],
  highway: ["asphalt", "asphalt", "gravel", "dirt"],
  mountain: ["gravel", "dirt", "snow", "asphalt"],
  desert: ["dirt", "dirt", "gravel", "asphalt"],
  village: ["asphalt", "asphalt", "dirt", "gravel"],
};

export interface TrackOptions {
  style?: RallyStyle;
  theme?: RallyTheme;
}

/**
 * Builds a rally circuit from a seed string. Retries with less variation
 * until the loop is star-shaped and every corner is wider than MIN_RADIUS;
 * falls back to a smooth ellipse. Ported 1:1 from the legacy generator; the
 * optional style and theme only reshape the same algorithm.
 */
export function buildTrack(seed: string, surfaceMode: SurfaceMode, options: TrackOptions = {}): RallyTrack {
  const style = options.style ?? "circuit";
  const theme = options.theme ?? "fields";
  const profile = STYLE_PROFILES[style] ?? STYLE_PROFILES.circuit;
  const random = mulberry32(hashString(seed));
  let points: Point[] | null = null;
  let radiusList: number[] | null = null;

  for (let attempt = 0; attempt < profile.attempts && !points; attempt += 1) {
    const count = profile.countMin + Math.floor(random() * profile.countSpread);
    const variation = Math.max(profile.variationFloor, profile.variationStart - attempt * 0.035);
    let radii: number[] = [];
    const angles: number[] = [];
    for (let k = 0; k < count; k += 1) {
      angles.push((TAU * k) / count + (random() - 0.5) * ((TAU / count) * 0.5));
      radii.push(1 - variation * random());
    }
    for (let pass = 0; pass < profile.smoothing + Math.floor(attempt / 2); pass += 1) {
      radii = radii.map(
        (radius, i) =>
          ((radii[(i + count - 1) % count] ?? radius) + 2 * radius + (radii[(i + 1) % count] ?? radius)) / 4,
      );
    }
    const ctrl: Point[] = angles.map((angle, i) => [
      Math.cos(angle) * (radii[i] ?? 1) * profile.radiusX,
      Math.sin(angle) * (radii[i] ?? 1) * profile.radiusY,
    ]);
    const sampled = resample(catmullRom(ctrl, 20), SAMPLE_SPACING);
    const sampledRadii = sampleRadii(sampled);
    if (Math.min(...sampledRadii) >= MIN_RADIUS && isStarShaped(sampled)) {
      points = sampled;
      radiusList = sampledRadii;
    }
  }

  if (!points) {
    const ellipse: Point[] = [];
    for (let i = 0; i < 160; i += 1) {
      ellipse.push([Math.cos((TAU * i) / 160) * 1700, Math.sin((TAU * i) / 160) * 1200]);
    }
    points = resample(ellipse, SAMPLE_SPACING);
    radiusList = sampleRadii(points);
  }

  const N = points.length;
  const ang: number[] = [];
  for (let i = 0; i < N; i += 1) {
    const p = points[i] ?? [0, 0];
    const q = points[(i + 1) % N] ?? p;
    ang.push(Math.atan2(q[1] - p[1], q[0] - p[0]));
  }

  const surf: SurfaceId[] = new Array(N).fill("asphalt");
  const ids: SurfaceId[] = ["asphalt", "gravel", "dirt", "snow", "mud"];
  const themeIds = THEME_SURFACES[theme] ?? ids;
  if (surfaceMode === "mixed") {
    let i = 0;
    let last = "";
    while (i < N) {
      const length = 30 + Math.floor(random() * 50);
      let next: SurfaceId;
      do {
        next = themeIds[Math.floor(random() * themeIds.length)] ?? "asphalt";
      } while (next === last);
      for (let k = 0; k < length && i < N; k += 1, i += 1) surf[i] = next;
      last = next;
    }
    for (let i = 0; i < 10 && i < N; i += 1) surf[i] = "asphalt";
    for (let i = 0; i < 10 && i < N; i += 1) surf[N - 1 - i] = "asphalt";
  } else if (surfaceMode === "single") {
    surf.fill(ids[Math.floor(random() * ids.length)] ?? "asphalt");
  } else {
    surf.fill(surfaceMode);
  }

  const checkpointCount = 8;
  const cp: number[] = [];
  for (let k = 1; k < checkpointCount; k += 1) cp.push(Math.round((k * N) / checkpointCount));

  const curvature = ang.map((a, i) => wrapAngle((ang[(i + 1) % N] ?? a) - a) / SAMPLE_SPACING);
  const smoothed = curvature.map((_, i) => {
    let sum = 0;
    for (let d = -2; d <= 2; d += 1) sum += curvature[(i + d + N) % N] ?? 0;
    return sum / 5;
  });

  const notes: PaceNote[] = [];
  let i = 0;
  while (i < N) {
    const value = smoothed[i] ?? 0;
    if (Math.abs(value) > 1 / 1000) {
      const sign = Math.sign(value);
      let j = i;
      let minRadius = 1e9;
      while (j < N && Math.sign(smoothed[j] ?? 0) === sign && Math.abs(smoothed[j] ?? 0) > 1 / 1000) {
        minRadius = Math.min(minRadius, 1 / Math.abs(smoothed[j] ?? 1));
        j += 1;
      }
      if (j - i >= 3) {
        const severity =
          minRadius < 340 ? 1 : minRadius < 420 ? 2 : minRadius < 520 ? 3 : minRadius < 680 ? 4 : minRadius < 900 ? 5 : 6;
        const length = j - i;
        const size = length < 8 ? " short" : length > 18 ? " long" : "";
        const caution = severity <= 2 ? " caution" : "";
        notes.push({
          i,
          txt: `${sign > 0 ? "\u25b6 Right" : "\u25c0 Left"} ${severity}${size}${caution}`,
        });
      }
      i = j;
    } else {
      i += 1;
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point[0]);
    maxX = Math.max(maxX, point[0]);
    minY = Math.min(minY, point[1]);
    maxY = Math.max(maxY, point[1]);
  }

  const snowTrack = surf[Math.floor(N / 2)] === "snow" && (surfaceMode === "single" || surfaceMode === "snow");
  return {
    seed,
    style,
    theme,
    pts: points,
    N,
    ang,
    R: radiusList ?? sampleRadii(points),
    surf,
    cp,
    notes,
    par: null,
    bg: snowTrack ? "#f1f5f8" : "#e4ebdd",
    run: snowTrack ? "#e3eaf0" : "#d6e2cd",
    bounds: [minX, minY, maxX, maxY],
  };
}

/** Point on the centreline at sample position `u` (wraps around). */
export function pointAt(track: RallyTrack, u: number): Point {
  const N = track.N;
  const wrapped = ((u % N) + N) % N;
  const i = Math.floor(wrapped);
  const f = wrapped - i;
  const a = track.pts[i] ?? [0, 0];
  const b = track.pts[(i + 1) % N] ?? a;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

/** Nearest point on the track for a car, searching around its last index. */
export function project(track: RallyTrack, car: RallyCar, fresh: boolean): void {
  const N = track.N;
  const pts = track.pts;
  let bestIndex = 0;
  let bestDist = Infinity;
  let bestT = 0;
  const base = Math.floor(car.idx);
  const from = fresh ? 0 : -6;
  const to = fresh ? N - 1 : 18;
  for (let k = from; k <= to; k += 1) {
    const j = (((fresh ? k : base + k) % N) + N) % N;
    const a = pts[j] ?? [0, 0];
    const b = pts[(j + 1) % N] ?? a;
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const t = clamp(((car.x - a[0]) * ex + (car.y - a[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1);
    const qx = a[0] + ex * t;
    const qy = a[1] + ey * t;
    const d2 = (car.x - qx) ** 2 + (car.y - qy) ** 2;
    if (d2 < bestDist) {
      bestDist = d2;
      bestIndex = j;
      bestT = t;
    }
  }
  const a = pts[bestIndex] ?? [0, 0];
  const b = pts[(bestIndex + 1) % N] ?? a;
  car.idx = bestIndex + bestT;
  car.dist = Math.sqrt(bestDist);
  car.qx = a[0] + (b[0] - a[0]) * bestT;
  car.qy = a[1] + (b[1] - a[1]) * bestT;
}

export interface CarOptions {
  name: string;
  color: string;
  human?: number | null;
  skill?: number;
  lane?: number;
  bias?: number;
  phase?: number;
  slot?: number;
  random?: () => number;
}

/** Creates a car on the starting grid (legacy makeCar). */
export function makeCar(track: RallyTrack, options: CarOptions): RallyCar {
  const random = options.random ?? Math.random;
  const car: RallyCar = {
    name: options.name,
    color: options.color,
    human: options.human ?? null,
    x: 0,
    y: 0,
    a: 0,
    vx: 0,
    vy: 0,
    vf: 0,
    vl: 0,
    idx: 0,
    lastIdx: 0,
    dist: 0,
    prog: 0,
    maxProg: 0,
    lap: 0,
    nextCp: 0,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: null,
    nitro: 100,
    nitroOn: false,
    dmg: 0,
    bias: options.bias ?? (random() < 0.5 ? -1 : 1),
    skill: options.skill || 1,
    lane: options.lane || 0,
    phase: options.phase ?? random() * 6,
    sid: "asphalt",
    skid: false,
    slot: options.slot || 0,
    wrong: false,
    remote: false,
    boost: 0,
    pos: 1,
    flash: null,
    qx: 0,
    qy: 0,
  };
  placeGrid(track, car, car.slot);
  return car;
}

export function placeGrid(track: RallyTrack, car: RallyCar, slot: number): void {
  const distance = 40 + Math.floor(slot / 2) * 48;
  const lateral = (slot % 2 ? 1 : -1) * TRACK_WIDTH * 0.2;
  const u = track.N - distance / SAMPLE_SPACING;
  const point = pointAt(track, u);
  const angle = track.ang[Math.floor(u) % track.N] ?? 0;
  car.x = point[0] - Math.sin(angle) * lateral;
  car.y = point[1] + Math.cos(angle) * lateral;
  car.a = angle;
  car.vx = 0;
  car.vy = 0;
  project(track, car, true);
  car.lastIdx = car.idx;
  car.prog = -distance / SAMPLE_SPACING;
  car.maxProg = car.prog;
}

export interface StepOptions {
  dmg?: boolean;
  cheat?: RallyCheats | null;
}

/** One physics tick for a car (legacy stepCar). */
export function stepCar(track: RallyTrack, car: RallyCar, input: RallyInput, dt: number, options: StepOptions = {}): void {
  const cheat = options.cheat ?? null;
  const vf0 = car.vx * Math.cos(car.a) + car.vy * Math.sin(car.a);
  const off = car.dist > TRACK_WIDTH / 2;
  const surfaceId = track.surf[Math.floor(car.idx) % track.N] ?? "asphalt";
  const surface = off ? SURFACES.grass : SURFACES[surfaceId];
  car.sid = off ? "grass" : surfaceId;

  let grip = surface.grip;
  if (cheat?.grip) grip = Math.max(grip, 1);
  const damageFactor = cheat?.nodmg ? 1 : 1 - (car.dmg / 100) * 0.45;
  const boost = 1 + car.boost;
  car.nitroOn = Boolean(input.nitro) && (car.nitro > 0 || Boolean(cheat?.nitro)) && vf0 > 30;
  const maxSpeed =
    TOP_SPEED * surface.speed * damageFactor * boost * (car.nitroOn ? 1.28 : 1) * (cheat?.speed ? 1.3 : 1);

  let steer = input.steer;
  if (options.dmg && !cheat?.nodmg && car.dmg > 45) {
    steer += (car.bias * (car.dmg - 45)) / 55 * 0.25;
  }

  const speed = Math.abs(vf0);
  const sign = vf0 >= 0 ? 1 : -1;
  const steerRate =
    2.7 *
    clamp(speed / 90, 0, 1) *
    (1 - 0.4 * clamp(speed / TOP_SPEED, 0, 1)) *
    (input.hand ? 1.4 : 1) *
    (0.55 + 0.45 * grip);
  car.a += clamp(steer, -1, 1) * steerRate * sign * dt;

  const fx = Math.cos(car.a);
  const fy = Math.sin(car.a);
  const rx = -fy;
  const ry = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * rx + car.vy * ry;

  const accel =
    360 * (car.nitroOn ? 1.8 : 1) * damageFactor * boost * (cheat?.speed ? 1.3 : 1) * (0.6 + 0.4 * grip);
  if (input.gas && vf < maxSpeed) vf += accel * dt * clamp(1 - vf / maxSpeed + 0.08, 0, 1);
  if (input.brake) {
    if (vf > 8) vf -= 720 * dt * (0.5 + 0.5 * grip);
    else vf = Math.max(vf - 230 * dt, -120);
  }
  if (!input.gas && !input.brake) vf -= vf * 0.5 * dt;
  if (vf > maxSpeed) vf -= (vf - maxSpeed) * 2.2 * dt;
  if (off) vf -= vf * 1.1 * dt;
  if (input.hand) vf -= vf * 0.6 * dt;
  vl *= Math.exp(-9 * grip * (input.hand ? 0.16 : 1) * dt);

  car.vx = fx * vf + rx * vl;
  car.vy = fy * vf + ry * vl;
  car.vf = vf;
  car.vl = vl;
  if (car.nitroOn && !cheat?.nitro) car.nitro = Math.max(0, car.nitro - 30 * dt);
  else if (!input.nitro) car.nitro = Math.min(100, car.nitro + 7 * dt);

  car.skid = Math.abs(vl) > 70 && !off;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  project(track, car, false);

  const limit = TRACK_WIDTH / 2 + 50;
  if (car.dist > limit) {
    const nx = (car.x - car.qx) / car.dist;
    const ny = (car.y - car.qy) / car.dist;
    car.x = car.qx + nx * limit;
    car.y = car.qy + ny * limit;
    car.dist = limit;
    const inward = car.vx * nx + car.vy * ny;
    if (inward > 0) {
      car.vx -= inward * 1.6 * nx;
      car.vy -= inward * 1.6 * ny;
      if (options.dmg && !cheat?.nodmg && inward > 110) {
        car.dmg = Math.min(100, car.dmg + (inward - 100) * 0.06);
      }
    }
  }
}

/** Bot driver: aims ahead on the line, avoids cars and brakes for corners. */
export function aiInput(
  track: RallyTrack,
  car: RallyCar,
  cars: readonly RallyCar[],
  time: number,
  slowFactor: number,
): RallyInput {
  const N = track.N;
  const pts = track.pts;
  const speed = Math.hypot(car.vx, car.vy);
  const i0 = Math.floor(car.idx);
  const target = (i0 + 4 + Math.floor(speed / 55)) % N;
  const heading = track.ang[target] ?? 0;
  const lane = (car.lane + Math.sin(time * 0.4 + car.phase) * 0.12) * TRACK_WIDTH * 0.5;
  const anchor = pts[target] ?? [0, 0];
  const tx = anchor[0] - Math.sin(heading) * lane;
  const ty = anchor[1] + Math.cos(heading) * lane;

  let steer = clamp(wrapAngle(Math.atan2(ty - car.y, tx - car.x) - car.a) * 2.4, -1, 1);
  let brake = false;
  const fx = Math.cos(car.a);
  const fy = Math.sin(car.a);
  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * fx + dy * fy;
    const side = -dx * fy + dy * fx;
    if (ahead > 0 && ahead < 95 && Math.abs(side) < 34) {
      steer += (side > 0 ? -1 : 1) * 0.7;
      if (ahead < 55 && car.vf > other.vf + 30) brake = true;
    }
  }

  const surface = SURFACES[track.surf[i0 % N] ?? "asphalt"];
  const skill = car.skill * slowFactor;
  let maxSpeed = TOP_SPEED * skill * surface.speed;
  for (let k = 1; k <= 14; k += 1) {
    const cornerSpeed = Math.sqrt(TOP_SPEED * (track.R[(i0 + k) % N] ?? MIN_RADIUS) * surface.grip) * (0.9 + 0.1 * skill);
    maxSpeed = Math.min(maxSpeed, Math.sqrt(cornerSpeed * cornerSpeed + 2 * 420 * k * SAMPLE_SPACING));
  }
  return {
    steer,
    gas: car.vf < maxSpeed,
    brake: brake || car.vf > maxSpeed + 30,
    nitro: false,
    hand: false,
  };
}

export type ProgressEvent = "cp" | "lap" | "finish";

/** Checkpoint/lap bookkeeping (legacy progress). */
export function progress(track: RallyTrack, car: RallyCar, time: number, laps: number): ProgressEvent | null {
  const N = track.N;
  let delta = car.idx - car.lastIdx;
  if (delta > N / 2) delta -= N;
  else if (delta < -N / 2) delta += N;
  if (Math.abs(delta) < 40) car.prog += delta;
  car.lastIdx = car.idx;
  car.wrong = car.prog < car.maxProg - 14;
  if (car.prog > car.maxProg) car.maxProg = car.prog;
  if (car.finished) return null;

  if (car.nextCp < track.cp.length) {
    if (car.prog >= car.lap * N + (track.cp[car.nextCp] ?? 0) && car.dist < TRACK_WIDTH * 1.3) {
      car.nextCp += 1;
      return "cp";
    }
  } else if (car.prog >= (car.lap + 1) * N) {
    car.lapTimes.push(time - car.lapStart);
    car.lapStart = time;
    car.lap += 1;
    car.nextCp = 0;
    if (car.lap >= laps) {
      car.finished = true;
      car.finishTime = time;
      return "finish";
    }
    return "lap";
  }
  return null;
}

function rankScore(car: RallyCar): number {
  return car.finished ? 1e9 - (car.finishTime ?? 0) : car.prog;
}

/** Cars sorted best-first (finishers by time, then by progress). */
export function rankCars(cars: readonly RallyCar[]): RallyCar[] {
  return [...cars].sort((a, b) => rankScore(b) - rankScore(a));
}

/** Car-car collisions with optional damage (legacy collide). */
export function collideCars(cars: RallyCar[], damage: boolean, cheats: RallyCheats): void {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      if (!a || !b || a.remote || b.remote) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 0 || distance >= 30) continue;
      const nx = dx / distance;
      const ny = dy / distance;
      const overlap = (30 - distance) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relative < 0) {
        const impulse = (-1.4 * relative) / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
        if (damage && -relative > 80) {
          const amount = (-relative - 80) * 0.05;
          if (a.human !== null && !cheats.nodmg) a.dmg = Math.min(100, a.dmg + amount);
          if (b.human !== null && !cheats.nodmg) b.dmg = Math.min(100, b.dmg + amount);
        }
      }
    }
  }
}

/** Legacy race timer format: "m:ss.ss", or the empty marker. */
export function formatTime(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "--:--.--";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest < 10 ? "0" : ""}${rest.toFixed(2)}`;
}

export interface GhostPose {
  x: number;
  y: number;
  a: number;
}

/** Interpolates a recorded ghost (20 frames per second kept as x,y,angle). */
export function ghostAt(frames: readonly number[], time: number): GhostPose | null {
  const count = Math.floor(frames.length / 3);
  if (count === 0) return null;
  let f = time * 20;
  let i = Math.floor(f);
  if (i >= count - 1) {
    i = count - 1;
    f = i;
  }
  const k = f - i;
  const j = Math.min(i + 1, count - 1);
  const a0 = (frames[i * 3 + 2] ?? 0) / 100;
  const a1 = (frames[j * 3 + 2] ?? 0) / 100;
  return {
    x: (frames[i * 3] ?? 0) + ((frames[j * 3] ?? 0) - (frames[i * 3] ?? 0)) * k,
    y: (frames[i * 3 + 1] ?? 0) + ((frames[j * 3 + 1] ?? 0) - (frames[i * 3 + 1] ?? 0)) * k,
    a: a0 + wrapAngle(a1 - a0) * k,
  };
}

/** Campaign target time: par (bot lap) x pace. */
export function levelTarget(level: RallyLevelData, par: number): number {
  return Math.round(par * level.pace * 100) / 100;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: RallyLevelData): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!level.seed.trim()) problems.push("Level seed is empty.");
  if (!SURFACE_MODES.includes(level.surface)) problems.push(`Unknown surface "${String(level.surface)}".`);
  if (level.style !== undefined && !RALLY_STYLES.includes(level.style)) {
    problems.push(`Unknown style "${String(level.style)}".`);
  }
  if (level.theme !== undefined && !RALLY_THEMES.includes(level.theme)) {
    problems.push(`Unknown theme "${String(level.theme)}".`);
  }
  if (!Number.isInteger(level.laps) || level.laps < 1 || level.laps > 5) {
    problems.push(`Laps ${level.laps} must be an integer between 1 and 5.`);
  }
  if (!Number.isFinite(level.pace) || level.pace < 1 || level.pace > 2) {
    problems.push(`Pace ${level.pace} must be between 1 and 2.`);
  }
  if (!Number.isInteger(level.rivals) || level.rivals < 0 || level.rivals > 5) {
    problems.push(`Rivals ${level.rivals} must be an integer between 0 and 5.`);
  }
  if (!Number.isFinite(level.skill) || level.skill < 0 || level.skill > 1) {
    problems.push(`Bot skill ${level.skill} must be between 0 and 1.`);
  }
  return problems;
}

const trackCache = new Map<string, RallyTrack>();

function validateTrack(track: RallyTrack): number | null {
  const car = makeCar(track, { name: "val", color: "", slot: 0, skill: 0.95, phase: 0, bias: 1 });
  const dt = FIXED_DT;
  for (let time = 0; time < 160; time += dt) {
    stepCar(track, car, aiInput(track, car, [car], time, 1), dt, {});
    progress(track, car, time, 1);
    if (car.finished) return car.finishTime;
  }
  return null;
}

/**
 * Deterministic "drivable track" factory: retries nearby seeds until a bot
 * drives one clean lap, then keeps the bot lap time as par. The legacy
 * fallback uses a smooth ellipse, which is always drivable.
 */
export function makeSolvable(seed: string, surfaceMode: SurfaceMode, options: TrackOptions = {}): RallyTrack {
  const style = options.style ?? "circuit";
  const theme = options.theme ?? "fields";
  const key = `${seed}|${surfaceMode}|${style}|${theme}`;
  const cached = trackCache.get(key);
  if (cached) return cached;

  let result: RallyTrack | null = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = buildTrack(attempt ? `${seed}~${attempt}` : seed, surfaceMode, { style, theme });
    const par = validateTrack(candidate);
    if (par) {
      candidate.par = par;
      result = candidate;
      break;
    }
  }
  if (!result) {
    const fallback = buildTrack(seed, surfaceMode, { style, theme });
    fallback.par = validateTrack(fallback) ?? 60;
    result = fallback;
  }
  trackCache.set(key, result);
  return result;
}

/**
 * A level is solvable when its data is valid and the bot can finish the
 * generated track. The target (par x pace, pace >= 1) is never faster than par.
 */
export function isLevelSolvable(level: RallyLevelData): boolean {
  if (levelProblems(level).length > 0) return false;
  const track = makeSolvable(level.seed, level.surface, { style: level.style, theme: level.theme });
  if (track.par === null || !Number.isFinite(track.par) || track.par <= 0) return false;
  // The target is rounded to centiseconds, so allow half a cent of slack.
  return levelTarget(level, track.par) >= track.par - 0.01;
}

/** Deterministic sub-seed for bot variety (never Math.random in level setup). */
export function carSeed(trackSeed: string, levelIndex: number, mode: string): number {
  return hashString(`${trackSeed}|${levelIndex}|${mode}`);
}
