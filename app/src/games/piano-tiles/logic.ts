/*
 * Pure Piano Tiles rules, timing curve, chart helpers and the endless
 * generator, ported from Gaming/piano-tiles.js. No Phaser, no DOM: shared by
 * the scene, the level campaign, the session and the unit tests.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

/** Four piano lanes, exactly like the legacy board. */
export const LANES = 4;
export const TILE_H = 80;
export const ZONE_TOP = 360;
export const ZONE_CENTER = 415;
export const ZONE_BOT = 478;

export const PERFECT_WINDOW = 24;
export const GOOD_WINDOW = 60;
export const STRIKES = 3;
export const WIN_ACCURACY = 0.7;
/** Legacy minimum seconds between tiles at max speed (generator heuristic). */
export const MIN_INTERVAL = 0.3;

export const LANE_KEYS = ["D", "F", "J", "K"] as const;
/** Legacy lane tones; audio is disabled by PhaserHost, kept for parity. */
export const LANE_FREQ = [262, 330, 392, 494] as const;

/** Levels 1-100 are handcrafted; 101+ comes from the endless generator. */
export const CAMPAIGN_LEVELS = 100;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type Judgment = "perfect" | "good" | "miss";

export interface TimingWindow {
  perfect: number;
  good: number;
}

export interface PianoTilesLevel extends PuzzleLevelData {
  /** Level number from the legacy table. */
  id: number;
  levelNum: number;
  /** Lane per tile, 0-3, in falling order. */
  sequence: number[];
  /** Number of tiles (= sequence length). */
  song: number;
  bpm: number;
  window: TimingWindow;
  targetScore: number;
  /** Vertical distance between consecutive tiles. */
  gap: number;
  speed0: number;
  rate: number;
  speedMax: number;
  endless: boolean;
}

export interface RawPianoTilesLevel {
  id?: number;
  sequence?: readonly number[];
  bpm?: number;
  window?: { perfect?: number; good?: number };
  targetScore?: number;
  gap?: number;
  speed0?: number;
  rate?: number;
  speedMax?: number;
  endless?: boolean;
}

/** The subset of a level needed to place falling tiles. */
export interface MotionConfig {
  speed0: number;
  rate: number;
  speedMax: number;
}

export interface ChartConfig {
  gap: number;
  speedMax: number;
  window?: { good?: number };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Legacy mulberry32 PRNG: deterministic charts without Math.random(). */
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

/**
 * Legacy chart cleanup: clamp lanes to 0-3, never repeat a lane and never
 * allow more than two "wide" (0<->3) jumps in a row.
 */
export function sanitizeSequence(seq: readonly number[]): number[] {
  const out = seq.map((value) => {
    const rounded = Math.trunc(Number(value)) || 0;
    return ((rounded % LANES) + LANES) % LANES;
  });
  let wide = 0;
  for (let j = 0; j < out.length; j += 1) {
    let lane = out[j] ?? 0;
    if (j === 0) {
      out[j] = lane;
      continue;
    }
    const prev = out[j - 1] ?? 0;
    if (lane === prev) {
      for (const candidate of [(lane + 1) % LANES, (lane + 2) % LANES, (lane + 3) % LANES]) {
        if (candidate !== prev) {
          lane = candidate;
          break;
        }
      }
    }
    let distance = Math.abs(lane - prev);
    if (distance === 3) {
      wide += 1;
      if (wide > 2) {
        for (const candidate of [1, 2, 0, 3]) {
          if (candidate !== prev && Math.abs(candidate - prev) !== 3) {
            lane = candidate;
            distance = Math.abs(candidate - prev);
            break;
          }
        }
        wide = distance === 3 ? 1 : 0;
      }
    } else {
      wide = 0;
    }
    out[j] = lane;
  }
  return out;
}

/** Legacy seeded chart builder (shared by the endless generator). */
export function makeChart(seed: number, n: number): number[] {
  const random = mulberry32(seed);
  const out: number[] = [];
  let prev = -1;
  let wide = 0;
  for (let i = 0; i < n; i += 1) {
    const candidates: number[] = [];
    for (let lane = 0; lane < LANES; lane += 1) {
      if (lane === prev) continue;
      if (wide >= 2 && prev >= 0 && Math.abs(lane - prev) === 3) continue;
      candidates.push(lane);
    }
    const pick =
      candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))] ?? 0;
    out.push(pick);
    wide = prev >= 0 && Math.abs(pick - prev) === 3 ? wide + 1 : 0;
    prev = pick;
  }
  return out;
}

