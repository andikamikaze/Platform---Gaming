/*
 * Campaign data for knife-throw. Levels 1-100 are the handcrafted setups
 * ported verbatim from Gaming/knife-throw.js; 101+ is the legacy deterministic
 * endless generator (seeded LCG, never Math.random()).
 *
 * A subset of the legacy levels is mathematically unwinnable: the pre-placed
 * obstacles are evenly spaced, so 8 obstacles (45° apart) can host at most 8
 * more knives, yet several levels ask for 13. LEVEL_DATA below stays verbatim
 * and FAIRNESS_FIXES lowers only the obstacle count, proven by the exact
 * capacity solver in logic.ts. Need, speed and direction keep the legacy curve.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  MIN_GAP,
  clamp,
  difficultyFor,
  gapCapacity,
  levelSeed,
  seededRng,
  type Direction,
  type KnifeThrowLevelData,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

type LevelSpec = {
  need: number;
  pre: number;
  speed: number;
  dir: Direction;
};

/* Ported verbatim from Gaming/knife-throw.js (100 handcrafted setups). */
export const LEGACY_LEVEL_DATA: readonly LevelSpec[] = [
  // 1-10 Tutorial: gentle speed, few obstacles
  { need: 3, pre: 0, speed: 52, dir: 1 },
  { need: 4, pre: 0, speed: 58, dir: -1 },
  { need: 4, pre: 1, speed: 62, dir: 1 },
  { need: 5, pre: 0, speed: 68, dir: -1 },
  { need: 5, pre: 1, speed: 72, dir: 1 },
  { need: 5, pre: 1, speed: 78, dir: -1 },
  { need: 6, pre: 1, speed: 82, dir: 1 },
  { need: 6, pre: 2, speed: 86, dir: -1 },
  { need: 6, pre: 2, speed: 90, dir: 1 },
  { need: 6, pre: 2, speed: 94, dir: -1 },
  // 11-20 Easy: learn timing with light obstacles
  { need: 6, pre: 2, speed: 96, dir: 1 },
  { need: 6, pre: 3, speed: 100, dir: -1 },
  { need: 7, pre: 2, speed: 104, dir: 1 },
  { need: 7, pre: 2, speed: 108, dir: -1 },
  { need: 7, pre: 3, speed: 112, dir: 1 },
  { need: 7, pre: 3, speed: 116, dir: -1 },
  { need: 7, pre: 3, speed: 120, dir: 1 },
  { need: 8, pre: 2, speed: 124, dir: -1 },
  { need: 8, pre: 3, speed: 128, dir: 1 },
  { need: 8, pre: 3, speed: 132, dir: -1 },
  // 21-30 Steady climb
  { need: 7, pre: 4, speed: 118, dir: 1 },
  { need: 8, pre: 3, speed: 134, dir: -1 },
  { need: 8, pre: 4, speed: 138, dir: 1 },
  { need: 8, pre: 4, speed: 142, dir: -1 },
  { need: 9, pre: 3, speed: 144, dir: 1 },
  { need: 9, pre: 4, speed: 148, dir: -1 },
  { need: 9, pre: 4, speed: 152, dir: 1 },
  { need: 9, pre: 4, speed: 156, dir: -1 },
  { need: 9, pre: 5, speed: 150, dir: 1 },
  { need: 10, pre: 4, speed: 158, dir: -1 },
  // 31-40 Mid game: tighter windows
  { need: 8, pre: 5, speed: 146, dir: 1 },
  { need: 9, pre: 5, speed: 154, dir: -1 },
  { need: 9, pre: 5, speed: 160, dir: 1 },
  { need: 10, pre: 4, speed: 162, dir: -1 },
  { need: 10, pre: 5, speed: 166, dir: 1 },
  { need: 10, pre: 5, speed: 170, dir: -1 },
  { need: 10, pre: 5, speed: 174, dir: 1 },
  { need: 10, pre: 6, speed: 168, dir: -1 },
  { need: 11, pre: 4, speed: 176, dir: 1 },
  { need: 11, pre: 5, speed: 178, dir: -1 },
  // 41-50 Hard: speed pressure
  { need: 9, pre: 6, speed: 172, dir: 1 },
  { need: 10, pre: 6, speed: 180, dir: -1 },
  { need: 10, pre: 6, speed: 184, dir: 1 },
  { need: 11, pre: 5, speed: 186, dir: -1 },
  { need: 11, pre: 6, speed: 188, dir: 1 },
  { need: 11, pre: 6, speed: 192, dir: -1 },
  { need: 11, pre: 6, speed: 196, dir: 1 },
  { need: 12, pre: 5, speed: 190, dir: -1 },
  { need: 12, pre: 6, speed: 194, dir: 1 },
  { need: 12, pre: 6, speed: 198, dir: -1 },
  // 51-60 Very hard: dense boards
  { need: 10, pre: 7, speed: 188, dir: 1 },
  { need: 11, pre: 7, speed: 196, dir: -1 },
  { need: 11, pre: 7, speed: 200, dir: 1 },
  { need: 12, pre: 6, speed: 202, dir: -1 },
  { need: 12, pre: 7, speed: 204, dir: 1 },
  { need: 12, pre: 7, speed: 208, dir: -1 },
  { need: 12, pre: 7, speed: 212, dir: 1 },
  { need: 12, pre: 7, speed: 216, dir: -1 },
  { need: 13, pre: 6, speed: 206, dir: 1 },
  { need: 13, pre: 6, speed: 214, dir: -1 },
  // 61-70 Expert: fast and crowded
  { need: 11, pre: 8, speed: 200, dir: 1 },
  { need: 12, pre: 7, speed: 218, dir: -1 },
  { need: 12, pre: 8, speed: 220, dir: 1 },
  { need: 12, pre: 8, speed: 224, dir: -1 },
  { need: 13, pre: 7, speed: 222, dir: 1 },
  { need: 13, pre: 7, speed: 226, dir: -1 },
  { need: 13, pre: 7, speed: 230, dir: 1 },
  { need: 13, pre: 7, speed: 234, dir: -1 },
  { need: 13, pre: 8, speed: 228, dir: 1 },
  { need: 13, pre: 8, speed: 232, dir: -1 },
  // 71-80 Elite: near-capacity boards
  { need: 12, pre: 8, speed: 226, dir: 1 },
  { need: 12, pre: 8, speed: 232, dir: -1 },
  { need: 13, pre: 7, speed: 236, dir: 1 },
  { need: 13, pre: 8, speed: 238, dir: -1 },
  { need: 13, pre: 8, speed: 240, dir: 1 },
  { need: 13, pre: 8, speed: 242, dir: -1 },
  { need: 14, pre: 7, speed: 236, dir: 1 },
  { need: 14, pre: 7, speed: 240, dir: -1 },
  { need: 14, pre: 7, speed: 244, dir: 1 },
  { need: 14, pre: 7, speed: 248, dir: -1 },
  // 81-90 Master: relentless pace
  { need: 12, pre: 9, speed: 234, dir: 1 },
  { need: 13, pre: 8, speed: 244, dir: -1 },
  { need: 13, pre: 8, speed: 248, dir: 1 },
  { need: 14, pre: 7, speed: 250, dir: -1 },
  { need: 14, pre: 7, speed: 252, dir: 1 },
  { need: 14, pre: 7, speed: 254, dir: -1 },
  { need: 14, pre: 7, speed: 256, dir: 1 },
  { need: 14, pre: 7, speed: 258, dir: -1 },
  { need: 15, pre: 6, speed: 252, dir: 1 },
  { need: 15, pre: 6, speed: 256, dir: -1 },
  // 91-100 Legend: milestone gauntlet
  { need: 13, pre: 8, speed: 250, dir: 1 },
  { need: 13, pre: 8, speed: 254, dir: -1 },
  { need: 14, pre: 7, speed: 258, dir: 1 },
  { need: 14, pre: 7, speed: 260, dir: -1 },
  { need: 14, pre: 7, speed: 262, dir: 1 },
  { need: 15, pre: 6, speed: 260, dir: -1 },
  { need: 15, pre: 6, speed: 264, dir: 1 },
  { need: 15, pre: 6, speed: 268, dir: -1 },
  { need: 15, pre: 6, speed: 272, dir: 1 },
  { need: 15, pre: 6, speed: 276, dir: -1 },
];

