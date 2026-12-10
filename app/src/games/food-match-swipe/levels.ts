/*
 * Campaign data for food-match-swipe. Levels 1-100 are the handcrafted table
 * ported from Gaming/food-match-swipe.js (same order, targets, goals, moves and
 * seeds); 101+ is the legacy endless tuning driven by a deterministic seed.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { TYPES, dealLevel } from "./logic";

export interface FoodMatchLevel extends PuzzleLevelData {
  /** Index into FOODS that this level asks the player to collect. */
  target: number;
  /** How many target treats must be cleared. */
  goal: number;
  /** Move budget. */
  moves: number;
  /** Seed for the deterministic board deal. */
  seed: number;
}

interface LegacyLevel {
  id: number;
  target: number;
  goal: number;
  moves: number;
  seed: number;
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/food-match-swipe.js (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, target: 0, goal: 8, moves: 24, seed: 10007 },
  { id: 2, target: 1, goal: 8, moves: 24, seed: 374745503 },
  { id: 3, target: 2, goal: 9, moves: 24, seed: 749517351 },
  { id: 4, target: 3, goal: 9, moves: 23, seed: 1124313935 },
  { id: 5, target: 4, goal: 10, moves: 23, seed: 1499028919 },
  { id: 6, target: 0, goal: 10, moves: 23, seed: 60042 },
  { id: 7, target: 1, goal: 11, moves: 22, seed: 374830608 },
  { id: 8, target: 2, goal: 11, moves: 22, seed: 749598682 },
  { id: 9, target: 3, goal: 12, moves: 22, seed: 1124231388 },
  { id: 10, target: 4, goal: 12, moves: 21, seed: 1498945570 },
  { id: 11, target: 0, goal: 12, moves: 20, seed: 110077 },
  { id: 12, target: 1, goal: 12, moves: 20, seed: 374846117 },
  { id: 13, target: 2, goal: 13, moves: 20, seed: 749548361 },
  { id: 14, target: 3, goal: 13, moves: 20, seed: 1124144209 },
  { id: 15, target: 4, goal: 14, moves: 20, seed: 1499190429 },
  { id: 16, target: 0, goal: 14, moves: 19, seed: 160112 },
  { id: 17, target: 1, goal: 15, moves: 19, seed: 374669110 },
  { id: 18, target: 2, goal: 15, moves: 19, seed: 749629692 },
  { id: 19, target: 3, goal: 16, moves: 19, seed: 1124192678 },
  { id: 20, target: 4, goal: 16, moves: 19, seed: 1499108104 },
  { id: 21, target: 0, goal: 17, moves: 18, seed: 210147 },
  { id: 22, target: 1, goal: 17, moves: 18, seed: 374684747 },
  { id: 23, target: 2, goal: 18, moves: 18, seed: 749685875 },
  { id: 24, target: 3, goal: 18, moves: 18, seed: 1124113723 },
  { id: 25, target: 4, goal: 19, moves: 18, seed: 1499090939 },
  { id: 26, target: 0, goal: 16, moves: 18, seed: 2654241255 },
  { id: 27, target: 1, goal: 16, moves: 18, seed: 374503644 },
  { id: 28, target: 2, goal: 16, moves: 18, seed: 749242854 },
  { id: 29, target: 3, goal: 17, moves: 18, seed: 1124555400 },
  { id: 30, target: 4, goal: 17, moves: 18, seed: 1499269750 },
  { id: 31, target: 0, goal: 17, moves: 18, seed: 310217 },
  { id: 32, target: 1, goal: 18, moves: 18, seed: 374506833 },
  { id: 33, target: 2, goal: 18, moves: 18, seed: 749323925 },
  { id: 34, target: 3, goal: 18, moves: 17, seed: 1124468253 },
  { id: 35, target: 4, goal: 19, moves: 17, seed: 1499252449 },
  { id: 36, target: 0, goal: 19, moves: 17, seed: 360252 },
  { id: 37, target: 1, goal: 19, moves: 17, seed: 374587874 },
  { id: 38, target: 2, goal: 20, moves: 17, seed: 2996730809 },
  { id: 39, target: 3, goal: 20, moves: 17, seed: 3711023651 },
  { id: 40, target: 4, goal: 20, moves: 17, seed: 1499432284 },
  { id: 41, target: 0, goal: 21, moves: 17, seed: 1013494221 },
  { id: 42, target: 1, goal: 21, moves: 16, seed: 374345335 },
  { id: 43, target: 2, goal: 21, moves: 16, seed: 749363135 },
  { id: 44, target: 3, goal: 22, moves: 16, seed: 1124434151 },
  { id: 45, target: 4, goal: 22, moves: 16, seed: 1499414991 },
  { id: 46, target: 0, goal: 22, moves: 16, seed: 460322 },
  { id: 47, target: 1, goal: 23, moves: 16, seed: 2288399161 },
  { id: 48, target: 2, goal: 23, moves: 16, seed: 749443890 },
  { id: 49, target: 3, goal: 23, moves: 16, seed: 2137702166 },
  { id: 50, target: 4, goal: 24, moves: 15, seed: 1697697752 },
  { id: 51, target: 0, goal: 20, moves: 16, seed: 510357 },
  { id: 52, target: 1, goal: 20, moves: 16, seed: 374445853 },
  { id: 53, target: 2, goal: 20, moves: 16, seed: 2996019472 },
  { id: 54, target: 3, goal: 20, moves: 16, seed: 1124796873 },
  { id: 55, target: 4, goal: 21, moves: 16, seed: 1498544949 },
  { id: 56, target: 0, goal: 21, moves: 16, seed: 560392 },
  { id: 57, target: 1, goal: 21, moves: 16, seed: 707797196 },
  { id: 58, target: 2, goal: 21, moves: 16, seed: 748950612 },
  { id: 59, target: 3, goal: 22, moves: 16, seed: 3711782127 },
  { id: 60, target: 4, goal: 22, moves: 16, seed: 3345468945 },
  { id: 61, target: 0, goal: 22, moves: 15, seed: 610427 },
  { id: 62, target: 1, goal: 22, moves: 15, seed: 375328803 },
  { id: 63, target: 2, goal: 23, moves: 15, seed: 2995923066 },
  { id: 64, target: 3, goal: 23, moves: 15, seed: 2578227136 },
  { id: 65, target: 4, goal: 23, moves: 15, seed: 1498444307 },
  { id: 66, target: 0, goal: 23, moves: 15, seed: 660462 },
  { id: 67, target: 1, goal: 24, moves: 15, seed: 707964886 },
  { id: 68, target: 2, goal: 24, moves: 15, seed: 4127244397 },
  { id: 69, target: 3, goal: 24, moves: 15, seed: 1124711968 },
  { id: 70, target: 4, goal: 24, moves: 15, seed: 1698553324 },
  { id: 71, target: 0, goal: 25, moves: 14, seed: 3668753010 },
  { id: 72, target: 1, goal: 25, moves: 14, seed: 375167433 },
  { id: 73, target: 2, goal: 25, moves: 14, seed: 2995819356 },
  { id: 74, target: 3, goal: 25, moves: 14, seed: 2998122045 },
  { id: 75, target: 4, goal: 26, moves: 14, seed: 3345323208 },
  { id: 76, target: 0, goal: 24, moves: 14, seed: 2027322384 },
  { id: 77, target: 1, goal: 24, moves: 14, seed: 2288705515 },
  { id: 78, target: 2, goal: 24, moves: 14, seed: 2995806161 },
  { id: 79, target: 3, goal: 24, moves: 14, seed: 3711459003 },
  { id: 80, target: 4, goal: 24, moves: 14, seed: 1498786292 },
  { id: 81, target: 0, goal: 25, moves: 14, seed: 810567 },
  { id: 82, target: 1, goal: 25, moves: 14, seed: 3439103996 },
  { id: 83, target: 2, goal: 25, moves: 14, seed: 748708631 },
  { id: 84, target: 3, goal: 25, moves: 14, seed: 3711474990 },
  { id: 85, target: 4, goal: 25, moves: 14, seed: 1498768487 },
  { id: 86, target: 0, goal: 26, moves: 14, seed: 860602 },
  { id: 87, target: 1, goal: 26, moves: 14, seed: 1854327204 },
  { id: 88, target: 2, goal: 26, moves: 13, seed: 4127706521 },
  { id: 89, target: 3, goal: 26, moves: 13, seed: 3711555677 },
  { id: 90, target: 4, goal: 26, moves: 13, seed: 3601295339 },
  { id: 91, target: 0, goal: 27, moves: 13, seed: 910637 },
  { id: 92, target: 1, goal: 27, moves: 13, seed: 21826432 },
  { id: 93, target: 2, goal: 27, moves: 13, seed: 2996143496 },
  { id: 94, target: 3, goal: 27, moves: 13, seed: 1124953441 },
  { id: 95, target: 4, goal: 27, moves: 13, seed: 869182209 },
  { id: 96, target: 0, goal: 28, moves: 13, seed: 2654589201 },
  { id: 97, target: 1, goal: 28, moves: 13, seed: 2736026144 },
  { id: 98, target: 2, goal: 28, moves: 13, seed: 2133224059 },
  { id: 99, target: 3, goal: 28, moves: 13, seed: 2578073573 },
  { id: 100, target: 4, goal: 30, moves: 12, seed: 1126519759 },
];

