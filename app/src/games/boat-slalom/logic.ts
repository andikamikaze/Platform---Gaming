/*
 * Pure Boat Slalom rules, course generation and autopilot, ported 1:1 from
 * Gaming/boat-slalom.js. No Phaser, no DOM: shared by the play session, the
 * campaign validator and the unit tests.
 *
 * The boat always sits at the bottom of the view; the river scrolls past it.
 * A run is judged gate by gate: passing between the buoys is clean, touching a
 * buoy adds 1s, missing a gate adds 3s, hitting a patrol boat adds 2s and
 * clipping a floating log adds 1s. Lowest total time (time + penalties) wins.
 */

export const VIEW_W = 460;
export const VIEW_H = 640;
export const BOAT_Y = 520;
export const BOAT_HALF = 18;
export const BUOY_R = 14;
export const BASE_SPEED = 120;
export const FIXED_DT = 1 / 60;
export const TRAIL_LEN = 300;
export const DEFAULT_GATES = 12;

export const MISS_PENALTY = 3;
export const BUOY_PENALTY = 1;
export const PATROL_PENALTY = 2;

/** Half-width of the river and the spacing of the centreline samples. */
export const HALF_W = 130;
export const SEG = 200;
export const Z0 = -400;
export const START_X = VIEW_W / 2;

export const CAMPAIGN_LEVELS = 100;

export type RandomFn = () => number;
export type PathSample = [number, number, number];

export interface RivalSpec {
  name: string;
  skill: number;
}

/** One legacy campaign tuning entry (or a generated endless entry). */
export interface BoatSlalomLevel {
  id: number;
  name: string;
  seed: number;
  gateCount: number;
  gapMin: number;
  gapMax: number;
  patrolCount: number;
  patrolAmp: number;
  patrolOm: number;
  curveAmp: number;
  speedMult: number;
  wind: number;
  current: number;
  driftCount: number;
  targetTotal: number;
  rival: RivalSpec;
  weather: string;
  endless?: boolean;
}

export interface Gate {
  z: number;
  cx: number;
  gap: number;
}

export interface Patrol {
  z: number;
  amp: number;
  om: number;
  ph: number;
}

export interface Drift {
  z: number;
  x: number;
  r: number;
}

/** A generated course: the river centreline plus everything on it. */
export interface Course {
  seed: number;
  pts: number[];
  gates: Gate[];
  patrols: Patrol[];
  drifts: Drift[];
  gateCount: number;
  speedMult: number;
  wind: number;
  current: number;
  targetTotal: number;
  rival: RivalSpec;
  weather: string;
  name: string;
  levelId: number;
  endless: boolean;
}

export interface RunStats {
  time: number;
  pens: number;
  clean: number;
  hits: number;
  missed: number;
  patrolHits: number;
  driftHits: number;
  total: number;
  path: PathSample[];
  done: boolean;
  assisted: boolean;
}

export type GateVerdict = "pass" | "hit" | "miss";

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Legacy one-decimal formatting for HUD times. */
export function formatTenths(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}

/** Legacy mulberry32 seeded RNG (same sequence as the old game). */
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

/** Smoothstep interpolation of the centreline at a world z. */
export function centerAt(course: Pick<Course, "pts">, z: number): number {
  const pts = course.pts;
  let index = Math.floor((z - Z0) / SEG);
  index = clamp(index, 0, pts.length - 2);
  const from = pts[index] ?? VIEW_W / 2;
  const to = pts[index + 1] ?? from;
  const t = clamp((z - Z0 - index * SEG) / SEG, 0, 1);
  const smooth = t * t * (3 - 2 * t);
  return from + (to - from) * smooth;
}

/** X position of a patrolling boat at run time t. */
export function patrolX(course: Pick<Course, "pts">, patrol: Patrol, t: number): number {
  return centerAt(course, patrol.z) + patrol.amp * Math.sin(patrol.om * t + patrol.ph);
}

/**
 * Builds the river and its obstacles from a level definition. The sequence of
 * RNG calls is identical to the legacy implementation so every seed produces
 * exactly the same course.
 */