/**
 * Solver-proven repairs for legacy levels whose obstacle layout cannot host
 * the required knives. Only `pre` changes; every other legacy field is kept.
 */
export const FAIRNESS_FIXES: Readonly<Record<number, { readonly pre: number }>> = {
  59: { pre: 5 },
  60: { pre: 5 },
  61: { pre: 7 },
  63: { pre: 7 },
  64: { pre: 7 },
  69: { pre: 7 },
  70: { pre: 7 },
  71: { pre: 7 },
  72: { pre: 7 },
  74: { pre: 7 },
  75: { pre: 7 },
  76: { pre: 7 },
  81: { pre: 7 },
  82: { pre: 7 },
  83: { pre: 7 },
  89: { pre: 5 },
  90: { pre: 5 },
  91: { pre: 7 },
  92: { pre: 7 },
  96: { pre: 5 },
  97: { pre: 5 },
  98: { pre: 5 },
  99: { pre: 5 },
  100: { pre: 5 },
};

/** Room left between `pre` evenly spaced obstacles. */
function evenCapacity(pre: number): number {
  return gapCapacity(Array.from({ length: pre }, (_, index) => (index * 360) / pre));
}

/** Largest obstacle count at or below `pre` that can still host `need` knives. */
function repairPre(pre: number, need: number): number {
  let fixed = pre;
  while (fixed > 0 && evenCapacity(fixed) < need) fixed -= 1;
  return fixed;
}

