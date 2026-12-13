/*
 * Campaign data for Block Pop.
 *
 * Levels 1-100 come from Gaming/block-pop.js: same order, moves, color count,
 * seeds and goal shape (score / collect color). The legacy file already ships
 * 100 static levels, so none had to be invented.
 *
 * Two deliberate migration fixes:
 * 1. Determinism: the legacy game mixed Math.random() into the board seed for
 *    replay variety. Here the level seed is used as-is, so a level always
 *    deals the same board.
 * 2. Reachable goals: above roughly level 19 the legacy score targets were far
 *    beyond what the legacy scoring rule can produce in the given moves (the
 *    old curve multiplies targets x13 while cutting moves from 22 to 12).
 *    Those targets were recalibrated with the ported solver, keeping the goal
 *    type and collect color, and every level stores a verified tap sequence.
 *
 * Each level keeps a `solution` (row-major cell indexes) that replaySolution()
 * checks against the real rules; levels.test.ts validates the whole campaign.
 */
import {
  COLORS,
  type BlockPopGoal,
  type ColorId,
  applyTap,
  createSeededRandom,
  createState,
  goalsMet,
  greedyRun,
  nextRandom,
} from "./logic";
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";

export interface BlockPopLevel extends PuzzleLevelData {
  moves: number;
  colors: number;
  goals: BlockPopGoal[];
  seed: number;
  /** Verified tap sequence (row-major cell indexes) that completes the goals. */
  solution: number[];
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  moves: number;
  colors: number;
  seed: number;
  goals: BlockPopGoal[];
  solution: number[];
}