export function buildCourse(level: BoatSlalomLevel, calm = false): Course {
  const seed = level.seed >>> 0;
  const random = mulberry32(seed);
  const gateCount = clamp(level.gateCount || DEFAULT_GATES, 8, 16);
  const gapMin = clamp(level.gapMin || 120, 76, 150);
  const gapMax = clamp(level.gapMax || gapMin + 20, gapMin, 170);
  const curveAmp = clamp(level.curveAmp || 45, 20, 120);
  const patrolCount = clamp(level.patrolCount || 0, 0, 20);
  const patrolAmpBase = clamp(level.patrolAmp || 60, 30, 110);
  const patrolOmBase = clamp(level.patrolOm || 0.6, 0.2, 2);
  const speedMult = clamp(level.speedMult || 1, 0.7, 2);
  const wind = clamp(level.wind || 0, -40, 40);
  const current = clamp(level.current || 0, -20, 20);
  const driftCount = clamp(level.driftCount || 0, 0, 12);

  const lastZ = 300 + (gateCount - 1) * 230;
  const n = Math.ceil((lastZ + 800 - Z0) / SEG) + 1;
  const pts: number[] = [];
  let v = 230 + (random() * 60 - 30);
  let d = random() < 0.5 ? 1 : -1;
  for (let i = 0; i < n; i += 1) {
    pts.push(v);
    if (calm) {
      v = 230;
      continue;
    }
    if (random() < 0.55) d = -d;
    v += d * (curveAmp * 0.55 + random() * curveAmp * 0.75);
    if (v < 145) {
      v = 145;
      d = 1;
    }
    if (v > 315) {
      v = 315;
      d = -1;
    }
  }

  const course: Course = {
    seed,
    pts,
    gates: [],
    patrols: [],
    drifts: [],
    gateCount,
    speedMult,
    wind,
    current,
    targetTotal: Number(level.targetTotal) || 0,
    rival: level.rival ? { ...level.rival } : { name: "Rival", skill: 0.7 },
    weather: level.weather || "Calm",
    name: level.name || `Level ${level.id || 1}`,
    levelId: level.id || 1,
    endless: Boolean(level.endless),
  };

  let prev: number | null = null;
  for (let i = 0; i < gateCount; i += 1) {
    const z = 300 + i * 230;
    const gap = gapMin + Math.floor(random() * Math.max(1, gapMax - gapMin + 1));
    const cz = centerAt(course, z);
    const margin = HALF_W - gap / 2 - BUOY_R - 6;
    const jitter = (random() * 2 - 1) * (calm ? 18 : Math.min(46, 28 + curveAmp * 0.2));
    let cx = clamp(cz + jitter, cz - margin, cz + margin);
    if (prev !== null && !calm) {
      const maxShift = 120 + Math.round(curveAmp * 0.2);
      cx = clamp(cx, prev - maxShift, prev + maxShift);
      if (Math.abs(cx - prev) < 28) {
        cx = prev + (jitter >= 0 ? 28 : -28);
        cx = clamp(cx, cz - margin, cz + margin);
      }
    }
    course.gates.push({ z, cx, gap });
    prev = cx;
  }

  if (!calm) {
    const patrolSlots: number[] = [];
    for (let i = 0; i < gateCount - 1; i += 1) patrolSlots.push(i);
    for (let i = patrolSlots.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = patrolSlots[i] ?? 0;
      patrolSlots[i] = patrolSlots[j] ?? 0;
      patrolSlots[j] = tmp;
    }
    const pickCount = Math.min(patrolCount, patrolSlots.length);
    const chosen = new Set(patrolSlots.slice(0, pickCount));
    if (pickCount > 0) chosen.add(0);
    if (pickCount > 1 && gateCount > 2) chosen.add(1);
    for (let i = 0; i < gateCount - 1; i += 1) {
      if (!chosen.has(i)) continue;
      course.patrols.push({
        z: 300 + i * 230 + 115,
        amp: Math.min(HALF_W - 44, patrolAmpBase + random() * 18),
        om: patrolOmBase * (0.85 + random() * 0.3),
        ph: random() * 6.283,
      });
    }
    course.patrols.sort((a, b) => a.z - b.z);

    for (let i = 0; i < driftCount; i += 1) {
      const gateIndex = Math.floor(random() * Math.max(1, gateCount - 1));
      const z = 300 + gateIndex * 230 + 70 + random() * 90;
      const cz = centerAt(course, z);
      const side = random() < 0.5 ? -1 : 1;
      const offset = 35 + random() * (HALF_W - 70);
      const x = clamp(cz + side * offset, cz - HALF_W + 30, cz + HALF_W - 30);
      course.drifts.push({ z, x, r: 16 + random() * 8 });
    }
    course.drifts.sort((a, b) => a.z - b.z);
  }

  return course;
}

/** Judges a gate crossing for the boat's centre x. */
export function judgeGate(gate: Gate, x: number, half: number, extra = 0): GateVerdict {
  const gap = gate.gap + extra;
  const dx = Math.abs(x - gate.cx);
  if (dx <= gap / 2 - BUOY_R) return "pass";
  if (dx <= gap / 2 + BUOY_R + half) return "hit";
  return "miss";
}

