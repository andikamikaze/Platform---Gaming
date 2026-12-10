/*
 * Campaign data for number-hunt. Levels 1-100 are the handcrafted table
 * ported from Gaming/number-hunt.js; 101+ uses the deterministic endless
 * generator. Level payloads are plain serialisable data.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { type HuntLevelData, generateEndlessLevel } from "./logic";

export interface NumberHuntLevel extends PuzzleLevelData, HuntLevelData {}

interface LegacyLevel {
  id: number;
  min: number;
  max: number;
  attempts: number;
  secret: number;
}

/* Ported verbatim from Gaming/number-hunt.js (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, min: 1, max: 15, attempts: 6, secret: 9 },
  { id: 2, min: 1, max: 15, attempts: 5, secret: 4 },
  { id: 3, min: 1, max: 20, attempts: 6, secret: 17 },
  { id: 4, min: 1, max: 20, attempts: 6, secret: 6 },
  { id: 5, min: 1, max: 25, attempts: 6, secret: 21 },
  { id: 6, min: 1, max: 25, attempts: 6, secret: 11 },
  { id: 7, min: 1, max: 30, attempts: 6, secret: 3 },
  { id: 8, min: 1, max: 30, attempts: 6, secret: 24 },
  { id: 9, min: 1, max: 35, attempts: 7, secret: 28 },
  { id: 10, min: 1, max: 35, attempts: 7, secret: 15 },
  { id: 11, min: 1, max: 40, attempts: 7, secret: 37 },
  { id: 12, min: 1, max: 40, attempts: 7, secret: 12 },
  { id: 13, min: 1, max: 45, attempts: 7, secret: 29 },
  { id: 14, min: 1, max: 45, attempts: 7, secret: 41 },
  { id: 15, min: 1, max: 50, attempts: 7, secret: 7 },
  { id: 16, min: 1, max: 50, attempts: 7, secret: 33 },
  { id: 17, min: 1, max: 55, attempts: 7, secret: 48 },
  { id: 18, min: 1, max: 55, attempts: 7, secret: 19 },
  { id: 19, min: 1, max: 60, attempts: 7, secret: 52 },
  { id: 20, min: 1, max: 60, attempts: 7, secret: 25 },
  { id: 21, min: 10, max: 70, attempts: 7, secret: 44 },
  { id: 22, min: 1, max: 65, attempts: 7, secret: 58 },
  { id: 23, min: 1, max: 65, attempts: 7, secret: 14 },
  { id: 24, min: 1, max: 70, attempts: 7, secret: 63 },
  { id: 25, min: 1, max: 70, attempts: 7, secret: 36 },
  { id: 26, min: 5, max: 75, attempts: 7, secret: 22 },
  { id: 27, min: 1, max: 75, attempts: 7, secret: 69 },
  { id: 28, min: 1, max: 75, attempts: 7, secret: 47 },
  { id: 29, min: 1, max: 80, attempts: 7, secret: 8 },
  { id: 30, min: 1, max: 80, attempts: 7, secret: 73 },
  { id: 31, min: 1, max: 80, attempts: 7, secret: 55 },
  { id: 32, min: 10, max: 90, attempts: 7, secret: 31 },
  { id: 33, min: 1, max: 85, attempts: 7, secret: 77 },
  { id: 34, min: 1, max: 85, attempts: 7, secret: 42 },
  { id: 35, min: 1, max: 90, attempts: 7, secret: 16 },
  { id: 36, min: 1, max: 90, attempts: 7, secret: 84 },
  { id: 37, min: 1, max: 90, attempts: 7, secret: 59 },
  { id: 38, min: 5, max: 95, attempts: 7, secret: 71 },
  { id: 39, min: 1, max: 95, attempts: 7, secret: 23 },
  { id: 40, min: 1, max: 95, attempts: 7, secret: 88 },
  { id: 41, min: 1, max: 100, attempts: 7, secret: 64 },
  { id: 42, min: 1, max: 100, attempts: 7, secret: 27 },
  { id: 43, min: 1, max: 100, attempts: 7, secret: 91 },
  { id: 44, min: 1, max: 100, attempts: 7, secret: 13 },
  { id: 45, min: 1, max: 100, attempts: 7, secret: 76 },
  { id: 46, min: 1, max: 100, attempts: 7, secret: 38 },
  { id: 47, min: 1, max: 100, attempts: 7, secret: 52 },
  { id: 48, min: 1, max: 100, attempts: 7, secret: 85 },
  { id: 49, min: 1, max: 100, attempts: 7, secret: 19 },
  { id: 50, min: 1, max: 100, attempts: 7, secret: 67 },
  { id: 51, min: 10, max: 110, attempts: 7, secret: 54 },
  { id: 52, min: 1, max: 105, attempts: 7, secret: 93 },
  { id: 53, min: 1, max: 105, attempts: 7, secret: 32 },
  { id: 54, min: 1, max: 110, attempts: 7, secret: 101 },
  { id: 55, min: 1, max: 110, attempts: 7, secret: 46 },
  { id: 56, min: 1, max: 110, attempts: 7, secret: 78 },
  { id: 57, min: 5, max: 115, attempts: 7, secret: 62 },
  { id: 58, min: 1, max: 115, attempts: 7, secret: 109 },
  { id: 59, min: 1, max: 115, attempts: 7, secret: 24 },
  { id: 60, min: 1, max: 120, attempts: 7, secret: 87 },
  { id: 61, min: 1, max: 120, attempts: 7, secret: 35 },
  { id: 62, min: 1, max: 120, attempts: 7, secret: 113 },
  { id: 63, min: 10, max: 125, attempts: 7, secret: 68 },
  { id: 64, min: 1, max: 125, attempts: 7, secret: 17 },
  { id: 65, min: 1, max: 125, attempts: 7, secret: 96 },
  { id: 66, min: 1, max: 130, attempts: 8, secret: 121 },
  { id: 67, min: 1, max: 130, attempts: 8, secret: 43 },
  { id: 68, min: 1, max: 130, attempts: 8, secret: 74 },
  { id: 69, min: 1, max: 135, attempts: 8, secret: 128 },
  { id: 70, min: 1, max: 135, attempts: 8, secret: 56 },
  { id: 71, min: 5, max: 140, attempts: 8, secret: 99 },
  { id: 72, min: 1, max: 140, attempts: 8, secret: 21 },
  { id: 73, min: 1, max: 140, attempts: 8, secret: 134 },
  { id: 74, min: 1, max: 145, attempts: 8, secret: 67 },
  { id: 75, min: 1, max: 145, attempts: 8, secret: 118 },
  { id: 76, min: 10, max: 150, attempts: 8, secret: 39 },
  { id: 77, min: 1, max: 150, attempts: 8, secret: 142 },
  { id: 78, min: 1, max: 150, attempts: 8, secret: 83 },
  { id: 79, min: 1, max: 155, attempts: 8, secret: 26 },
  { id: 80, min: 1, max: 155, attempts: 8, secret: 147 },
  { id: 81, min: 1, max: 160, attempts: 8, secret: 53 },
  { id: 82, min: 1, max: 160, attempts: 8, secret: 131 },
  { id: 83, min: 5, max: 165, attempts: 8, secret: 112 },
  { id: 84, min: 1, max: 165, attempts: 8, secret: 72 },
  { id: 85, min: 1, max: 170, attempts: 8, secret: 158 },
  { id: 86, min: 1, max: 170, attempts: 8, secret: 34 },
  { id: 87, min: 1, max: 175, attempts: 8, secret: 94 },
  { id: 88, min: 1, max: 175, attempts: 8, secret: 163 },
  { id: 89, min: 10, max: 180, attempts: 8, secret: 47 },
  { id: 90, min: 1, max: 180, attempts: 8, secret: 139 },
  { id: 91, min: 1, max: 185, attempts: 8, secret: 171 },
  { id: 92, min: 1, max: 185, attempts: 8, secret: 66 },
  { id: 93, min: 1, max: 190, attempts: 8, secret: 124 },
  { id: 94, min: 1, max: 190, attempts: 8, secret: 183 },
  { id: 95, min: 5, max: 195, attempts: 8, secret: 81 },
  { id: 96, min: 1, max: 195, attempts: 8, secret: 152 },
  { id: 97, min: 1, max: 200, attempts: 8, secret: 29 },
  { id: 98, min: 1, max: 200, attempts: 8, secret: 177 },
  { id: 99, min: 1, max: 200, attempts: 8, secret: 108 },
  { id: 100, min: 1, max: 200, attempts: 8, secret: 164 },
];

function toLevel(entry: LegacyLevel): NumberHuntLevel {
  return {
    min: entry.min,
    max: entry.max,
    attempts: entry.attempts,
    secret: entry.secret,
    objective: { type: "target-score", target: entry.secret },
    limits: { moves: entry.attempts },
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const numberHuntCampaign: LevelCampaign<NumberHuntLevel> = {
  gameId: "number-hunt",
  levels: staticLevels("number-hunt", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    const level = generateEndlessLevel(index);
    return {
      id: `number-hunt-${index}`,
      index,
      difficulty: 10,
      data: {
        ...level,
        objective: { type: "target-score", target: level.secret },
        limits: { moves: level.attempts },
      },
    };
  },
};

export function levelConfig(index: number): NumberHuntLevel {
  return getLevel(numberHuntCampaign, index).data;
}
