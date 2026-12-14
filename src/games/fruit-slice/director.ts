/*
 * Target Run launch director. Pure and RNG-driven: the score band decides how
 * many fruit a wave throws, how many bombs may ride along, the toss speed and
 * the formation. The scene only spawns what this module plans.
 */
import {
  BOARD_WIDTH,
  SPAWN_MARGIN,
  TARGET_FRUIT_KINDS,
  clamp,
  type SliceKind,
  type TargetFruitKind,
} from "./logic";

export type WavePattern =
  | "arc"
  | "pair"
  | "stream"
  | "fan"
  | "pincer"
  | "burst"
  | "cross"
  | "chaos";

export interface DirectorBand {
  readonly minScore: number;
  readonly fruitMin: number;
  readonly fruitMax: number;
  readonly bombChance: number;
  readonly maxBombs: number;
  readonly speed: number;
  readonly interval: number;
  readonly jitter: number;
  readonly patterns: readonly WavePattern[];
}

/** Hard cap keeps late waves busy without turning the board into a wall. */
export const MAX_ACTIVE_ITEMS = 22;

export const DIRECTOR_BANDS: readonly DirectorBand[] = [
  { minScore: 0, fruitMin: 1, fruitMax: 3, bombChance: 0, maxBombs: 0, speed: 0.88, interval: 1.55, jitter: 0.3, patterns: ["arc", "pair"] },
  { minScore: 500, fruitMin: 2, fruitMax: 4, bombChance: 0.05, maxBombs: 1, speed: 0.92, interval: 1.5, jitter: 0.3, patterns: ["arc", "pair", "stream"] },
  { minScore: 1000, fruitMin: 2, fruitMax: 4, bombChance: 0.12, maxBombs: 1, speed: 0.96, interval: 1.45, jitter: 0.3, patterns: ["pair", "stream"] },
  { minScore: 1500, fruitMin: 3, fruitMax: 5, bombChance: 0.15, maxBombs: 1, speed: 1, interval: 1.4, jitter: 0.3, patterns: ["fan", "stream"] },
  { minScore: 2000, fruitMin: 3, fruitMax: 5, bombChance: 0.18, maxBombs: 2, speed: 1.02, interval: 1.35, jitter: 0.28, patterns: ["fan", "pincer"] },
  { minScore: 2500, fruitMin: 4, fruitMax: 6, bombChance: 0.22, maxBombs: 2, speed: 1.05, interval: 1.3, jitter: 0.28, patterns: ["pincer", "burst"] },
  { minScore: 3000, fruitMin: 4, fruitMax: 6, bombChance: 0.25, maxBombs: 2, speed: 1.08, interval: 1.25, jitter: 0.25, patterns: ["burst", "cross"] },
  { minScore: 3500, fruitMin: 5, fruitMax: 7, bombChance: 0.28, maxBombs: 2, speed: 1.1, interval: 1.2, jitter: 0.25, patterns: ["cross", "stream"] },
  { minScore: 4000, fruitMin: 5, fruitMax: 7, bombChance: 0.3, maxBombs: 3, speed: 1.12, interval: 1.15, jitter: 0.25, patterns: ["chaos", "fan"] },
  { minScore: 4500, fruitMin: 6, fruitMax: 8, bombChance: 0.35, maxBombs: 3, speed: 1.15, interval: 1.1, jitter: 0.25, patterns: ["chaos", "burst"] },
];

export function directorBand(score: number): DirectorBand {
  let band = DIRECTOR_BANDS[0] as DirectorBand;
  for (const candidate of DIRECTOR_BANDS) {
    if (score >= candidate.minScore) band = candidate;
  }
  return band;
}

export interface WaveItemPlan {
  kind: SliceKind;
  x: number;
  delay: number;
  speed: number;
}

export interface WavePlan {
  band: DirectorBand;
  pattern: WavePattern;
  items: WaveItemPlan[];
  interval: number;
}

export interface WaveContext {
  score: number;
  rng: () => number;
  recentKinds: readonly TargetFruitKind[];
  activeItems: number;
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  const value = items[(rng() * items.length) | 0];
  if (value === undefined) throw new Error("Cannot pick from an empty list");
  return value;
}