/**
 * Legacy playability heuristic used by the endless generator to retry a
 * chart. Handcrafted levels 97-100 predate it and sit slightly under the
 * strict interval, so campaign validation uses `levelProblems` instead.
 */
export function isSolvableChart(chart: readonly number[], config: ChartConfig): boolean {
  if (!Array.isArray(chart) || chart.length < 1) return false;
  if (!(config.speedMax > 0)) return false;
  if (config.gap / config.speedMax < MIN_INTERVAL) return false;
  if (((config.window?.good ?? GOOD_WINDOW) * 2) / config.speedMax < 0.18) return false;
  let wide = 0;
  for (let i = 0; i < chart.length; i += 1) {
    const lane = chart[i] ?? -1;
    if (lane < 0 || lane >= LANES) return false;
    if (i > 0) {
      const distance = Math.abs(lane - (chart[i - 1] ?? lane));
      if (distance === 0) return false;
      if (distance === 3) {
        wide += 1;
        if (wide > 2) return false;
      } else {
        wide = 0;
      }
    }
  }
  return true;
}

/** Clamps legacy level data into a playable level (ported normalizeLevel). */
export function normalizeLevel(
  raw: RawPianoTilesLevel | null | undefined,
  levelNum: number,
): PianoTilesLevel {
  const n = Math.max(1, Math.trunc(levelNum) || 1);
  const sequence = sanitizeSequence(Array.isArray(raw?.sequence) ? raw.sequence : []);
  const window: TimingWindow = {
    perfect: clamp(Math.trunc(Number(raw?.window?.perfect)) || PERFECT_WINDOW, 10, 40),
    good: clamp(Math.trunc(Number(raw?.window?.good)) || GOOD_WINDOW, 20, 90),
  };
  if (window.good <= window.perfect) window.good = window.perfect + 20;
  const targetScore = Math.max(100, Math.trunc(Number(raw?.targetScore)) || sequence.length * 80);
  const level: PianoTilesLevel = {
    id: Math.trunc(Number(raw?.id)) || n,
    levelNum: n,
    sequence,
    song: sequence.length,
    bpm: Math.max(60, Math.trunc(Number(raw?.bpm)) || 120),
    window,
    targetScore,
    gap: Math.max(120, Number(raw?.gap) || 180),
    speed0: Math.max(120, Number(raw?.speed0) || 220),
    rate: Math.max(1, Number(raw?.rate) || 6),
    speedMax: Math.max(180, Number(raw?.speedMax) || 360),
    endless: Boolean(raw?.endless),
    objective: { type: "target-score", target: targetScore },
  };
  level.speedMax = Math.max(level.speedMax, level.speed0 + 40);
  return level;
}

/** Bot miss chance for a level: ~0.16 early, ~0.05 late/endless. */
export function botMissForLevel(levelNum: number): number {
  const t = clamp((levelNum - 1) / 140, 0, 1);
  return 0.16 - t * 0.11;
}

/**
 * Endless generator (101+) ported from the legacy generateEndlessLevel:
 * a seeded chart with rising tempo/speed and a target derived from the
 * maximum possible score.
 */
export function generateEndlessLevel(levelNum: number): PianoTilesLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(levelNum) || CAMPAIGN_LEVELS + 1);
  const extra = n - CAMPAIGN_LEVELS;
  const t = Math.min(1, extra / 120);
  const bpm = Math.round(180 + Math.min(60, extra * 0.6));
  const gap = Math.max(132, Math.round(150 - t * 18));
  const speed0 = Math.round(340 + Math.min(120, extra * 1.2));
  const speedMax = Math.round(520 + Math.min(180, extra * 1.8));
  const rate = Math.round((12 + Math.min(6, extra * 0.05)) * 100) / 100;
  const perfect = Math.max(14, 18 - Math.floor(t * 2));
  const good = Math.max(38, 46 - Math.floor(t * 6));
  const song = Math.min(96, 64 + Math.floor(extra / 8));
  const seed = (n * 1103515245 + 12345) >>> 0;
  let sequence = makeChart(seed, song);
  if (!isSolvableChart(sequence, { gap, speedMax, window: { good } })) {
    sequence = makeChart((seed ^ 0x9e3779b9) >>> 0, song);
  }
  sequence = sanitizeSequence(sequence);
  let maxScore = 0;
  let combo = 0;
  for (let i = 0; i < sequence.length; i += 1) {
    combo += 1;
    maxScore += 100 + Math.min(40, combo * 4);
  }
  const targetScore = Math.max(
    Math.floor(maxScore * 0.55),
    Math.floor(maxScore * (0.62 + Math.min(0.18, extra * 0.001))),
  );
  return normalizeLevel(
    {
      id: n,
      sequence,
      bpm,
      window: { perfect, good },
      targetScore,
      gap,
      speed0,
      rate,
      speedMax,
      endless: true,
    },
    n,
  );
}