export interface EndlessConfig {
  target: number;
  goal: number;
  moves: number;
  seed: number;
}

/** Legacy `generateEndlessLevel`: same tuning, fully seeded. */
export function endlessConfig(index: number): EndlessConfig {
  const tier = Math.max(1, index - CAMPAIGN_LEVELS);
  const target = (index - 1) % TYPES;
  const moves = Math.max(10, 14 - Math.floor(tier / 20));
  const goal = Math.min(40, 26 + Math.floor(tier / 4));
  const seed = ((index * 10007) ^ (tier * 2654435761) ^ (target * 374761393)) >>> 0;
  return { target, goal, moves, seed };
}

function toLevel(entry: LegacyLevel): FoodMatchLevel {
  return {
    target: entry.target,
    goal: entry.goal,
    moves: entry.moves,
    seed: entry.seed,
    objective: { type: "clear" },
    limits: { moves: entry.moves },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const foodMatchSwipeCampaign: LevelCampaign<FoodMatchLevel> = {
  gameId: "food-match-swipe",
  levels: staticLevels("food-match-swipe", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    const config = endlessConfig(index);
    /*
     * Keep the legacy endless tuning when the dealt board can reach it. Past
     * the point where the goal curve outruns the move budget, cap the goal at
     * what the greedy solver actually reached so every generated level stays
     * solvable (validated by levels.test.ts).
     */
    const reached = dealLevel(config.seed, config.target, config.goal, config.moves).reached;
    const goal = Math.max(1, Math.min(config.goal, reached));
    return {
      id: `food-match-swipe-${index}`,
      index,
      difficulty: 10,
      data: {
        target: config.target,
        goal,
        moves: config.moves,
        seed: config.seed,
        objective: { type: "clear" },
        limits: { moves: config.moves },
      },
    };
  },
};

export function levelConfig(index: number): FoodMatchLevel {
  return getLevel(foodMatchSwipeCampaign, index).data;
}