/* Ported from Gaming/block-pop.js; goals recalibrated where the legacy value was unreachable. */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, moves: 22, colors: 4, seed: 101, goals: [{ type: "score", value: 1120 }], solution: [60, 33, 46, 45, 48, 66, 1] },
  { id: 2, moves: 22, colors: 4, seed: 102, goals: [{ type: "score", value: 1240 }], solution: [22, 61, 22, 49] },
  { id: 3, moves: 22, colors: 4, seed: 103, goals: [{ type: "collect", color: "red", value: 15 }], solution: [2, 28, 25, 15] },
  { id: 4, moves: 21, colors: 4, seed: 104, goals: [{ type: "score", value: 1480 }], solution: [51, 37, 26, 53, 8] },
  { id: 5, moves: 21, colors: 4, seed: 105, goals: [{ type: "score", value: 1600 }], solution: [11, 10, 51, 28, 10, 34] },
  { id: 6, moves: 21, colors: 4, seed: 106, goals: [{ type: "collect", color: "yellow", value: 17 }], solution: [13, 16, 7] },
  { id: 7, moves: 20, colors: 4, seed: 107, goals: [{ type: "score", value: 1840 }], solution: [30, 28, 37, 50, 49, 67, 58] },
  { id: 8, moves: 20, colors: 4, seed: 108, goals: [{ type: "score", value: 1960 }], solution: [38, 5, 65, 8, 26, 55, 27, 40] },
  { id: 9, moves: 20, colors: 4, seed: 109, goals: [{ type: "collect", color: "blue", value: 18 }], solution: [45, 5, 28, 2, 44, 40, 41, 2, 12, 5, 5] },
  { id: 10, moves: 19, colors: 4, seed: 110, goals: [{ type: "score", value: 2200 }], solution: [58, 36, 39, 72, 75, 57, 11] },
  { id: 11, moves: 19, colors: 4, seed: 111, goals: [{ type: "score", value: 2320 }], solution: [40, 22, 6, 13, 13, 29, 31, 3, 1] },
  { id: 12, moves: 19, colors: 4, seed: 112, goals: [{ type: "score", value: 2440 }, { type: "collect", color: "yellow", value: 15 }], solution: [3, 31, 38, 67, 12, 38, 6, 3] },
  { id: 13, moves: 19, colors: 4, seed: 113, goals: [{ type: "score", value: 2560 }], solution: [20, 21, 29, 39, 57, 66, 75] },
  { id: 14, moves: 19, colors: 4, seed: 114, goals: [{ type: "collect", color: "green", value: 20 }], solution: [38, 20, 36, 57, 47, 7, 63] },
  { id: 15, moves: 19, colors: 4, seed: 115, goals: [{ type: "score", value: 2800 }], solution: [61, 21, 21, 28, 46, 34] },
  { id: 16, moves: 18, colors: 4, seed: 116, goals: [{ type: "score", value: 2920 }, { type: "collect", color: "red", value: 17 }], solution: [31, 20, 66, 38, 38, 28, 43, 70, 60, 0] },
  { id: 17, moves: 18, colors: 4, seed: 117, goals: [{ type: "score", value: 3040 }], solution: [38, 13, 40, 47, 20, 22, 31] },
  { id: 18, moves: 18, colors: 4, seed: 118, goals: [{ type: "collect", color: "blue", value: 22 }], solution: [32, 67, 23, 38, 59, 47, 10, 1, 19, 2] },
  { id: 19, moves: 18, colors: 5, seed: 119, goals: [{ type: "score", value: 3280 }], solution: [29, 47, 63, 0, 18, 8, 26, 3, 72, 2, 11, 58, 12, 30, 25, 34, 31] },
  { id: 20, moves: 18, colors: 5, seed: 120, goals: [{ type: "score", value: 1270 }, { type: "collect", color: "purple", value: 13 }], solution: [15, 10, 29, 9, 46, 6, 24, 24, 51, 10] },
  { id: 21, moves: 17, colors: 5, seed: 121, goals: [{ type: "score", value: 1280 }], solution: [41, 51, 33, 43, 50, 79, 69, 28, 1, 2] },
  { id: 22, moves: 17, colors: 5, seed: 122, goals: [{ type: "collect", color: "yellow", value: 24 }], solution: [62, 19, 16, 23, 34, 24, 39, 61, 55, 58, 5, 3, 2, 30, 10, 29, 1] },
  { id: 23, moves: 17, colors: 5, seed: 123, goals: [{ type: "score", value: 2510 }], solution: [40, 60, 51, 63, 69, 1, 49, 28, 31, 46] },
  { id: 24, moves: 17, colors: 5, seed: 124, goals: [{ type: "score", value: 3880 }, { type: "collect", color: "green", value: 21 }], solution: [20, 19, 2, 20, 20, 40, 32, 38, 47, 38, 56, 77, 19, 20] },
  { id: 25, moves: 17, colors: 5, seed: 125, goals: [{ type: "score", value: 4000 }], solution: [19, 28, 31, 40, 31, 18, 64, 27, 46, 64, 55, 48, 22, 22, 75] },
  { id: 26, moves: 17, colors: 5, seed: 126, goals: [{ type: "score", value: 1650 }], solution: [32, 51, 31, 31, 39, 49, 13, 11, 20, 32] },
  { id: 27, moves: 17, colors: 5, seed: 127, goals: [{ type: "score", value: 1660 }, { type: "collect", color: "yellow", value: 16 }], solution: [25, 38, 39, 40, 26, 7, 32, 31, 43, 49] },
  { id: 28, moves: 17, colors: 5, seed: 128, goals: [{ type: "collect", color: "blue", value: 23 }], solution: [0, 42, 49, 46, 14, 65, 1, 1, 23, 5, 57, 12] },
  { id: 29, moves: 17, colors: 5, seed: 129, goals: [{ type: "score", value: 1880 }], solution: [7, 69, 33, 69, 34, 43, 43, 43, 15, 29] },
  { id: 30, moves: 17, colors: 5, seed: 130, goals: [{ type: "score", value: 2500 }, { type: "collect", color: "purple", value: 14 }], solution: [23, 48, 1, 26, 35, 5, 24, 2, 33, 2, 51, 41, 8, 59] },
  { id: 31, moves: 17, colors: 5, seed: 131, goals: [{ type: "collect", color: "red", value: 24 }], solution: [23, 23, 6, 8, 24, 0, 32, 3] },
  { id: 32, moves: 17, colors: 5, seed: 132, goals: [{ type: "score", value: 1450 }], solution: [62, 33, 42, 69, 56, 50, 58, 39, 57, 1] },
  { id: 33, moves: 17, colors: 5, seed: 133, goals: [{ type: "score", value: 1940 }, { type: "collect", color: "blue", value: 13 }], solution: [70, 23, 52, 32, 11, 13, 1, 29, 20, 38, 1] },
  { id: 34, moves: 16, colors: 5, seed: 134, goals: [{ type: "collect", color: "green", value: 25 }], solution: [65, 60, 0, 33, 52, 24, 45, 0, 1] },
  { id: 35, moves: 16, colors: 5, seed: 135, goals: [{ type: "score", value: 840 }], solution: [23, 57, 22, 4, 31, 64, 3, 12, 14] },
  { id: 36, moves: 16, colors: 5, seed: 136, goals: [{ type: "score", value: 2370 }, { type: "collect", color: "red", value: 13 }], solution: [70, 68, 48, 31, 10, 2, 20, 22, 32, 28, 58, 0, 0] },
  { id: 37, moves: 16, colors: 5, seed: 137, goals: [{ type: "collect", color: "yellow", value: 13 }], solution: [6, 16, 5, 10, 10] },
  { id: 38, moves: 16, colors: 5, seed: 138, goals: [{ type: "score", value: 1170 }], solution: [70, 33, 23, 40, 53, 53, 80, 39] },
  { id: 39, moves: 16, colors: 5, seed: 139, goals: [{ type: "score", value: 1000 }, { type: "collect", color: "green", value: 14 }], solution: [74, 42, 38, 57, 27, 27, 12, 12] },
  { id: 40, moves: 16, colors: 5, seed: 140, goals: [{ type: "collect", color: "purple", value: 12 }], solution: [62, 44, 4, 3] },
  { id: 41, moves: 16, colors: 5, seed: 141, goals: [{ type: "score", value: 1290 }], solution: [68, 5, 23, 42, 52, 78, 79, 49, 3, 12] },
  { id: 42, moves: 15, colors: 5, seed: 142, goals: [{ type: "score", value: 2980 }, { type: "collect", color: "yellow", value: 19 }], solution: [14, 14, 5, 59, 23, 59, 49, 49, 67, 28, 64] },
  { id: 43, moves: 15, colors: 5, seed: 143, goals: [{ type: "collect", color: "blue", value: 14 }], solution: [1, 23, 1, 42, 58] },
  { id: 44, moves: 15, colors: 5, seed: 144, goals: [{ type: "score", value: 850 }], solution: [1, 10, 22, 1, 13, 5, 14, 19] },
  { id: 45, moves: 15, colors: 5, seed: 145, goals: [{ type: "score", value: 1870 }, { type: "collect", color: "purple", value: 15 }], solution: [10, 3, 18, 3, 30, 40, 58, 11, 15, 32, 8, 53] },
  { id: 46, moves: 15, colors: 5, seed: 146, goals: [{ type: "collect", color: "red", value: 29 }], solution: [36, 15, 9, 16, 6, 61, 33, 0, 6, 6, 0, 4, 5, 23] },
  { id: 47, moves: 15, colors: 5, seed: 147, goals: [{ type: "score", value: 1480 }], solution: [32, 12, 21, 59, 50, 59, 6] },
  { id: 48, moves: 15, colors: 5, seed: 148, goals: [{ type: "score", value: 1830 }, { type: "collect", color: "blue", value: 13 }], solution: [52, 33, 60, 23, 3, 21, 21, 48, 14, 32, 14] },
  { id: 49, moves: 15, colors: 5, seed: 149, goals: [{ type: "collect", color: "green", value: 12 }], solution: [14, 3, 20, 19] },
  { id: 50, moves: 14, colors: 5, seed: 150, goals: [{ type: "score", value: 1880 }], solution: [69, 6, 24, 33, 31, 49, 21, 18, 0] },
  { id: 51, moves: 15, colors: 5, seed: 151, goals: [{ type: "score", value: 1900 }], solution: [20, 62, 32, 40, 51, 49, 15, 3, 3, 47] },
  { id: 52, moves: 15, colors: 5, seed: 152, goals: [{ type: "score", value: 2100 }, { type: "collect", color: "yellow", value: 14 }], solution: [25, 5, 7, 52, 9, 54, 59, 6, 51, 58] },
  { id: 53, moves: 15, colors: 5, seed: 153, goals: [{ type: "score", value: 1880 }], solution: [21, 63, 23, 5, 39, 50, 50, 31, 47, 31, 37] },
  { id: 54, moves: 15, colors: 5, seed: 154, goals: [{ type: "score", value: 1310 }, { type: "collect", color: "green", value: 16 }], solution: [31, 49, 4, 28, 3, 3, 12, 30, 4] },
  { id: 55, moves: 15, colors: 5, seed: 155, goals: [{ type: "score", value: 1230 }], solution: [10, 19, 6, 12, 14, 41, 32] },
  { id: 56, moves: 15, colors: 5, seed: 156, goals: [{ type: "score", value: 1460 }, { type: "collect", color: "red", value: 11 }], solution: [36, 69, 42, 69, 67, 30, 7, 59, 61, 70, 6, 5, 23] },
  { id: 57, moves: 15, colors: 5, seed: 157, goals: [{ type: "score", value: 1500 }], solution: [41, 20, 48, 37, 37, 11, 20, 8, 30] },
  { id: 58, moves: 15, colors: 5, seed: 158, goals: [{ type: "score", value: 1080 }, { type: "collect", color: "blue", value: 18 }], solution: [6, 56, 12, 61, 66, 2, 6, 15] },
  { id: 59, moves: 15, colors: 5, seed: 159, goals: [{ type: "score", value: 2070 }], solution: [55, 56, 65, 55, 48, 38, 22, 14, 6, 10] },
  { id: 60, moves: 15, colors: 5, seed: 160, goals: [{ type: "score", value: 1810 }, { type: "collect", color: "purple", value: 13 }], solution: [42, 32, 2, 78, 31, 40, 13, 49, 43, 21, 26, 30, 3] },
  { id: 61, moves: 14, colors: 5, seed: 161, goals: [{ type: "score", value: 1740 }], solution: [58, 18, 14, 23, 3, 3, 34, 6, 15, 3] },
  { id: 62, moves: 14, colors: 5, seed: 162, goals: [{ type: "score", value: 1380 }, { type: "collect", color: "yellow", value: 8 }], solution: [24, 59, 5, 23, 68, 59, 4, 27, 5] },
  { id: 63, moves: 14, colors: 5, seed: 163, goals: [{ type: "score", value: 1300 }], solution: [6, 16, 24, 31, 54, 40, 27, 1] },
  { id: 64, moves: 14, colors: 5, seed: 164, goals: [{ type: "score", value: 830 }, { type: "collect", color: "green", value: 14 }], solution: [42, 66, 6, 7, 64, 25, 5] },
  { id: 65, moves: 14, colors: 5, seed: 165, goals: [{ type: "score", value: 980 }], solution: [65, 55, 57, 12, 65, 30, 36, 31, 65, 64, 3] },
  { id: 66, moves: 14, colors: 5, seed: 166, goals: [{ type: "score", value: 1380 }, { type: "collect", color: "red", value: 13 }], solution: [26, 39, 22, 31, 3, 12, 31, 4, 23] },
  { id: 67, moves: 14, colors: 5, seed: 167, goals: [{ type: "score", value: 910 }], solution: [38, 24, 6, 33, 16, 22, 13, 22] },
  { id: 68, moves: 14, colors: 5, seed: 168, goals: [{ type: "score", value: 1380 }, { type: "collect", color: "blue", value: 12 }], solution: [19, 48, 4, 55, 10, 16, 2, 0, 0, 24] },
  { id: 69, moves: 14, colors: 5, seed: 169, goals: [{ type: "score", value: 890 }], solution: [56, 24, 65, 32, 19, 41, 32, 32, 7] },
  { id: 70, moves: 14, colors: 5, seed: 170, goals: [{ type: "score", value: 2010 }, { type: "collect", color: "purple", value: 13 }], solution: [6, 57, 4, 31, 13, 20, 29, 38, 32, 36, 41, 22, 24] },
  { id: 71, moves: 13, colors: 5, seed: 171, goals: [{ type: "score", value: 970 }], solution: [17, 61, 53, 5, 23, 11, 2, 11] },
  { id: 72, moves: 13, colors: 5, seed: 172, goals: [{ type: "score", value: 960 }, { type: "collect", color: "yellow", value: 10 }], solution: [57, 20, 5, 69, 15, 33, 24, 20, 20] },
  { id: 73, moves: 13, colors: 5, seed: 173, goals: [{ type: "score", value: 1510 }], solution: [35, 23, 50, 41, 50, 15] },
  { id: 74, moves: 13, colors: 5, seed: 174, goals: [{ type: "score", value: 1480 }, { type: "collect", color: "green", value: 19 }], solution: [65, 48, 48, 57, 1, 20, 28, 36, 46] },
  { id: 75, moves: 13, colors: 5, seed: 175, goals: [{ type: "score", value: 1060 }], solution: [38, 21, 30, 39, 32, 50, 32, 4, 4] },
  { id: 76, moves: 13, colors: 5, seed: 176, goals: [{ type: "score", value: 800 }, { type: "collect", color: "red", value: 13 }], solution: [22, 10, 1, 12, 37, 26, 19] },
  { id: 77, moves: 13, colors: 5, seed: 177, goals: [{ type: "score", value: 780 }], solution: [46, 73, 32, 63, 72, 4, 4] },
  { id: 78, moves: 13, colors: 5, seed: 178, goals: [{ type: "score", value: 1670 }, { type: "collect", color: "blue", value: 13 }, { type: "collect", color: "purple", value: 15 }], solution: [13, 66, 2, 2, 31, 16, 59, 49, 58] },
  { id: 79, moves: 13, colors: 5, seed: 179, goals: [{ type: "score", value: 1380 }, { type: "collect", color: "green", value: 13 }], solution: [40, 2, 12, 24, 6, 21, 2, 29, 1, 32, 5, 1] },
  { id: 80, moves: 13, colors: 5, seed: 180, goals: [{ type: "score", value: 1440 }], solution: [56, 6, 74, 2, 68, 4, 47, 13] },
  { id: 81, moves: 13, colors: 5, seed: 181, goals: [{ type: "score", value: 890 }, { type: "collect", color: "red", value: 12 }, { type: "collect", color: "blue", value: 13 }], solution: [12, 42, 21, 3, 39, 49, 15] },
  { id: 82, moves: 13, colors: 5, seed: 182, goals: [{ type: "score", value: 940 }, { type: "collect", color: "yellow", value: 15 }], solution: [39, 19, 29, 55, 57, 50, 59, 0] },
  { id: 83, moves: 13, colors: 5, seed: 183, goals: [{ type: "score", value: 1150 }], solution: [79, 34, 4, 52, 8] },
  { id: 84, moves: 13, colors: 5, seed: 184, goals: [{ type: "score", value: 770 }, { type: "collect", color: "green", value: 11 }, { type: "collect", color: "red", value: 11 }], solution: [13, 23, 16, 31, 32, 14, 25, 32, 31, 3] },
  { id: 85, moves: 13, colors: 5, seed: 185, goals: [{ type: "score", value: 2240 }, { type: "collect", color: "purple", value: 13 }], solution: [38, 6, 56, 55, 36, 54, 58, 23, 59] },
  { id: 86, moves: 13, colors: 5, seed: 186, goals: [{ type: "score", value: 1430 }], solution: [5, 48, 42, 55, 6, 51, 43, 5] },
  { id: 87, moves: 13, colors: 5, seed: 187, goals: [{ type: "score", value: 890 }, { type: "collect", color: "yellow", value: 13 }, { type: "collect", color: "green", value: 13 }], solution: [17, 4, 9, 22, 1, 18, 1, 31] },
  { id: 88, moves: 13, colors: 5, seed: 188, goals: [{ type: "score", value: 1610 }, { type: "collect", color: "blue", value: 12 }], solution: [68, 22, 21, 39, 18, 55, 1, 9, 3, 64] },
  { id: 89, moves: 12, colors: 5, seed: 189, goals: [{ type: "score", value: 950 }], solution: [4, 12, 21, 13, 1, 40, 3] },
  { id: 90, moves: 12, colors: 5, seed: 190, goals: [{ type: "score", value: 1350 }, { type: "collect", color: "purple", value: 13 }, { type: "collect", color: "yellow", value: 17 }], solution: [60, 39, 78, 5, 43, 23, 9, 52, 25, 0] },
  { id: 91, moves: 12, colors: 5, seed: 191, goals: [{ type: "score", value: 920 }, { type: "collect", color: "red", value: 8 }], solution: [11, 39, 7, 10, 16, 67, 10, 4, 10] },
  { id: 92, moves: 12, colors: 5, seed: 192, goals: [{ type: "score", value: 800 }], solution: [48, 55, 12, 30, 12, 15] },
  { id: 93, moves: 12, colors: 5, seed: 193, goals: [{ type: "score", value: 1440 }, { type: "collect", color: "blue", value: 10 }, { type: "collect", color: "purple", value: 11 }], solution: [48, 21, 62, 22, 4, 49, 31, 34, 38, 38, 4] },
  { id: 94, moves: 12, colors: 5, seed: 194, goals: [{ type: "score", value: 760 }, { type: "collect", color: "green", value: 9 }], solution: [29, 41, 38, 47, 13, 11, 29, 47, 7] },
  { id: 95, moves: 12, colors: 5, seed: 195, goals: [{ type: "score", value: 1030 }], solution: [48, 2, 52, 52, 79, 31, 5, 12] },
  { id: 96, moves: 12, colors: 5, seed: 196, goals: [{ type: "score", value: 950 }, { type: "collect", color: "red", value: 11 }, { type: "collect", color: "blue", value: 7 }], solution: [55, 73, 49, 32, 23, 32, 33, 6, 15] },
  { id: 97, moves: 12, colors: 5, seed: 197, goals: [{ type: "score", value: 670 }, { type: "collect", color: "yellow", value: 12 }], solution: [0, 41, 48, 18, 18, 22, 4, 5] },
  { id: 98, moves: 12, colors: 5, seed: 198, goals: [{ type: "score", value: 1080 }], solution: [65, 20, 51, 60, 3, 2] },
  { id: 99, moves: 12, colors: 5, seed: 199, goals: [{ type: "score", value: 900 }, { type: "collect", color: "green", value: 10 }, { type: "collect", color: "red", value: 13 }], solution: [7, 30, 29, 13, 49, 66, 55, 21, 39, 10] },
  { id: 100, moves: 12, colors: 5, seed: 200, goals: [{ type: "score", value: 980 }, { type: "collect", color: "purple", value: 14 }], solution: [19, 28, 28, 55, 32] },
];