/**
 * Tile travel distance at time t: speed ramps linearly from speed0 to
 * speedMax, then stays capped. Pure function of time, so there is no
 * frame-to-frame drift (ported distAt).
 */
export function distAt(t: number, config: MotionConfig): number {
  if (t <= 0) return 0;
  const capAt = (config.speedMax - config.speed0) / config.rate;
  if (t < capAt) return config.speed0 * t + 0.5 * config.rate * t * t;
  const capped = config.speed0 * capAt + 0.5 * config.rate * capAt * capAt;
  return capped + config.speedMax * (t - capAt);
}

/** Legacy judge: distance from the line, scaled by the wide-zone multiplier. */
export function judge(
  distance: number,
  multiplier = 1,
  window: TimingWindow = { perfect: PERFECT_WINDOW, good: GOOD_WINDOW },
): Judgment {
  const abs = Math.abs(distance);
  if (abs <= window.perfect * multiplier) return "perfect";
  if (abs <= window.good * multiplier) return "good";
  return "miss";
}

/**
 * Structural problems for one level. Any level without problems is
 * playable: the chart is fixed data, so following it always clears the song.
 */
export function levelProblems(level: PianoTilesLevel): string[] {
  if (!level || typeof level !== "object") return ["Level data must be an object."];
  const problems: string[] = [];
  const sequence = level.sequence;

  if (!Array.isArray(sequence) || sequence.length < 1) {
    problems.push("Chart must have at least one tile.");
  } else {
    if (sequence.length > 256) problems.push("Chart is too long (max 256 tiles).");
    if (!sequence.every((lane) => Number.isInteger(lane) && lane >= 0 && lane < LANES)) {
      problems.push("Every lane must be an integer 0-3.");
    }
    let wide = 0;
    for (let i = 0; i < sequence.length; i += 1) {
      const lane = sequence[i];
      if (lane === undefined) {
        problems.push("Chart has a hole.");
        break;
      }
      if (i === 0) continue;
      const distance = Math.abs(lane - (sequence[i - 1] ?? lane));
      if (distance === 0) {
        problems.push(`Tile ${i + 1} repeats the previous lane.`);
        break;
      }
      if (distance === 3) {
        wide += 1;
        if (wide > 2) {
          problems.push("More than two wide jumps in a row.");
          break;
        }
      } else {
        wide = 0;
      }
    }
  }

  if (!Number.isInteger(level.song) || level.song !== sequence.length) {
    problems.push("song must equal the chart length.");
  }
  if (!Number.isInteger(level.bpm) || level.bpm < 60) problems.push("bpm must be >= 60.");
  if (!Number.isInteger(level.gap) || level.gap < 1) problems.push("gap must be a positive integer.");
  if (!(level.speed0 > 0) || !(level.rate > 0) || !(level.speedMax >= level.speed0)) {
    problems.push("Speeds must be positive and speedMax >= speed0.");
  }
  if (!level.window || !(level.window.perfect > 0) || !(level.window.good > level.window.perfect)) {
    problems.push("Timing window must satisfy 0 < perfect < good.");
  }
  if (!Number.isInteger(level.targetScore) || level.targetScore < 1) {
    problems.push("targetScore must be a positive integer.");
  } else if (level.targetScore > sequence.length * 140) {
    problems.push("targetScore exceeds the maximum reachable score.");
  }
  if (level.objective?.type !== "target-score") {
    problems.push("Objective must be target-score.");
  } else if (level.objective.target !== level.targetScore) {
    problems.push("Objective target must match targetScore.");
  }
  return problems;
}

export function isLevelSolvable(level: PianoTilesLevel): boolean {
  return levelProblems(level).length === 0;
}