/** One steering tick: accelerate, damp, cap. Ported from the legacy game. */
export function steer(dt: number, vx: number, dir: number): number {
  let next = vx + dir * 650 * dt;
  next *= Math.max(0, 1 - 2.4 * dt);
  return clamp(next, -240, 240);
}

/** Keeps the boat between the river banks; returns [x, vx]. */
export function clampBank(
  course: Pick<Course, "pts">,
  z: number,
  x: number,
  vx: number,
): [number, number] {
  const cz = centerAt(course, z);
  const lo = cz - HALF_W + BOAT_HALF + 2;
  const hi = cz + HALF_W - BOAT_HALF - 2;
  let nextX = x;
  let nextVx = vx;
  if (nextX < lo) {
    nextX = lo;
    if (nextVx < 0) nextVx = 0;
  }
  if (nextX > hi) {
    nextX = hi;
    if (nextVx > 0) nextVx = 0;
  }
  return [nextX, nextVx];
}

/**
 * Headless autopilot run: used by the rival bot, the auto-steer cheat and the
 * campaign validator. `botOrSkill` is a boolean (bot) or a skill in 0..1.
 */
export function simulateRun(course: Course, botOrSkill: boolean | number = false): RunStats {
  const bot = Boolean(botOrSkill);
  const skill = typeof botOrSkill === "number" ? clamp(botOrSkill, 0, 1) : bot ? 0.72 : 1;
  const phase0 = (course.seed % 628) / 100;
  const gateCount = course.gateCount || course.gates.length || DEFAULT_GATES;
  const speed = BASE_SPEED * (course.speedMult || 1);
  const wind = course.wind || 0;
  let x = START_X;
  let z = 0;
  let vx = 0;
  let t = 0;
  let next = 0;
  let clean = 0;
  let hits = 0;
  let missed = 0;
  let patrolHits = 0;
  let driftHits = 0;
  let sampleAcc = 0;
  const patrolCooldown = course.patrols.map(() => -9);
  const driftCooldown = course.drifts.map(() => -9);
  const path: PathSample[] = [];

  while (next < gateCount && t < 90) {
    z += speed * FIXED_DT;
    vx += wind * 12 * FIXED_DT;
    const gate = course.gates[next];
    if (!gate) break;
    let target = gate.cx;
    let kp = 3.1;
    let deadband = 11;
    let vmax = 240;
    if (bot) {
      const errorAmp = (1 - skill) * 22;
      target +=
        errorAmp * Math.sin(1.7 * t + phase0) + errorAmp * 0.5 * Math.sin(0.9 * t + phase0 * 2);
      kp = 2.4 + skill * 0.7;
      deadband = 10 + (1 - skill) * 8;
      vmax = 210 + skill * 30;
    }
    const desired = clamp((target - x) * kp, -vmax, vmax);
    const dir = desired > vx + deadband ? 1 : desired < vx - deadband ? -1 : 0;
    vx = steer(FIXED_DT, vx, dir);
    x += vx * FIXED_DT;
    [x, vx] = clampBank(course, z, x, vx);

    course.patrols.forEach((patrol, index) => {
      const px = patrolX(course, patrol, t);
      const cooled = t - (patrolCooldown[index] ?? -9) > 1;
      if (Math.abs(z - patrol.z) < 26 && Math.abs(x - px) < 31 && cooled) {
        patrolCooldown[index] = t;
        patrolHits += 1;
        vx = (x >= px ? 1 : -1) * 90;
      }
    });
    course.drifts.forEach((drift, index) => {
      const cooled = t - (driftCooldown[index] ?? -9) > 1;
      if (Math.abs(z - drift.z) < 24 && Math.abs(x - drift.x) < drift.r + BOAT_HALF - 2 && cooled) {
        driftCooldown[index] = t;
        driftHits += 1;
        vx = (x >= drift.x ? 1 : -1) * 80;
      }
    });

    if (z >= gate.z) {
      const verdict = judgeGate(gate, x, BOAT_HALF, 0);
      if (verdict === "pass") clean += 1;
      else if (verdict === "hit") {
        hits += 1;
        vx = (x >= gate.cx ? -1 : 1) * 70;
      } else missed += 1;
      next += 1;
    }
    t += FIXED_DT;
    sampleAcc += FIXED_DT;
    if (sampleAcc >= 0.12) {
      sampleAcc = 0;
      path.push([Number(t.toFixed(2)), Number(z.toFixed(1)), Number(x.toFixed(1))]);
    }
  }

  const pens = hits * BUOY_PENALTY + missed * MISS_PENALTY + patrolHits * PATROL_PENALTY + driftHits * BUOY_PENALTY;
  return {
    time: Number(t.toFixed(2)),
    pens,
    clean,
    hits,
    missed,
    patrolHits,
    driftHits,
    total: Number((t + pens).toFixed(2)),
    path,
    done: next >= gateCount,
    assisted: false,
  };
}

