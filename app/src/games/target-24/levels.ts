/*
 * Campaign data for target-24. Levels 1-100 are the handcrafted puzzles
 * ported verbatim from Gaming/target-24.js; 101+ uses the deterministic
 * endless generator from the same file. Level payloads are plain
 * serialisable data.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { TARGET, TIME_LIMIT_SECONDS, generateEndlessPuzzle } from "./logic";

export interface Target24Level extends PuzzleLevelData {
  /** The four starting numbers; merge them all into exactly 24. */
  numbers: number[];
}

interface LegacyLevel {
  id: number;
  nums: number[];
}

/* Ported verbatim from Gaming/target-24.js. */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, nums: [2, 3, 9, 3] },
  { id: 2, nums: [5, 2, 5, 3] },
  { id: 3, nums: [6, 5, 1, 3] },
  { id: 4, nums: [3, 2, 4, 1] },
  { id: 5, nums: [2, 1, 9, 6] },
  { id: 6, nums: [6, 4, 1, 1] },
  { id: 7, nums: [6, 5, 2, 6] },
  { id: 8, nums: [6, 5, 3, 4] },
  { id: 9, nums: [6, 3, 2, 1] },
  { id: 10, nums: [4, 2, 5, 2] },
  { id: 11, nums: [7, 2, 3, 2] },
  { id: 12, nums: [2, 5, 2, 2] },
  { id: 13, nums: [2, 2, 6, 7] },
  { id: 14, nums: [1, 4, 4, 5] },
  { id: 15, nums: [5, 2, 3, 8] },
  { id: 16, nums: [5, 2, 6, 3] },
  { id: 17, nums: [5, 2, 5, 4] },
  { id: 18, nums: [1, 7, 1, 2] },
  { id: 19, nums: [6, 1, 5, 1] },
  { id: 20, nums: [2, 3, 2, 6] },
  { id: 21, nums: [6, 2, 2, 5] },
  { id: 22, nums: [5, 3, 2, 7] },
  { id: 23, nums: [4, 6, 6, 2] },
  { id: 24, nums: [1, 9, 2, 7] },
  { id: 25, nums: [1, 8, 2, 8] },
  { id: 26, nums: [5, 3, 2, 3] },
  { id: 27, nums: [2, 4, 5, 6] },
  { id: 28, nums: [3, 1, 7, 3] },
  { id: 29, nums: [2, 4, 6, 4] },
  { id: 30, nums: [1, 5, 2, 7] },
  { id: 31, nums: [5, 9, 1, 2] },
  { id: 32, nums: [4, 4, 6, 4] },
  { id: 33, nums: [1, 6, 2, 5] },
  { id: 34, nums: [3, 7, 7, 2] },
  { id: 35, nums: [8, 4, 1, 12] },
  { id: 36, nums: [1, 4, 9, 8] },
  { id: 37, nums: [8, 3, 4, 9] },
  { id: 38, nums: [5, 12, 7, 1] },
  { id: 39, nums: [6, 8, 5, 6] },
  { id: 40, nums: [9, 2, 3, 5] },
  { id: 41, nums: [2, 5, 4, 11] },
  { id: 42, nums: [13, 2, 7, 2] },
  { id: 43, nums: [7, 9, 3, 5] },
  { id: 44, nums: [6, 9, 9, 4] },
  { id: 45, nums: [5, 3, 8, 4] },
  { id: 46, nums: [1, 3, 3, 8] },
  { id: 47, nums: [1, 8, 5, 1] },
  { id: 48, nums: [5, 1, 8, 8] },
  { id: 49, nums: [5, 1, 8, 3] },
  { id: 50, nums: [2, 1, 7, 4] },
  { id: 51, nums: [10, 3, 1, 2] },
  { id: 52, nums: [7, 9, 1, 5] },
  { id: 53, nums: [5, 6, 1, 8] },
  { id: 54, nums: [4, 1, 4, 7] },
  { id: 55, nums: [4, 2, 7, 3] },
  { id: 56, nums: [10, 5, 3, 6] },
  { id: 57, nums: [6, 10, 2, 4] },
  { id: 58, nums: [8, 1, 4, 1] },
  { id: 59, nums: [2, 2, 10, 10] },
  { id: 60, nums: [3, 12, 2, 1] },
  { id: 61, nums: [5, 8, 2, 2] },
  { id: 62, nums: [1, 6, 9, 4] },
  { id: 63, nums: [8, 3, 9, 9] },
  { id: 64, nums: [8, 9, 1, 7] },
  { id: 65, nums: [12, 2, 1, 2] },
  { id: 66, nums: [8, 8, 4, 9] },
  { id: 67, nums: [4, 1, 5, 9] },
  { id: 68, nums: [3, 13, 6, 1] },
  { id: 69, nums: [10, 4, 3, 12] },
  { id: 70, nums: [6, 12, 13, 7] },
  { id: 71, nums: [7, 3, 11, 11] },
  { id: 72, nums: [5, 8, 3, 12] },
  { id: 73, nums: [11, 11, 11, 12] },
  { id: 74, nums: [9, 12, 8, 7] },
  { id: 75, nums: [10, 9, 1, 7] },
  { id: 76, nums: [2, 8, 5, 12] },
  { id: 77, nums: [11, 8, 8, 4] },
  { id: 78, nums: [8, 6, 13, 10] },
  { id: 79, nums: [9, 6, 8, 2] },
  { id: 80, nums: [12, 6, 3, 10] },
  { id: 81, nums: [5, 13, 2, 10] },
  { id: 82, nums: [1, 7, 12, 2] },
  { id: 83, nums: [2, 6, 9, 3] },
  { id: 84, nums: [12, 5, 11, 6] },
  { id: 85, nums: [2, 10, 4, 12] },
  { id: 86, nums: [7, 12, 8, 11] },
  { id: 87, nums: [5, 10, 11, 11] },
  { id: 88, nums: [8, 12, 13, 9] },
  { id: 89, nums: [12, 5, 10, 1] },
  { id: 90, nums: [8, 12, 12, 1] },
  { id: 91, nums: [10, 7, 3, 10] },
  { id: 92, nums: [4, 12, 11, 3] },
  { id: 93, nums: [4, 11, 5, 1] },
  { id: 94, nums: [8, 7, 2, 11] },
  { id: 95, nums: [10, 1, 13, 9] },
  { id: 96, nums: [5, 6, 12, 2] },
  { id: 97, nums: [1, 5, 12, 11] },
  { id: 98, nums: [8, 9, 2, 11] },
  { id: 99, nums: [7, 6, 12, 3] },
  { id: 100, nums: [3, 6, 11, 10] },
];

function toLevel(entry: LegacyLevel): Target24Level {
  return {
    numbers: [...entry.nums],
    objective: { type: "merge", target: TARGET },
    limits: { timeSeconds: TIME_LIMIT_SECONDS },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, Math.ceil(index / 10)));
}

export const target24Campaign: LevelCampaign<Target24Level> = {
  gameId: "target-24",
  levels: staticLevels("target-24", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `target-24-${index}`,
      index,
      difficulty: 10,
      data: {
        numbers: generateEndlessPuzzle(index),
        objective: { type: "merge", target: TARGET },
        limits: { timeSeconds: TIME_LIMIT_SECONDS },
      },
    };
  },
};

export function levelConfig(index: number): Target24Level {
  return getLevel(target24Campaign, index).data;
}