export const CAMPAIGN_LEVELS = 100;

function toLevel(entry: LegacyLevel): BlockPopLevel {
  return {
    moves: entry.moves,
    colors: entry.colors,
    goals: entry.goals.map((goal) => ({ ...goal })),
    seed: entry.seed,
    solution: [...entry.solution],
    objective: { type: "clear" },
    limits: { moves: entry.moves },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* ------------------------------ endless 101+ ------------------------------- */

function trimToGoals(
  level: { moves: number; colors: number; seed: number; goals: BlockPopGoal[] },
  path: readonly number[],
): number[] {
  const { state, rng } = createState(level);
  const used: number[] = [];
  for (const index of path) {
    const outcome = applyTap(state, rng, index, level.colors);
    if (outcome.kind === "none") break;
    used.push(index);
    if (goalsMet(level.goals, state)) return used;
    if (state.moves <= 0) break;
  }
  return used;
}

/**
 * Deterministic endless level for 101+: the legacy seed/moves formula drives a
 * greedy run, then goals are set at half of what that run actually achieved so
 * the generated level is solvable by construction.
 */
export function generateEndlessLevel(index: number): BlockPopLevel {
  const tier = Math.max(1, index - CAMPAIGN_LEVELS);
  const seed = 1000 + index * 37;
  const moves = Math.max(11, 13 - Math.floor(tier / 40));
  const colors = 5;
  const run = greedyRun({ moves, colors, seed });
  const meta = createSeededRandom((seed ^ 0x9e3779b9) >>> 0);

  const goals: BlockPopGoal[] = [
    { type: "score", value: Math.max(200, Math.round((run.state.score * 0.5) / 10) * 10) },
  ];
  const collected = COLORS.map((color) => ({ color: color.id, count: run.state.collected[color.id] }))
    .filter((entry) => entry.count >= 4)
    .sort((a, b) => b.count - a.count);

  const addCollect = (excluded: readonly ColorId[]): void => {
    const pool = collected.filter((entry) => !excluded.includes(entry.color));
    if (pool.length === 0) return;
    const pick = pool[Math.floor(nextRandom(meta) * pool.length)];
    if (!pick) return;
    goals.push({ type: "collect", color: pick.color, value: Math.max(2, Math.floor(pick.count * 0.5)) });
  };

  const roll = nextRandom(meta);
  if (roll < 0.55) addCollect([]);
  else if (roll < 0.78) {
    addCollect([]);
    addCollect(goals.filter((goal) => goal.type === "collect").map((goal) => goal.color));
  }

  let solution = trimToGoals({ moves, colors, seed, goals }, run.path);
  if (solution.length === 0) {
    goals.length = 0;
    goals.push({ type: "score", value: 100 });
    solution = trimToGoals({ moves, colors, seed, goals }, run.path);
  }

  return {
    moves,
    colors,
    seed,
    goals,
    solution,
    endless: true,
    objective: { type: "clear" },
    limits: { moves },
  };
}

/* --------------------------------- campaign -------------------------------- */

export const blockPopCampaign: LevelCampaign<BlockPopLevel> = {
  gameId: "block-pop",
  levels: staticLevels("block-pop", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `block-pop-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): BlockPopLevel {
  return getLevel(blockPopCampaign, index).data;
}