function toLevel(spec: LevelSpec, index: number): KnifeThrowLevelData {
  const fix = FAIRNESS_FIXES[index];
  return {
    need: spec.need,
    pre: fix?.pre ?? spec.pre,
    speed: spec.speed,
    dir: spec.dir,
    target: spec.need,
    ...(fix ? { adjusted: true } : {}),
  };
}

/**
 * Legacy endless generator, ported 1:1: same seed hash, same LCG draw order,
 * so level 101+ always reproduces the legacy layout for the same index.
 */
export function generateEndless(index: number): KnifeThrowLevelData {
  const level = Math.max(101, Math.floor(index));
  const tier = level - CAMPAIGN_LEVELS;
  const rng = seededRng(levelSeed(level));
  const pick = <T>(arr: readonly [T, ...T[]]): T => arr[Math.floor(rng() * arr.length)] ?? arr[0];
  const speed = Math.min(320, 248 + tier * 1.8 + Math.floor(rng() * 18));
  const pre = clamp(5 + Math.floor(tier / 12) + Math.floor(rng() * 3), 5, 8);
  const need = clamp(11 + Math.floor(tier / 18) + Math.floor(rng() * 4), 11, 15);
  // Ensure a fair fit: (pre + need) * MIN_GAP < 360.
  let safePre = pre;
  let safeNeed = need;
  while ((safePre + safeNeed) * MIN_GAP >= 360) {
    if (safeNeed > 11) safeNeed -= 1;
    else safePre -= 1;
  }
  // Fairness repair: evenly spaced obstacles must still leave room for all knives.
  safePre = repairPre(safePre, safeNeed);
  const dir = pick([1, -1] as const);
  return {
    need: safeNeed,
    pre: safePre,
    speed: Math.round(speed),
    dir,
    target: safeNeed,
    endless: true,
  };
}

export const knifeThrowCampaign: LevelCampaign<KnifeThrowLevelData> = {
  gameId: "knife-throw",
  levels: staticLevels("knife-throw", LEGACY_LEVEL_DATA.map((spec, position) => toLevel(spec, position + 1)), {
    difficulty: difficultyFor,
  }),
  generate(index) {
    return {
      id: `knife-throw-${index}`,
      index,
      difficulty: 10,
      data: generateEndless(index),
    };
  },
};

export function levelConfig(index: number): KnifeThrowLevelData {
  return getLevel(knifeThrowCampaign, index).data;
}