const courseCache = new Map<string, Course>();

function courseCacheKey(level: BoatSlalomLevel): string {
  return [
    level.seed,
    level.gateCount,
    level.gapMin,
    level.gapMax,
    level.patrolCount,
    level.patrolAmp,
    level.patrolOm,
    level.curveAmp,
    level.speedMult,
    level.wind,
    level.current,
    level.driftCount,
    level.id,
    level.name,
    level.weather,
    level.targetTotal,
    level.rival.name,
    level.rival.skill,
  ].join("|");
}

/**
 * Deterministic "playable course" factory: retries nearby seeds until the
 * perfect autopilot finishes without missing a gate (max two bumps), then
 * falls back to a calm river. This is the legacy guarantee that every level
 * can be completed.
 */
export function makeCourse(level: BoatSlalomLevel): Course {
  const key = courseCacheKey(level);
  const cached = courseCache.get(key);
  if (cached) return cached;

  let result: Course | null = null;
  for (let attempt = 0; attempt < 48; attempt += 1) {
    const candidate = buildCourse({ ...level, seed: (level.seed + attempt * 7919) >>> 0 });
    const run = simulateRun(candidate, false);
    if (run.done && run.missed === 0 && run.hits + run.patrolHits <= 2) {
      result = candidate;
      break;
    }
  }
  if (!result) result = buildCourse(level, true);
  courseCache.set(key, result);
  return result;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: BoatSlalomLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);

  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push("Seed must be an unsigned 32-bit integer.");
  }
  if (!Number.isInteger(level.gateCount) || level.gateCount < 8 || level.gateCount > 16) {
    problems.push(`Gate count ${level.gateCount} must be an integer between 8 and 16.`);
  }
  if (!finite(level.gapMin) || level.gapMin < 76 || level.gapMin > 150) {
    problems.push(`Minimum gate gap ${level.gapMin} is out of range.`);
  }
  if (!finite(level.gapMax) || level.gapMax < level.gapMin || level.gapMax > 170) {
    problems.push(`Maximum gate gap ${level.gapMax} is out of range.`);
  }
  if (level.gapMin < BUOY_R * 2 + 12) problems.push("Gate gap is too narrow for the buoys.");
  if (!Number.isInteger(level.patrolCount) || level.patrolCount < 0 || level.patrolCount > 20) {
    problems.push(`Patrol count ${level.patrolCount} is out of range.`);
  }
  if (!finite(level.patrolAmp) || level.patrolAmp < 30 || level.patrolAmp > 110) {
    problems.push(`Patrol amplitude ${level.patrolAmp} is out of range.`);
  }
  if (!finite(level.patrolOm) || level.patrolOm < 0.2 || level.patrolOm > 2) {
    problems.push(`Patrol frequency ${level.patrolOm} is out of range.`);
  }
  if (!finite(level.curveAmp) || level.curveAmp < 20 || level.curveAmp > 120) {
    problems.push(`Curve amplitude ${level.curveAmp} is out of range.`);
  }
  if (!finite(level.speedMult) || level.speedMult < 0.7 || level.speedMult > 2) {
    problems.push(`Speed multiplier ${level.speedMult} is out of range.`);
  }
  if (!finite(level.wind) || level.wind < -40 || level.wind > 40) {
    problems.push(`Wind ${level.wind} is out of range.`);
  }
  if (!finite(level.current) || level.current < -20 || level.current > 20) {
    problems.push(`Current ${level.current} is out of range.`);
  }
  if (!Number.isInteger(level.driftCount) || level.driftCount < 0 || level.driftCount > 12) {
    problems.push(`Drift count ${level.driftCount} is out of range.`);
  }
  if (!finite(level.targetTotal) || level.targetTotal < 0) {
    problems.push(`Target total ${level.targetTotal} must not be negative.`);
  }
  if (!level.rival.name.trim()) problems.push("Rival name is empty.");
  if (!finite(level.rival.skill) || level.rival.skill < 0 || level.rival.skill > 1) {
    problems.push(`Rival skill ${level.rival.skill} must be between 0 and 1.`);
  }
  if (!level.weather.trim()) problems.push("Weather label is empty.");
  return problems;
}

/**
 * A level is solvable when the perfect autopilot can steer the generated
 * course through every gate. Invalid geometry is never solvable.
 */
export function isLevelSolvable(level: BoatSlalomLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  const course = makeCourse(level);
  const run = simulateRun(course, false);
  return run.done && run.missed === 0;
}
