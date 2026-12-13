/*
 * Campaign data for Counting Farm. Levels 1-100 are the handcrafted rounds
 * ported from Gaming/counting-farm.js; 101+ reuses the legacy endless
 * generator with a deterministic seed.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type CountingFarmLevel,
  type LegacyCountingFarmLevel,
  difficultyFor,
  generateEndlessLevel,
  normalizeLevel,
} from "./logic";

/* Ported verbatim from Gaming/counting-farm.js (100 handcrafted rounds). */
const LEGACY_LEVELS: readonly LegacyCountingFarmLevel[] = [
  { id: 1, target: null, animals: ["cow", "cow", "sheep"], options: [2, 3, 4], correct: 3, timer: 0, layout: 101 },
  { id: 2, target: null, animals: ["duck", "duck", "duck"], options: [2, 3, 4], correct: 3, timer: 0, layout: 102 },
  { id: 3, target: null, animals: ["pig", "chicken", "pig", "chicken"], options: [3, 4, 5], correct: 4, timer: 0, layout: 103 },
  { id: 4, target: null, animals: ["rabbit", "rabbit", "sheep"], options: [1, 2, 3], correct: 3, timer: 0, layout: 104 },
  { id: 5, target: null, animals: ["horse", "goat", "horse", "goat"], options: [3, 4, 5], correct: 4, timer: 0, layout: 105 },
  { id: 6, target: null, animals: ["chicken", "chicken", "chicken", "duck"], options: [3, 4, 5], correct: 4, timer: 0, layout: 106 },
  { id: 7, target: null, animals: ["cow", "pig", "sheep"], options: [2, 3, 4], correct: 3, timer: 0, layout: 107 },
  { id: 8, target: null, animals: ["duck", "duck", "rabbit", "rabbit"], options: [3, 4, 5], correct: 4, timer: 0, layout: 108 },
  { id: 9, target: null, animals: ["goat", "goat", "goat"], options: [2, 3, 4], correct: 3, timer: 0, layout: 109 },
  { id: 10, target: null, animals: ["horse", "cow", "pig", "sheep"], options: [3, 4, 5], correct: 4, timer: 0, layout: 110 },
  { id: 11, target: "cow", animals: ["cow", "cow", "sheep", "duck"], options: [1, 2, 3], correct: 2, timer: 0, layout: 111 },
  { id: 12, target: "duck", animals: ["duck", "pig", "duck", "pig", "duck"], options: [2, 3, 4], correct: 3, timer: 0, layout: 112 },
  { id: 13, target: null, animals: ["chicken", "rabbit", "chicken", "rabbit", "chicken"], options: [4, 5, 6], correct: 5, timer: 0, layout: 113 },
  { id: 14, target: "sheep", animals: ["sheep", "goat", "sheep", "goat"], options: [1, 2, 3], correct: 2, timer: 0, layout: 114 },
  { id: 15, target: "pig", animals: ["pig", "pig", "pig", "cow", "cow"], options: [2, 3, 4], correct: 3, timer: 0, layout: 115 },
  { id: 16, target: null, animals: ["horse", "horse", "duck", "duck", "duck"], options: [4, 5, 6], correct: 5, timer: 0, layout: 116 },
  { id: 17, target: "rabbit", animals: ["rabbit", "chicken", "rabbit", "chicken", "chicken"], options: [1, 2, 3], correct: 2, timer: 0, layout: 117 },
  { id: 18, target: "chicken", animals: ["chicken", "chicken", "cow", "cow", "sheep"], options: [1, 2, 3], correct: 2, timer: 0, layout: 118 },
  { id: 19, target: null, animals: ["goat", "pig", "goat", "pig", "goat"], options: [4, 5, 6], correct: 5, timer: 0, layout: 119 },
  { id: 20, target: "horse", animals: ["horse", "horse", "sheep", "sheep", "duck"], options: [1, 2, 3], correct: 2, timer: 0, layout: 120 },
  { id: 21, target: "cow", animals: ["cow", "cow", "cow", "pig", "sheep", "duck"], options: [2, 3, 4], correct: 3, timer: 0, layout: 121 },
  { id: 22, target: null, animals: ["rabbit", "rabbit", "chicken", "chicken", "goat", "goat"], options: [5, 6, 7], correct: 6, timer: 0, layout: 122 },
  { id: 23, target: "duck", animals: ["duck", "duck", "horse", "horse", "cow", "cow"], options: [1, 2, 3], correct: 2, timer: 0, layout: 123 },
  { id: 24, target: "sheep", animals: ["sheep", "sheep", "sheep", "pig", "pig", "chicken"], options: [2, 3, 4], correct: 3, timer: 0, layout: 124 },
  { id: 25, target: null, animals: ["goat", "rabbit", "duck", "cow", "horse", "pig"], options: [5, 6, 7], correct: 6, timer: 0, layout: 125 },
  { id: 26, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "duck", "duck"], options: [3, 4, 5], correct: 4, timer: 0, layout: 126 },
  { id: 27, target: "pig", animals: ["pig", "pig", "sheep", "sheep", "goat", "goat"], options: [1, 2, 3], correct: 2, timer: 0, layout: 127 },
  { id: 28, target: null, animals: ["horse", "horse", "horse", "rabbit", "rabbit", "cow"], options: [5, 6, 7], correct: 6, timer: 0, layout: 128 },
  { id: 29, target: "goat", animals: ["goat", "goat", "goat", "chicken", "duck", "pig"], options: [2, 3, 4], correct: 3, timer: 0, layout: 129 },
  { id: 30, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "sheep", "cow"], options: [3, 4, 5], correct: 4, timer: 0, layout: 130 },
  { id: 31, target: null, animals: ["duck", "duck", "pig", "pig", "horse", "horse"], options: [5, 6, 7], correct: 6, timer: 0, layout: 131 },
  { id: 32, target: "cow", animals: ["cow", "cow", "chicken", "chicken", "goat", "rabbit"], options: [1, 2, 3], correct: 2, timer: 0, layout: 132 },
  { id: 33, target: "horse", animals: ["horse", "horse", "horse", "sheep", "duck", "pig"], options: [2, 3, 4], correct: 3, timer: 0, layout: 133 },
  { id: 34, target: null, animals: ["chicken", "chicken", "chicken", "rabbit", "rabbit", "goat"], options: [5, 6, 7], correct: 6, timer: 0, layout: 134 },
  { id: 35, target: "sheep", animals: ["sheep", "sheep", "cow", "cow", "horse", "duck"], options: [1, 2, 3], correct: 2, timer: 0, layout: 135 },
  { id: 36, target: null, animals: ["pig", "pig", "pig", "chicken", "chicken", "rabbit", "goat"], options: [6, 7, 8], correct: 7, timer: 25, layout: 136 },
  { id: 37, target: "duck", animals: ["duck", "duck", "duck", "cow", "sheep", "horse", "pig"], options: [2, 3, 4], correct: 3, timer: 25, layout: 137 },
  { id: 38, target: "chicken", animals: ["chicken", "chicken", "rabbit", "rabbit", "goat", "goat", "duck"], options: [1, 2, 3], correct: 2, timer: 25, layout: 138 },
  { id: 39, target: null, animals: ["horse", "horse", "cow", "cow", "sheep", "sheep", "pig"], options: [6, 7, 8], correct: 7, timer: 25, layout: 139 },
  { id: 40, target: "goat", animals: ["goat", "goat", "goat", "goat", "chicken", "duck", "rabbit"], options: [3, 4, 5], correct: 4, timer: 25, layout: 140 },
  { id: 41, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "cow", "pig", "sheep", "horse"], options: [2, 3, 4], correct: 3, timer: 25, layout: 141 },
  { id: 42, target: null, animals: ["duck", "duck", "duck", "chicken", "chicken", "goat", "goat"], options: [6, 7, 8], correct: 7, timer: 25, layout: 142 },
  { id: 43, target: "pig", animals: ["pig", "pig", "pig", "pig", "horse", "cow", "sheep"], options: [3, 4, 5], correct: 4, timer: 25, layout: 143 },
  { id: 44, target: "cow", animals: ["cow", "cow", "cow", "rabbit", "duck", "chicken", "goat"], options: [2, 3, 4], correct: 3, timer: 25, layout: 144 },
  { id: 45, target: null, animals: ["sheep", "sheep", "horse", "horse", "pig", "pig", "duck"], options: [6, 7, 8], correct: 7, timer: 25, layout: 145 },
  { id: 46, target: "horse", animals: ["horse", "horse", "horse", "chicken", "rabbit", "goat", "cow"], options: [2, 3, 4], correct: 3, timer: 25, layout: 146 },
  { id: 47, target: "sheep", animals: ["sheep", "sheep", "sheep", "sheep", "duck", "pig", "chicken"], options: [3, 4, 5], correct: 4, timer: 25, layout: 147 },
  { id: 48, target: null, animals: ["rabbit", "rabbit", "goat", "goat", "cow", "cow", "horse"], options: [6, 7, 8], correct: 7, timer: 25, layout: 148 },
  { id: 49, target: "chicken", animals: ["chicken", "chicken", "chicken", "pig", "sheep", "duck", "horse"], options: [2, 3, 4], correct: 3, timer: 25, layout: 149 },
  { id: 50, target: "duck", animals: ["duck", "duck", "duck", "duck", "rabbit", "goat", "cow"], options: [3, 4, 5], correct: 4, timer: 25, layout: 150 },
  { id: 51, target: null, animals: ["cow", "cow", "pig", "pig", "sheep", "duck", "chicken", "horse"], options: [7, 8, 9], correct: 8, timer: 20, layout: 151 },
  { id: 52, target: "goat", animals: ["goat", "goat", "goat", "rabbit", "cow", "pig", "sheep", "duck"], options: [2, 3, 4], correct: 3, timer: 20, layout: 152 },
  { id: 53, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "chicken", "horse", "goat", "cow"], options: [3, 4, 5], correct: 4, timer: 20, layout: 153 },
  { id: 54, target: null, animals: ["pig", "pig", "sheep", "sheep", "duck", "duck", "chicken", "chicken"], options: [7, 8, 9], correct: 8, timer: 20, layout: 154 },
  { id: 55, target: "cow", animals: ["cow", "cow", "cow", "cow", "horse", "goat", "rabbit", "pig"], options: [3, 4, 5], correct: 4, timer: 20, layout: 155 },
  { id: 56, target: "sheep", animals: ["sheep", "sheep", "sheep", "duck", "chicken", "horse", "cow", "pig"], options: [2, 3, 4], correct: 3, timer: 20, layout: 156 },
  { id: 57, target: null, animals: ["goat", "goat", "goat", "rabbit", "rabbit", "duck", "chicken", "horse"], options: [7, 8, 9], correct: 8, timer: 20, layout: 157 },
  { id: 58, target: "pig", animals: ["pig", "pig", "pig", "pig", "pig", "cow", "sheep", "duck"], options: [4, 5, 6], correct: 5, timer: 20, layout: 158 },
  { id: 59, target: "chicken", animals: ["chicken", "chicken", "chicken", "horse", "goat", "rabbit", "cow", "sheep"], options: [2, 3, 4], correct: 3, timer: 20, layout: 159 },
  { id: 60, target: null, animals: ["duck", "duck", "duck", "pig", "pig", "chicken", "horse", "goat"], options: [7, 8, 9], correct: 8, timer: 20, layout: 160 },
  { id: 61, target: "horse", animals: ["horse", "horse", "horse", "horse", "rabbit", "cow", "sheep", "duck"], options: [3, 4, 5], correct: 4, timer: 20, layout: 161 },
  { id: 62, target: "duck", animals: ["duck", "duck", "duck", "chicken", "pig", "goat", "rabbit", "cow"], options: [2, 3, 4], correct: 3, timer: 20, layout: 162 },
  { id: 63, target: null, animals: ["sheep", "sheep", "cow", "cow", "horse", "horse", "pig", "chicken"], options: [7, 8, 9], correct: 8, timer: 20, layout: 163 },
  { id: 64, target: "goat", animals: ["goat", "goat", "goat", "goat", "goat", "rabbit", "duck", "sheep"], options: [4, 5, 6], correct: 5, timer: 20, layout: 164 },
  { id: 65, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "chicken", "horse", "pig", "cow", "duck"], options: [2, 3, 4], correct: 3, timer: 20, layout: 165 },
  { id: 66, target: null, animals: ["cow", "cow", "pig", "pig", "sheep", "sheep", "duck", "chicken", "horse"], options: [8, 9, 10], correct: 9, timer: 16, layout: 166 },
  { id: 67, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "goat", "rabbit", "cow", "pig", "sheep"], options: [3, 4, 5], correct: 4, timer: 16, layout: 167 },
  { id: 68, target: "cow", animals: ["cow", "cow", "cow", "duck", "horse", "goat", "rabbit", "chicken", "pig"], options: [2, 3, 4], correct: 3, timer: 16, layout: 168 },
  { id: 69, target: null, animals: ["rabbit", "rabbit", "rabbit", "goat", "goat", "chicken", "duck", "pig", "sheep"], options: [8, 9, 10], correct: 9, timer: 16, layout: 169 },
  { id: 70, target: "duck", animals: ["duck", "duck", "duck", "duck", "duck", "horse", "cow", "pig", "sheep"], options: [4, 5, 6], correct: 5, timer: 16, layout: 170 },
  { id: 71, target: "pig", animals: ["pig", "pig", "pig", "pig", "chicken", "goat", "rabbit", "horse", "cow"], options: [3, 4, 5], correct: 4, timer: 16, layout: 171 },
  { id: 72, target: null, animals: ["horse", "horse", "horse", "cow", "cow", "sheep", "duck", "chicken", "goat"], options: [8, 9, 10], correct: 9, timer: 16, layout: 172 },
  { id: 73, target: "sheep", animals: ["sheep", "sheep", "sheep", "rabbit", "pig", "duck", "chicken", "horse", "goat"], options: [2, 3, 4], correct: 3, timer: 16, layout: 173 },
  { id: 74, target: "goat", animals: ["goat", "goat", "goat", "goat", "cow", "pig", "sheep", "duck", "chicken"], options: [3, 4, 5], correct: 4, timer: 16, layout: 174 },
  { id: 75, target: null, animals: ["chicken", "chicken", "chicken", "rabbit", "rabbit", "horse", "horse", "cow", "pig"], options: [8, 9, 10], correct: 9, timer: 16, layout: 175 },
  { id: 76, target: "horse", animals: ["horse", "horse", "horse", "horse", "horse", "sheep", "duck", "goat", "rabbit"], options: [4, 5, 6], correct: 5, timer: 16, layout: 176 },
  { id: 77, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "cow", "pig", "chicken", "duck", "sheep"], options: [3, 4, 5], correct: 4, timer: 16, layout: 177 },
  { id: 78, target: null, animals: ["duck", "duck", "duck", "pig", "pig", "goat", "goat", "chicken", "horse"], options: [8, 9, 10], correct: 9, timer: 16, layout: 178 },
  { id: 79, target: "cow", animals: ["cow", "cow", "cow", "cow", "sheep", "rabbit", "duck", "chicken", "horse"], options: [3, 4, 5], correct: 4, timer: 16, layout: 179 },
  { id: 80, target: "chicken", animals: ["chicken", "chicken", "chicken", "pig", "goat", "rabbit", "cow", "sheep", "horse"], options: [2, 3, 4], correct: 3, timer: 16, layout: 180 },
  { id: 81, target: null, animals: ["cow", "cow", "pig", "pig", "sheep", "sheep", "duck", "duck", "chicken", "horse"], options: [9, 10, 11], correct: 10, timer: 13, layout: 181 },
  { id: 82, target: "pig", animals: ["pig", "pig", "pig", "pig", "pig", "goat", "rabbit", "cow", "chicken", "duck"], options: [4, 5, 6], correct: 5, timer: 13, layout: 182 },
  { id: 83, target: "sheep", animals: ["sheep", "sheep", "sheep", "sheep", "horse", "goat", "rabbit", "cow", "pig", "duck"], options: [3, 4, 5], correct: 4, timer: 13, layout: 183 },
  { id: 84, target: null, animals: ["chicken", "chicken", "chicken", "rabbit", "rabbit", "goat", "goat", "horse", "cow", "pig"], options: [9, 10, 11], correct: 10, timer: 13, layout: 184 },
  { id: 85, target: "duck", animals: ["duck", "duck", "duck", "duck", "sheep", "chicken", "horse", "goat", "rabbit", "cow"], options: [3, 4, 5], correct: 4, timer: 13, layout: 185 },
  { id: 86, target: "goat", animals: ["goat", "goat", "goat", "goat", "goat", "pig", "sheep", "duck", "chicken", "horse"], options: [4, 5, 6], correct: 5, timer: 13, layout: 186 },
  { id: 87, target: null, animals: ["horse", "horse", "horse", "cow", "cow", "pig", "sheep", "duck", "chicken", "rabbit"], options: [9, 10, 11], correct: 10, timer: 13, layout: 187 },
  { id: 88, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "goat", "chicken", "duck", "sheep", "pig", "cow"], options: [3, 4, 5], correct: 4, timer: 13, layout: 188 },
  { id: 89, target: "cow", animals: ["cow", "cow", "cow", "cow", "cow", "horse", "goat", "rabbit", "chicken", "duck"], options: [4, 5, 6], correct: 5, timer: 13, layout: 189 },
  { id: 90, target: null, animals: ["pig", "pig", "pig", "sheep", "sheep", "duck", "duck", "chicken", "horse", "goat"], options: [9, 10, 11], correct: 10, timer: 13, layout: 190 },
  { id: 91, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "rabbit", "cow", "pig", "sheep", "duck", "horse"], options: [3, 4, 5], correct: 4, timer: 13, layout: 191 },
  { id: 92, target: "horse", animals: ["horse", "horse", "horse", "horse", "horse", "goat", "rabbit", "chicken", "duck", "sheep"], options: [4, 5, 6], correct: 5, timer: 13, layout: 192 },
  { id: 93, target: null, animals: ["duck", "duck", "duck", "cow", "cow", "pig", "pig", "sheep", "chicken", "rabbit"], options: [9, 10, 11], correct: 10, timer: 13, layout: 193 },
  { id: 94, target: "sheep", animals: ["sheep", "sheep", "sheep", "sheep", "sheep", "goat", "horse", "cow", "pig", "duck"], options: [4, 5, 6], correct: 5, timer: 13, layout: 194 },
  { id: 95, target: "pig", animals: ["pig", "pig", "pig", "pig", "chicken", "rabbit", "goat", "horse", "cow", "sheep"], options: [3, 4, 5], correct: 4, timer: 13, layout: 195 },
  { id: 96, target: null, animals: ["cow", "cow", "cow", "pig", "pig", "sheep", "sheep", "duck", "chicken", "horse", "goat"], options: [10, 11, 12], correct: 11, timer: 11, layout: 196 },
  { id: 97, target: "duck", animals: ["duck", "duck", "duck", "duck", "duck", "rabbit", "cow", "pig", "sheep", "chicken", "horse"], options: [4, 5, 6], correct: 5, timer: 11, layout: 197 },
  { id: 98, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "rabbit", "goat", "chicken", "duck", "sheep", "pig", "cow"], options: [4, 5, 6], correct: 5, timer: 11, layout: 198 },
  { id: 99, target: null, animals: ["horse", "horse", "horse", "goat", "goat", "rabbit", "rabbit", "chicken", "duck", "sheep", "pig", "cow"], options: [11, 12, 13], correct: 12, timer: 11, layout: 199 },
  { id: 100, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "chicken", "chicken", "cow", "pig", "sheep", "duck", "horse", "goat"], options: [5, 6, 7], correct: 6, timer: 11, layout: 200 },
];

function toLevel(entry: LegacyCountingFarmLevel): CountingFarmLevel {
  return normalizeLevel(entry);
}

export const countingFarmCampaign: LevelCampaign<CountingFarmLevel> = {
  gameId: "counting-farm",
  levels: staticLevels("counting-farm", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    const levelNumber = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(index));
    return {
      id: `counting-farm-${String(levelNumber).padStart(3, "0")}`,
      index: levelNumber,
      difficulty: 10,
      data: generateEndlessLevel(levelNumber, levelNumber),
    };
  },
};

/** Level payload for a 1-based campaign index (static or generated). */
export function levelConfig(index: number): CountingFarmLevel {
  return getLevel(countingFarmCampaign, index).data;
}