function between(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

/** Picks fruit kinds while avoiding a fourth repeat and honouring variety minimums. */
function pickKinds(
  rng: () => number,
  count: number,
  recent: readonly TargetFruitKind[],
  score: number,
): TargetFruitKind[] {
  const kinds: TargetFruitKind[] = [];
  for (let index = 0; index < count; index += 1) {
    const tail = [...recent, ...kinds].slice(-3);
    const blocked =
      tail.length === 3 && tail.every((kind) => kind === tail[0]) ? tail[0] : undefined;
    const pool = TARGET_FRUIT_KINDS.filter((kind) => kind !== blocked);
    kinds.push(pick(rng, pool));
  }

  const need = score > 2500 ? 3 : score > 1000 ? 2 : 1;
  let distinct = new Set(kinds);
  for (let index = kinds.length - 1; index >= 0 && distinct.size < need; index -= 1) {
    const kind = kinds[index] as TargetFruitKind;
    if (kinds.filter((candidate) => candidate === kind).length <= 1) continue;
    const replacement = TARGET_FRUIT_KINDS.find((candidate) => !distinct.has(candidate));
    if (!replacement) break;
    kinds[index] = replacement;
    distinct = new Set(kinds);
  }
  return kinds;
}

function positions(
  pattern: WavePattern,
  count: number,
  rng: () => number,
): number[] {
  const left = SPAWN_MARGIN;
  const right = BOARD_WIDTH - SPAWN_MARGIN;
  const span = right - left;
  const out: number[] = [];
  for (let index = 0; index < count; index += 1) {
    switch (pattern) {
      case "arc":
        out.push(left + (span * (index + 0.5)) / count + between(rng, -12, 12));
        break;
      case "pair":
        out.push(index % 2 === 0 ? left + span * 0.22 : left + span * 0.78);
        break;
      case "stream":
        out.push(left + (span * (index + 0.5)) / count);
        break;
      case "fan":
        out.push(BOARD_WIDTH / 2 + between(rng, -70, 70));
        break;
      case "pincer":
        out.push(
          index % 2 === 0 ? left + between(rng, 0, 40) : right - between(rng, 0, 40),
        );
        break;
      case "burst":
        out.push(BOARD_WIDTH / 2 + between(rng, -40, 40));
        break;
      case "cross":
        out.push(
          index % 2 === 0 ? left + between(rng, 0, 60) : right - between(rng, 0, 60),
        );
        break;
      case "chaos":
        out.push(left + rng() * span);
        break;
    }
  }
  return out.map((x) => clamp(x, left - 20, right + 20));
}

function rollBombs(band: DirectorBand, rng: () => number): number {
  let bombs = 0;
  for (let slot = 0; slot < band.maxBombs; slot += 1) {
    const chance = band.bombChance * (slot === 0 ? 1 : 0.6);
    if (rng() < chance) bombs += 1;
  }
  return bombs;
}

/** Bomb x sits in the middle of the widest gap between fruit spawn columns. */
function bombX(fruitXs: readonly number[]): number {
  const left = SPAWN_MARGIN - 20;
  const right = BOARD_WIDTH - SPAWN_MARGIN + 20;
  if (fruitXs.length === 0) return (left + right) / 2;

  const sorted = [...fruitXs].sort((a, b) => a - b);
  let bestStart = left;
  let bestEnd = sorted[0] ?? left;
  for (let index = 1; index < sorted.length; index += 1) {
    const start = sorted[index - 1] ?? left;
    const end = sorted[index] ?? right;
    if (end - start > bestEnd - bestStart) {
      bestStart = start;
      bestEnd = end;
    }
  }
  const last = sorted[sorted.length - 1] ?? left;
  if (right - last > bestEnd - bestStart) {
    bestStart = last;
    bestEnd = right;
  }
  return (bestStart + bestEnd) / 2;
}

export function planWave(context: WaveContext): WavePlan {
  const { rng } = context;
  const band = directorBand(context.score);
  const pattern = pick(rng, band.patterns);
  const capped = context.activeItems >= MAX_ACTIVE_ITEMS;
  const count = Math.max(
    1,
    band.fruitMin +
      ((rng() * (band.fruitMax - band.fruitMin + 1)) | 0) -
      (capped ? 1 : 0),
  );
  const kinds = pickKinds(rng, count, context.recentKinds, context.score);
  const xs = positions(pattern, count, rng);

  let delay = 0;
  const items: WaveItemPlan[] = kinds.map((kind, index) => {
    if (pattern === "stream") delay += between(rng, 0.12, 0.22);
    else if (pattern === "burst") delay = rng() * 0.05;
    else delay = rng() * 0.08;
    return {
      kind,
      x: xs[index] ?? BOARD_WIDTH / 2,
      delay,
      speed: band.speed + between(rng, -0.03, 0.03),
    };
  });

  const bombs = capped ? 0 : rollBombs(band, rng);
  for (let index = 0; index < bombs; index += 1) {
    items.push({
      kind: "bomb",
      x: bombX(xs),
      delay: delay + between(rng, 0.15, 0.35) + index * 0.12,
      speed: band.speed,
    });
  }

  return {
    band,
    pattern,
    items,
    interval: band.interval * (1 + between(rng, -band.jitter, band.jitter)),
  };
}
