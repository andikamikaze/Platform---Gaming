import { defineCampaign, staticLevels } from "../../engine/levels";
import type {
  LevelCampaign,
  LevelEnvelope,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels";
import { MAP_HEIGHT, MAP_WIDTH, MAX_STARS, buildNodes, createSeededRandom } from "./logic";
import type { CityLevelData } from "./logic";

export const GAME_ID = "city-take-over";
export const LEGACY_LEVEL_COUNT = 100;

/**
 * The 100 handcrafted blueprints from the legacy game, in their original
 * order (level 1 "Boot Camp" ... level 100 "Legend V"). Extracted verbatim
 * from `Gaming/city-take-over.js` - the legacy campaign is already complete,
 * so no extension was needed.
 */
export const CITY_LEVELS: readonly CityLevelData[] = [
  { id: 1, name: "Boot Camp", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[195, 131, 0, -1, 8], [348, 170, 0, -1, 7], [144, 299, 0, -1, 6]], ai: { d: 4.8, j: 2.4, a: 0.25, ub: 0.2, sm: 0.3 }, objective: { type: "conquer_all" } },
  { id: 2, name: "First March", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[158, 144, 0, -1, 8], [314, 113, 0, -1, 7], [127, 337, 1, -1, 10]], ai: { d: 4.77, j: 2.39, a: 0.26, ub: 0.21, sm: 0.31 }, objective: { type: "conquer_all" } },
  { id: 3, name: "Twin Bridges", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[221, 102, 0, -1, 8], [367, 171, 0, -1, 7], [103, 260, 0, -1, 6]], ai: { d: 4.74, j: 2.38, a: 0.26, ub: 0.21, sm: 0.31 }, objective: { type: "conquer_all" } },
  { id: 4, name: "Border Post", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[144, 175, 0, -1, 8], [320, 124, 0, -1, 7], [196, 313, 0, -1, 8]], ai: { d: 4.72, j: 2.36, a: 0.27, ub: 0.22, sm: 0.32 }, objective: { type: "conquer_all" } },
  { id: 5, name: "Open Field", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[187, 123, 0, -1, 8], [353, 202, 0, -1, 7], [119, 311, 0, -1, 8]], ai: { d: 4.69, j: 2.35, a: 0.27, ub: 0.22, sm: 0.32 }, objective: { type: "conquer_all" } },
  { id: 6, name: "Split Road", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[153, 196, 0, -1, 9], [296, 105, 0, -1, 6], [112, 344, 0, -1, 6]], ai: { d: 4.66, j: 2.34, a: 0.28, ub: 0.23, sm: 0.33 }, objective: { type: "conquer_all" } },
  { id: 7, name: "Corner Post", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[196, 164, 0, -1, 8], [362, 123, 0, -1, 7], [145, 342, 1, -1, 10]], ai: { d: 4.63, j: 2.33, a: 0.28, ub: 0.23, sm: 0.34 }, objective: { type: "conquer_all" } },
  { id: 8, name: "River Bend", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[129, 167, 0, -1, 8], [275, 146, 0, -1, 7], [208, 285, 0, -1, 8]], ai: { d: 4.6, j: 2.32, a: 0.29, ub: 0.24, sm: 0.34 }, objective: { type: "conquer_all" } },
  { id: 9, name: "Two Fronts", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[242, 125, 0, -1, 8], [388, 204, 0, -1, 7], [134, 253, 0, -1, 8], [307, 362, 1, -1, 10]], ai: { d: 4.57, j: 2.3, a: 0.29, ub: 0.24, sm: 0.35 }, objective: { type: "conquer_all" } },
  { id: 10, name: "First Siege", hq: [2, 35, 1, 10], center: [0, -1, 6], pairs: [[165, 118, 0, -1, 8], [331, 177, 0, -1, 7], [107, 286, 1, -1, 10], [253, 245, 0, -1, 8]], ai: { d: 4.55, j: 2.29, a: 0.3, ub: 0.25, sm: 0.35 }, objective: { type: "conquer_all" } },
  { id: 11, name: "North Ridge", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[348, 176, 0, -1, 10], [144, 305, 0, -1, 7], [300, 364, 0, -1, 9], [236, 233, 1, -1, 11]], ai: { d: 4.52, j: 2.28, a: 0.31, ub: 0.25, sm: 0.36 }, objective: { type: "conquer_all" } },
  { id: 12, name: "South Pass", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[314, 119, 0, -1, 10], [127, 328, 1, -1, 11], [283, 387, 0, -1, 9], [359, 246, 0, -1, 8]], ai: { d: 4.49, j: 2.27, a: 0.31, ub: 0.26, sm: 0.37 }, objective: { type: "conquer_all" } },
  { id: 13, name: "Crossroads", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[367, 177, 0, -1, 10], [103, 266, 0, -1, 7], [266, 325, 1, -1, 11], [182, 394, 0, -1, 9]], ai: { d: 4.46, j: 2.25, a: 0.32, ub: 0.26, sm: 0.37 }, objective: { type: "conquer_all" } },
  { id: 14, name: "Mirror Lake", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[320, 130, 0, -1, 10], [196, 319, 0, -1, 9], [372, 388, 0, -1, 7], [265, 207, 1, -1, 11]], ai: { d: 4.43, j: 2.24, a: 0.32, ub: 0.27, sm: 0.38 }, objective: { type: "conquer_all" } },
  { id: 15, name: "Dusty Trail", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[353, 193, 0, -1, 10], [119, 317, 0, -1, 9], [295, 296, 1, -1, 11], [228, 405, 0, -1, 7]], ai: { d: 4.4, j: 2.23, a: 0.33, ub: 0.27, sm: 0.38 }, objective: { type: "conquer_all" } },
  { id: 16, name: "Stone Gate", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[296, 111, 0, -1, 9], [112, 350, 0, -1, 7], [338, 319, 1, -1, 11], [234, 258, 0, -1, 9]], ai: { d: 4.38, j: 2.22, a: 0.33, ub: 0.28, sm: 0.39 }, objective: { type: "conquer_all" } },
  { id: 17, name: "Iron Hills", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[362, 114, 0, -1, 10], [145, 333, 1, -1, 11], [321, 397, 0, -1, 9], [257, 306, 0, -1, 7]], ai: { d: 4.35, j: 2.21, a: 0.34, ub: 0.28, sm: 0.4 }, objective: { type: "conquer_all" } },
  { id: 18, name: "Wide Plains", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[275, 152, 0, -1, 10], [208, 291, 0, -1, 9], [374, 340, 0, -1, 7], [170, 389, 1, -1, 11]], ai: { d: 4.32, j: 2.19, a: 0.34, ub: 0.29, sm: 0.4 }, objective: { type: "conquer_all" } },
  { id: 19, name: "Forked Path", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[388, 195, 0, -1, 10], [134, 244, 0, -1, 9], [307, 353, 1, -1, 11], [183, 187, 0, -1, 7]], ai: { d: 4.29, j: 2.18, a: 0.35, ub: 0.29, sm: 0.41 }, objective: { type: "conquer_all" } },
  { id: 20, name: "Red Dawn", hq: [2, 28, 2, 16], center: [0, -1, 6], pairs: [[331, 183, 0, -1, 10], [107, 292, 1, -1, 11], [253, 251, 0, -1, 9], [346, 400, 0, -1, 7]], ai: { d: 4.26, j: 2.17, a: 0.36, ub: 0.3, sm: 0.42 }, objective: { type: "conquer_all" } },
  { id: 21, name: "Triple Line", hq: [2, 28, 2, 16], center: [1, -1, 12], pairs: [[144, 296, 0, -1, 10], [300, 355, 0, -1, 10], [236, 224, 1, -1, 12], [372, 413, 0, -1, 9], [205, 137, 0, -1, 8]], ai: { d: 4.23, j: 2.16, a: 0.36, ub: 0.3, sm: 0.42 }, objective: { type: "conquer_all" } },
  { id: 22, name: "Long March", hq: [2, 28, 2, 16], center: [1, -1, 12], pairs: [[127, 334, 1, -1, 14], [283, 393, 0, -1, 10], [359, 252, 0, -1, 9], [425, 341, 0, -1, 8], [168, 150, 0, -1, 8]], ai: { d: 4.21, j: 2.15, a: 0.37, ub: 0.31, sm: 0.43 }, objective: { type: "conquer_all" } },
  { id: 23, name: "Pincer", hq: [2, 28, 2, 16], center: [1, -1, 12], pairs: [[103, 257, 0, -1, 10], [266, 316, 1, -1, 12], [182, 385, 0, -1, 10], [398, 284, 0, -1, 9], [214, 93, 0, -1, 8]], ai: { d: 4.18, j: 2.13, a: 0.37, ub: 0.31, sm: 0.43 }, objective: { type: "conquer_all" } },
  { id: 24, name: "High Ground", hq: [2, 28, 2, 16], center: [1, -1, 12], pairs: [[196, 325, 0, -1, 12], [372, 394, 0, -1, 8], [265, 213, 1, -1, 12], [431, 212, 0, -1, 9], [137, 181, 0, -1, 8]], ai: { d: 4.15, j: 2.12, a: 0.38, ub: 0.32, sm: 0.44 }, objective: { type: "conquer_all" } },
  { id: 25, name: "Low Valley", hq: [2, 28, 2, 16], center: [1, -1, 12], pairs: [[119, 308, 0, 1, 12], [295, 287, 1, -1, 12], [228, 396, 0, -1, 8], [404, 365, 0, -1, 9], [180, 114, 0, -1, 8]], ai: { d: 4.12, j: 2.11, a: 0.38, ub: 0.32, sm: 0.45 }, objective: { type: "conquer_all" } },
  { id: 26, name: "Broken Ring", hq: [2, 28, 2, 22], center: [1, -1, 12], pairs: [[112, 356, 0, -1, 10], [338, 325, 1, -1, 12], [234, 264, 0, -1, 10], [417, 173, 0, -1, 9], [163, 202, 0, -1, 9]], ai: { d: 4.09, j: 2.1, a: 0.39, ub: 0.33, sm: 0.45 }, objective: { type: "conquer_all" } },
  { id: 27, name: "Twin Peaks", hq: [2, 28, 2, 22], center: [1, -1, 12], pairs: [[145, 339, 1, -1, 14], [321, 388, 0, -1, 10], [257, 297, 0, -1, 8], [423, 246, 0, -1, 9], [206, 155, 0, -1, 8]], ai: { d: 4.06, j: 2.08, a: 0.39, ub: 0.33, sm: 0.46 }, objective: { type: "conquer_all" } },
  { id: 28, name: "Dry River", hq: [2, 28, 2, 22], center: [1, -1, 12], pairs: [[208, 297, 0, -1, 12], [374, 346, 0, -1, 8], [170, 395, 1, -1, 12], [406, 424, 0, -1, 9], [122, 173, 0, -1, 8]], ai: { d: 4.04, j: 2.07, a: 0.4, ub: 0.34, sm: 0.46 }, objective: { type: "conquer_all" } },
  { id: 29, name: "Amber Fields", hq: [2, 28, 2, 22], center: [1, -1, 12], pairs: [[134, 250, 0, -1, 12], [307, 359, 1, -1, 12], [183, 178, 0, -1, 8], [429, 317, 0, -1, 9], [235, 116, 0, -1, 8]], ai: { d: 4.01, j: 2.06, a: 0.41, ub: 0.34, sm: 0.47 }, objective: { type: "conquer_all" } },
  { id: 30, name: "Cold Pass", hq: [2, 28, 2, 22], center: [1, -1, 12], pairs: [[107, 283, 1, 1, 14], [253, 257, 0, -1, 10], [346, 406, 0, -1, 8], [432, 295, 0, -1, 9], [158, 124, 0, -1, 8]], ai: { d: 3.98, j: 2.05, a: 0.41, ub: 0.35, sm: 0.48 }, objective: { type: "conquer_all" } },
  { id: 31, name: "Front Push", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[300, 361, 0, -1, 13], [236, 230, 1, -1, 13], [372, 419, 0, -1, 10], [205, 128, 0, -1, 9], [341, 167, 0, -1, 10]], ai: { d: 3.95, j: 2.04, a: 0.42, ub: 0.35, sm: 0.48 }, objective: { type: "conquer_all" } },
  { id: 32, name: "Flank Route", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[283, 384, 0, -1, 13], [359, 243, 0, -1, 10], [425, 347, 0, -1, 9], [168, 156, 0, -1, 9], [324, 125, 0, -1, 10]], ai: { d: 3.92, j: 2.02, a: 0.42, ub: 0.36, sm: 0.49 }, objective: { type: "conquer_all" } },
  { id: 33, name: "The Gap", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[266, 322, 1, -1, 15], [182, 391, 0, -1, 11], [398, 290, 0, -1, 10], [214, 99, 0, -1, 9], [377, 168, 0, -1, 10]], ai: { d: 3.89, j: 2.01, a: 0.43, ub: 0.36, sm: 0.49 }, objective: { type: "conquer_all" } },
  { id: 34, name: "Echo Valley", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[372, 385, 0, -1, 11], [265, 204, 1, -1, 13], [431, 203, 0, -1, 10], [137, 187, 0, -1, 9], [313, 136, 0, -1, 10]], ai: { d: 3.87, j: 2, a: 0.43, ub: 0.37, sm: 0.5 }, objective: { type: "conquer_all" } },
  { id: 35, name: "Sharp Turn", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[295, 293, 1, 1, 15], [228, 402, 0, -1, 9], [404, 371, 0, -1, 10], [180, 120, 0, -1, 9], [346, 199, 0, -1, 10]], ai: { d: 3.84, j: 1.99, a: 0.44, ub: 0.37, sm: 0.51 }, objective: { type: "conquer_all" } },
  { id: 36, name: "Twin Mills", hq: [2, 24, 2, 22], center: [1, 1, 12], pairs: [[338, 316, 1, -1, 15], [234, 255, 0, -1, 11], [417, 164, 0, -1, 10], [163, 193, 0, -1, 10], [289, 117, 0, -1, 9]], ai: { d: 3.81, j: 1.98, a: 0.44, ub: 0.38, sm: 0.51 }, objective: { type: "conquer_all" } },
  { id: 37, name: "Old Forts", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[321, 394, 0, -1, 13], [257, 303, 0, -1, 9], [423, 252, 0, -1, 10], [206, 161, 0, -1, 9], [372, 120, 0, -1, 10]], ai: { d: 3.78, j: 1.96, a: 0.45, ub: 0.38, sm: 0.52 }, objective: { type: "conquer_all" } },
  { id: 38, name: "Green Belt", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[374, 337, 0, -1, 11], [170, 386, 1, -1, 13], [406, 415, 0, -1, 10], [122, 164, 0, -1, 9], [285, 143, 0, -1, 10]], ai: { d: 3.75, j: 1.95, a: 0.46, ub: 0.39, sm: 0.52 }, objective: { type: "conquer_all" } },
  { id: 39, name: "Stone Ring", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[307, 365, 1, -1, 15], [183, 184, 0, -1, 9], [429, 323, 0, -1, 10], [235, 122, 0, -1, 9], [398, 201, 0, -1, 10]], ai: { d: 3.73, j: 1.94, a: 0.46, ub: 0.39, sm: 0.53 }, objective: { type: "conquer_all" } },
  { id: 40, name: "Dusk Line", hq: [2, 24, 2, 22], center: [1, 1, 12], pairs: [[253, 248, 0, 1, 13], [346, 397, 0, -1, 9], [432, 286, 0, -1, 10], [158, 115, 0, -1, 9], [324, 174, 0, -1, 10]], ai: { d: 3.7, j: 1.93, a: 0.47, ub: 0.4, sm: 0.54 }, objective: { type: "conquer_all" } },
  { id: 41, name: "Stronghold", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[236, 236, 2, -1, 16], [372, 425, 0, -1, 11], [205, 134, 1, -1, 10], [341, 173, 0, -1, 11], [137, 302, 1, -1, 10]], ai: { d: 3.67, j: 1.92, a: 0.47, ub: 0.4, sm: 0.54 }, objective: { type: "conquer_all" } },
  { id: 42, name: "Iron Ring", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[359, 249, 1, -1, 13], [425, 338, 0, -1, 10], [168, 147, 1, -1, 10], [324, 116, 0, -1, 11], [120, 325, 2, -1, 14]], ai: { d: 3.64, j: 1.9, a: 0.48, ub: 0.41, sm: 0.55 }, objective: { type: "conquer_all" } },
  { id: 43, name: "War Path", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[182, 397, 1, -1, 14], [398, 296, 0, -1, 11], [214, 105, 1, -1, 10], [377, 174, 0, -1, 11], [113, 263, 1, -1, 10]], ai: { d: 3.61, j: 1.89, a: 0.48, ub: 0.41, sm: 0.55 }, objective: { type: "conquer_all" } },
  { id: 44, name: "Cross Fire", hq: [2, 24, 2, 22], center: [1, 1, 12], pairs: [[265, 210, 2, -1, 16], [431, 209, 0, -1, 11], [137, 178, 1, -1, 10], [313, 127, 0, -1, 11], [206, 316, 1, -1, 12]], ai: { d: 3.58, j: 1.88, a: 0.49, ub: 0.42, sm: 0.56 }, objective: { type: "conquer_all" } },
  { id: 45, name: "Deadlock", hq: [2, 24, 2, 22], center: [1, -1, 12], pairs: [[228, 393, 1, 1, 12], [404, 377, 0, -1, 11], [180, 126, 1, -1, 10], [346, 205, 0, -1, 11], [112, 314, 1, -1, 12]], ai: { d: 3.56, j: 1.87, a: 0.49, ub: 0.42, sm: 0.57 }, objective: { type: "conquer_all" } },
  { id: 46, name: "Two Towers", hq: [2, 24, 2, 28], center: [1, -1, 12], pairs: [[234, 261, 1, -1, 14], [417, 170, 0, -1, 11], [163, 199, 1, -1, 11], [289, 108, 0, -1, 10], [105, 347, 1, -1, 10], [348, 316, 1, -1, 14]], ai: { d: 3.53, j: 1.85, a: 0.5, ub: 0.43, sm: 0.57 }, objective: { type: "conquer_all" } },
  { id: 47, name: "The Wedge", hq: [2, 24, 2, 28], center: [1, -1, 12], pairs: [[257, 294, 1, -1, 12], [423, 243, 0, -1, 11], [206, 167, 1, -1, 10], [372, 126, 0, -1, 11], [138, 345, 2, -1, 14], [314, 394, 0, -1, 12]], ai: { d: 3.5, j: 1.84, a: 0.51, ub: 0.43, sm: 0.58 }, objective: { type: "conquer_all" } },
  { id: 48, name: "Siege Line", hq: [2, 24, 2, 28], center: [1, 1, 12], pairs: [[170, 392, 2, -1, 16], [406, 421, 0, -1, 11], [122, 170, 1, -1, 10], [285, 149, 0, -1, 11], [201, 288, 1, -1, 12], [367, 337, 0, -1, 10]], ai: { d: 3.47, j: 1.83, a: 0.51, ub: 0.44, sm: 0.58 }, objective: { type: "conquer_all" } },
  { id: 49, name: "Fortress Row", hq: [2, 24, 2, 28], center: [1, -1, 12], pairs: [[183, 175, 1, -1, 12], [429, 314, 0, -1, 11], [235, 113, 1, -1, 10], [398, 207, 0, -1, 11], [144, 256, 1, -1, 12], [300, 365, 1, -1, 14]], ai: { d: 3.44, j: 1.82, a: 0.52, ub: 0.44, sm: 0.59 }, objective: { type: "conquer_all" } },
  { id: 50, name: "Red Tide", hq: [2, 24, 2, 28], center: [1, -1, 12], pairs: [[346, 403, 1, 1, 12], [432, 292, 0, -1, 11], [158, 121, 1, -1, 10], [324, 180, 0, -1, 11], [117, 289, 2, -1, 14], [263, 248, 0, -1, 12]], ai: { d: 3.41, j: 1.81, a: 0.52, ub: 0.45, sm: 0.6 }, objective: { type: "conquer_all" } },
  { id: 51, name: "Storm Front", hq: [2, 24, 2, 28], center: [2, -1, 18], pairs: [[372, 416, 1, -1, 14], [205, 125, 0, -1, 11], [341, 164, 1, -1, 12], [137, 293, 0, -1, 11], [293, 367, 1, -1, 13], [246, 236, 1, -1, 15]], ai: { d: 3.39, j: 1.79, a: 0.53, ub: 0.45, sm: 0.6 }, objective: { type: "conquer_all" } },
  { id: 52, name: "Bitter Field", hq: [2, 24, 2, 28], center: [2, 1, 18], pairs: [[425, 344, 1, -1, 13], [168, 153, 0, -1, 11], [324, 122, 1, -1, 12], [120, 331, 1, -1, 15], [276, 390, 1, -1, 13], [352, 249, 0, -1, 12]], ai: { d: 3.36, j: 1.78, a: 0.53, ub: 0.46, sm: 0.61 }, objective: { type: "conquer_all" } },
  { id: 53, name: "Iron Wall", hq: [2, 24, 2, 28], center: [2, -1, 18], pairs: [[398, 287, 1, -1, 14], [214, 96, 0, -1, 11], [377, 165, 1, -1, 12], [113, 254, 0, -1, 11], [259, 313, 2, -1, 15], [175, 397, 0, -1, 13]], ai: { d: 3.33, j: 1.77, a: 0.54, ub: 0.46, sm: 0.62 }, objective: { type: "conquer_all" } },
  { id: 54, name: "Twin Siege", hq: [2, 24, 2, 28], center: [2, -1, 18], pairs: [[431, 215, 1, -1, 14], [137, 184, 0, -1, 11], [313, 133, 1, -1, 12], [206, 322, 0, -1, 13], [382, 391, 1, -1, 11], [258, 210, 1, -1, 15]], ai: { d: 3.3, j: 1.76, a: 0.54, ub: 0.47, sm: 0.62 }, objective: { type: "conquer_all" } },
  { id: 55, name: "Grand Cross", hq: [2, 24, 2, 28], center: [2, -1, 18], pairs: [[404, 368, 1, 1, 14], [180, 117, 0, -1, 11], [346, 196, 1, -1, 12], [112, 305, 0, -1, 13], [305, 284, 2, -1, 15], [221, 393, 0, -1, 11]], ai: { d: 3.27, j: 1.75, a: 0.55, ub: 0.47, sm: 0.63 }, objective: { type: "conquer_all" } },
  { id: 56, name: "No Man Land", hq: [2, 24, 3, 28], center: [2, 1, 18], pairs: [[417, 176, 1, -1, 14], [163, 205, 0, -1, 12], [289, 114, 1, -1, 11], [105, 353, 0, -1, 11], [348, 322, 2, -1, 15], [244, 261, 0, -1, 13]], ai: { d: 3.24, j: 1.73, a: 0.56, ub: 0.48, sm: 0.63 }, objective: { type: "conquer_all" } },
  { id: 57, name: "Crimson Gate", hq: [2, 24, 3, 28], center: [2, -1, 18], pairs: [[423, 249, 1, -1, 14], [206, 158, 0, -1, 11], [372, 117, 1, -1, 12], [138, 336, 1, -1, 15], [314, 385, 1, -1, 13], [267, 294, 0, -1, 11]], ai: { d: 3.22, j: 1.72, a: 0.56, ub: 0.48, sm: 0.64 }, objective: { type: "conquer_all" } },
  { id: 58, name: "Hard Push", hq: [2, 24, 3, 28], center: [2, -1, 18], pairs: [[406, 427, 1, -1, 14], [122, 176, 0, -1, 11], [285, 155, 1, -1, 12], [201, 294, 0, -1, 13], [367, 343, 1, -1, 11], [163, 392, 1, -1, 15]], ai: { d: 3.19, j: 1.71, a: 0.57, ub: 0.49, sm: 0.65 }, objective: { type: "conquer_all" } },
  { id: 59, name: "Last Bridge", hq: [2, 24, 3, 28], center: [2, -1, 18], pairs: [[429, 320, 1, -1, 14], [235, 119, 0, -1, 11], [398, 198, 1, -1, 12], [144, 247, 0, -1, 13], [300, 356, 2, -1, 15], [176, 175, 0, -1, 11]], ai: { d: 3.16, j: 1.7, a: 0.57, ub: 0.49, sm: 0.65 }, objective: { type: "conquer_all" } },
  { id: 60, name: "Ember War", hq: [2, 24, 3, 28], center: [2, 1, 18], pairs: [[432, 283, 1, 1, 14], [158, 127, 0, -1, 11], [324, 186, 1, -1, 12], [117, 295, 1, -1, 15], [263, 254, 1, -1, 13], [339, 403, 0, -1, 11]], ai: { d: 3.13, j: 1.68, a: 0.58, ub: 0.5, sm: 0.66 }, objective: { type: "conquer_all" } },
  { id: 61, name: "Steel Net", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[205, 131, 1, -1, 14], [341, 170, 0, -1, 13], [137, 299, 1, -1, 12], [293, 358, 0, -1, 14], [246, 227, 2, -1, 16], [382, 416, 0, -1, 13]], ai: { d: 3.1, j: 1.67, a: 0.58, ub: 0.5, sm: 0.66 }, objective: { type: "conquer_all" } },
  { id: 62, name: "Ash Valley", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[168, 144, 1, -1, 14], [324, 113, 0, -1, 13], [120, 337, 2, -1, 16], [276, 396, 0, -1, 14], [352, 255, 1, -1, 13], [435, 344, 0, -1, 12]], ai: { d: 3.07, j: 1.66, a: 0.59, ub: 0.51, sm: 0.67 }, objective: { type: "conquer_all" } },
  { id: 63, name: "Dark Ridge", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[214, 102, 1, -1, 14], [377, 171, 0, 1, 13], [113, 260, 1, -1, 12], [259, 319, 1, -1, 16], [175, 388, 1, -1, 14], [408, 287, 0, -1, 13]], ai: { d: 3.05, j: 1.65, a: 0.59, ub: 0.51, sm: 0.68 }, objective: { type: "conquer_all" } },
  { id: 64, name: "Iron Crown", hq: [2, 20, 3, 28], center: [2, 1, 18], pairs: [[137, 175, 1, -1, 14], [313, 124, 0, -1, 13], [206, 313, 1, -1, 14], [382, 397, 0, -1, 12], [258, 216, 2, -1, 16], [424, 215, 0, -1, 13]], ai: { d: 3.02, j: 1.64, a: 0.6, ub: 0.52, sm: 0.68 }, objective: { type: "conquer_all" } },
  { id: 65, name: "Blood Road", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[180, 123, 1, 1, 14], [346, 202, 0, -1, 13], [112, 311, 1, -1, 14], [305, 290, 1, -1, 16], [221, 399, 1, -1, 12], [397, 368, 0, -1, 13]], ai: { d: 2.99, j: 1.62, a: 0.61, ub: 0.52, sm: 0.69 }, objective: { type: "conquer_all" } },
  { id: 66, name: "Storm Eye", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[163, 196, 1, -1, 15], [289, 105, 0, -1, 12], [105, 344, 1, -1, 12], [348, 313, 1, -1, 16], [244, 267, 1, -1, 14], [410, 176, 0, -1, 13]], ai: { d: 2.96, j: 1.61, a: 0.61, ub: 0.53, sm: 0.69 }, objective: { type: "conquer_all" } },
  { id: 67, name: "Bone Field", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[206, 164, 1, -1, 14], [372, 123, 0, -1, 13], [138, 342, 2, -1, 16], [314, 391, 0, -1, 14], [267, 300, 1, -1, 12], [433, 249, 0, -1, 13]], ai: { d: 2.93, j: 1.6, a: 0.62, ub: 0.53, sm: 0.7 }, objective: { type: "conquer_all" } },
  { id: 68, name: "Grim March", hq: [2, 20, 3, 28], center: [2, 1, 18], pairs: [[122, 167, 1, -1, 14], [285, 146, 0, -1, 13], [201, 285, 1, -1, 14], [367, 334, 0, -1, 12], [163, 383, 2, -1, 16], [416, 427, 0, -1, 13]], ai: { d: 2.91, j: 1.59, a: 0.62, ub: 0.54, sm: 0.71 }, objective: { type: "conquer_all" } },
  { id: 69, name: "War Drums", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[235, 125, 1, -1, 14], [398, 204, 0, -1, 13], [144, 253, 1, -1, 14], [300, 362, 1, -1, 16], [176, 181, 1, -1, 12], [422, 320, 0, -1, 13]], ai: { d: 2.88, j: 1.58, a: 0.63, ub: 0.54, sm: 0.71 }, objective: { type: "conquer_all" } },
  { id: 70, name: "Iron Fist", hq: [2, 20, 3, 28], center: [2, -1, 18], pairs: [[158, 118, 1, 1, 14], [324, 177, 0, 1, 13], [117, 286, 2, -1, 16], [263, 245, 0, -1, 14], [339, 394, 1, -1, 12], [425, 283, 0, -1, 13]], ai: { d: 2.85, j: 1.56, a: 0.63, ub: 0.55, sm: 0.72 }, objective: { type: "conquer_all" } },
  { id: 71, name: "Siege Master", hq: [2, 20, 3, 32], center: [2, -1, 18], pairs: [[341, 176, 2, -1, 16], [137, 305, 0, -1, 13], [293, 364, 1, -1, 15], [246, 233, 3, -1, 17], [382, 422, 1, -1, 14], [198, 131, 0, -1, 13]], ai: { d: 2.82, j: 1.55, a: 0.64, ub: 0.55, sm: 0.72 }, objective: { type: "conquer_all" } },
  { id: 72, name: "Citadel", hq: [2, 20, 3, 32], center: [2, 1, 18], pairs: [[324, 119, 2, -1, 16], [120, 328, 1, -1, 17], [276, 387, 1, -1, 15], [352, 246, 2, -1, 14], [435, 335, 1, -1, 13], [161, 144, 0, -1, 13]], ai: { d: 2.79, j: 1.54, a: 0.64, ub: 0.56, sm: 0.73 }, objective: { type: "conquer_all" } },
  { id: 73, name: "The Gauntlet", hq: [2, 20, 3, 32], center: [2, -1, 18], pairs: [[377, 177, 2, -1, 16], [113, 266, 0, -1, 13], [259, 325, 2, -1, 17], [175, 394, 2, -1, 15], [408, 293, 1, -1, 14], [224, 102, 0, -1, 13]], ai: { d: 2.76, j: 1.53, a: 0.65, ub: 0.56, sm: 0.74 }, objective: { type: "conquer_all" } },
  { id: 74, name: "Fire Line", hq: [2, 20, 3, 32], center: [2, -1, 18], pairs: [[313, 130, 2, -1, 16], [206, 319, 0, -1, 15], [382, 388, 1, -1, 13], [258, 207, 3, -1, 17], [424, 206, 1, -1, 14], [147, 175, 0, -1, 13]], ai: { d: 2.74, j: 1.52, a: 0.66, ub: 0.57, sm: 0.74 }, objective: { type: "conquer_all" } },
  { id: 75, name: "Iron Storm", hq: [2, 20, 3, 32], center: [2, -1, 18], pairs: [[346, 193, 2, 1, 16], [112, 317, 0, -1, 15], [305, 296, 2, -1, 17], [221, 405, 2, -1, 13], [397, 374, 1, -1, 14], [173, 123, 0, -1, 13]], ai: { d: 2.71, j: 1.5, a: 0.66, ub: 0.57, sm: 0.75 }, objective: { type: "conquer_all" } },
  { id: 76, name: "Final Gate", hq: [2, 20, 3, 32], center: [2, 1, 18], pairs: [[289, 111, 2, -1, 15], [105, 350, 0, -1, 13], [348, 319, 2, -1, 17], [244, 258, 2, -1, 15], [410, 167, 1, -1, 14], [156, 196, 0, -1, 14]], ai: { d: 2.68, j: 1.49, a: 0.67, ub: 0.58, sm: 0.75 }, objective: { type: "conquer_all" } },
  { id: 77, name: "War Crown", hq: [2, 20, 3, 32], center: [2, -1, 18], pairs: [[372, 114, 2, -1, 16], [138, 333, 1, 1, 17], [314, 397, 1, -1, 15], [267, 306, 2, -1, 13], [433, 255, 1, -1, 14], [199, 164, 0, -1, 13]], ai: { d: 2.65, j: 1.48, a: 0.67, ub: 0.58, sm: 0.76 }, objective: { type: "conquer_all" } },
  { id: 78, name: "Doomsday", hq: [2, 20, 3, 32], center: [2, -1, 18], pairs: [[285, 152, 2, -1, 16], [201, 291, 0, -1, 15], [367, 340, 1, -1, 13], [163, 389, 3, -1, 17], [416, 418, 1, -1, 14], [132, 167, 0, -1, 13]], ai: { d: 2.62, j: 1.47, a: 0.68, ub: 0.59, sm: 0.77 }, objective: { type: "conquer_all" } },
  { id: 79, name: "Titan Fall", hq: [2, 20, 3, 32], center: [2, -1, 18], pairs: [[398, 195, 2, -1, 16], [144, 244, 0, -1, 15], [300, 353, 2, -1, 17], [176, 187, 2, -1, 13], [422, 326, 1, -1, 14], [245, 125, 0, -1, 13]], ai: { d: 2.59, j: 1.45, a: 0.68, ub: 0.59, sm: 0.77 }, objective: { type: "conquer_all" } },
  { id: 80, name: "Red Fortress", hq: [2, 20, 3, 32], center: [2, 1, 18], pairs: [[324, 183, 2, 1, 16], [117, 292, 1, -1, 17], [263, 251, 1, -1, 15], [339, 400, 2, -1, 13], [425, 289, 1, -1, 14], [168, 118, 0, -1, 13]], ai: { d: 2.57, j: 1.44, a: 0.69, ub: 0.6, sm: 0.78 }, objective: { type: "conquer_all" } },
  { id: 81, name: "Hell March", hq: [1, 20, 3, 32], center: [2, -1, 18], pairs: [[137, 296, 2, -1, 16], [293, 355, 0, -1, 16], [246, 224, 2, -1, 18], [382, 413, 2, -1, 15], [198, 137, 1, -1, 14], [334, 176, 0, -1, 15]], ai: { d: 2.54, j: 1.43, a: 0.69, ub: 0.6, sm: 0.78 }, objective: { type: "conquer_all" } },
  { id: 82, name: "Iron Tide", hq: [1, 20, 3, 32], center: [2, -1, 18], pairs: [[120, 334, 3, -1, 20], [276, 393, 0, -1, 16], [352, 252, 1, -1, 15], [435, 341, 2, -1, 14], [161, 150, 1, -1, 14], [317, 119, 0, -1, 15]], ai: { d: 2.51, j: 1.42, a: 0.7, ub: 0.61, sm: 0.79 }, objective: { type: "conquer_all" } },
  { id: 83, name: "Last Stand", hq: [1, 20, 3, 32], center: [2, -1, 18], pairs: [[113, 257, 2, -1, 16], [259, 316, 1, -1, 18], [175, 385, 1, -1, 16], [408, 284, 2, -1, 15], [224, 93, 1, -1, 14], [370, 177, 0, -1, 15]], ai: { d: 2.48, j: 1.41, a: 0.71, ub: 0.61, sm: 0.8 }, objective: { type: "conquer_all" } },
  { id: 84, name: "Grand Siege", hq: [1, 20, 3, 32], center: [2, 1, 18], pairs: [[206, 325, 2, -1, 18], [382, 394, 0, 1, 14], [258, 213, 2, -1, 18], [424, 212, 2, -1, 15], [147, 181, 1, -1, 14], [323, 130, 0, -1, 15]], ai: { d: 2.45, j: 1.39, a: 0.71, ub: 0.62, sm: 0.8 }, objective: { type: "conquer_all" } },
  { id: 85, name: "Overlord", hq: [1, 20, 3, 32], center: [2, -1, 18], pairs: [[112, 308, 2, 1, 18], [305, 287, 1, -1, 18], [221, 396, 1, -1, 14], [397, 365, 2, -1, 15], [173, 114, 1, -1, 14], [356, 193, 0, -1, 15]], ai: { d: 2.42, j: 1.38, a: 0.72, ub: 0.62, sm: 0.81 }, objective: { type: "conquer_all" } },
  { id: 86, name: "Master Map", hq: [1, 18, 3, 32], center: [2, -1, 18], pairs: [[105, 356, 2, -1, 16], [348, 325, 1, -1, 18], [244, 264, 1, -1, 16], [410, 173, 2, -1, 15], [156, 202, 1, -1, 15], [282, 111, 0, -1, 14]], ai: { d: 2.4, j: 1.37, a: 0.72, ub: 0.63, sm: 0.82 }, objective: { type: "conquer_all" } },
  { id: 87, name: "Warlord", hq: [1, 18, 3, 32], center: [2, -1, 18], pairs: [[138, 339, 3, -1, 20], [314, 388, 0, -1, 16], [267, 297, 1, -1, 14], [433, 246, 2, -1, 15], [199, 155, 1, -1, 14], [365, 114, 0, -1, 15]], ai: { d: 2.37, j: 1.36, a: 0.73, ub: 0.63, sm: 0.82 }, objective: { type: "conquer_all" } },
  { id: 88, name: "Apex War", hq: [1, 18, 3, 32], center: [2, 1, 18], pairs: [[201, 297, 2, -1, 18], [367, 346, 0, -1, 14], [163, 395, 2, -1, 18], [416, 424, 2, -1, 15], [132, 173, 1, -1, 14], [278, 152, 0, -1, 15]], ai: { d: 2.34, j: 1.35, a: 0.73, ub: 0.64, sm: 0.83 }, objective: { type: "conquer_all" } },
  { id: 89, name: "Endgame", hq: [1, 18, 3, 32], center: [2, -1, 18], pairs: [[144, 250, 2, -1, 18], [300, 359, 1, -1, 18], [176, 178, 1, -1, 14], [422, 317, 2, -1, 15], [245, 116, 1, -1, 14], [391, 195, 0, -1, 15]], ai: { d: 2.31, j: 1.33, a: 0.74, ub: 0.64, sm: 0.83 }, objective: { type: "conquer_all" } },
  { id: 90, name: "Total War", hq: [1, 18, 3, 32], center: [2, -1, 18], pairs: [[117, 283, 3, 1, 20], [263, 257, 0, -1, 16], [339, 406, 1, -1, 14], [425, 295, 2, -1, 15], [168, 124, 1, -1, 14], [334, 183, 0, -1, 15]], ai: { d: 2.28, j: 1.32, a: 0.74, ub: 0.65, sm: 0.84 }, objective: { type: "conquer_all" } },
  { id: 91, name: "Supreme", hq: [1, 18, 3, 36], center: [2, -1, 18], pairs: [[293, 361, 2, -1, 19], [246, 230, 1, 1, 19], [382, 419, 1, -1, 16], [198, 128, 2, -1, 15], [334, 167, 1, -1, 16], [147, 296, 0, -1, 15]], ai: { d: 2.25, j: 1.31, a: 0.75, ub: 0.65, sm: 0.85 }, objective: { type: "conquer_all" } },
  { id: 92, name: "Dominion", hq: [1, 18, 3, 36], center: [2, 1, 18], pairs: [[276, 384, 2, -1, 19], [352, 243, 0, -1, 16], [435, 347, 1, -1, 15], [161, 156, 2, -1, 15], [317, 125, 1, -1, 16], [113, 334, 1, -1, 19]], ai: { d: 2.23, j: 1.3, a: 0.76, ub: 0.66, sm: 0.85 }, objective: { type: "conquer_all" } },
  { id: 93, name: "Conquest", hq: [1, 18, 3, 36], center: [2, -1, 18], pairs: [[259, 322, 3, -1, 21], [175, 391, 0, -1, 17], [408, 290, 1, -1, 16], [224, 99, 2, -1, 15], [370, 168, 1, -1, 16], [106, 257, 0, -1, 15]], ai: { d: 2.2, j: 1.28, a: 0.76, ub: 0.66, sm: 0.86 }, objective: { type: "conquer_all" } },
  { id: 94, name: "Armageddon", hq: [1, 18, 3, 36], center: [2, -1, 18], pairs: [[382, 385, 2, -1, 17], [258, 204, 1, -1, 19], [424, 203, 1, -1, 16], [147, 187, 2, -1, 15], [323, 136, 1, -1, 16], [199, 325, 0, -1, 17]], ai: { d: 2.17, j: 1.27, a: 0.77, ub: 0.67, sm: 0.86 }, objective: { type: "conquer_all" } },
  { id: 95, name: "Final Crown", hq: [1, 18, 3, 36], center: [2, -1, 18], pairs: [[305, 293, 3, 1, 21], [221, 402, 0, -1, 15], [397, 371, 1, -1, 16], [173, 120, 2, -1, 15], [356, 199, 1, -1, 16], [122, 308, 0, -1, 17]], ai: { d: 2.14, j: 1.26, a: 0.77, ub: 0.67, sm: 0.87 }, objective: { type: "conquer_all" } },
  { id: 96, name: "Legend I", hq: [1, 18, 3, 36], center: [2, 1, 18], pairs: [[348, 316, 3, -1, 21], [244, 255, 0, -1, 17], [410, 164, 1, -1, 16], [156, 193, 2, -1, 16], [282, 117, 1, -1, 15], [115, 356, 0, -1, 15]], ai: { d: 2.11, j: 1.25, a: 0.78, ub: 0.68, sm: 0.88 }, objective: { type: "conquer_all" } },
  { id: 97, name: "Legend II", hq: [1, 18, 3, 36], center: [2, -1, 18], pairs: [[314, 394, 2, -1, 19], [267, 303, 0, -1, 15], [433, 252, 1, -1, 16], [199, 161, 2, -1, 15], [365, 120, 1, -1, 16], [148, 339, 1, -1, 19]], ai: { d: 2.08, j: 1.24, a: 0.78, ub: 0.68, sm: 0.88 }, objective: { type: "conquer_all" } },
  { id: 98, name: "Legend III", hq: [1, 18, 3, 36], center: [2, -1, 18], pairs: [[367, 337, 2, -1, 17], [163, 386, 1, 1, 19], [416, 415, 1, -1, 16], [132, 164, 2, -1, 15], [278, 143, 1, -1, 16], [194, 297, 0, -1, 17]], ai: { d: 2.06, j: 1.22, a: 0.79, ub: 0.69, sm: 0.89 }, objective: { type: "conquer_all" } },
  { id: 99, name: "Legend IV", hq: [1, 18, 3, 36], center: [2, -1, 18], pairs: [[300, 365, 3, -1, 21], [176, 184, 0, -1, 15], [422, 323, 1, -1, 16], [245, 122, 2, -1, 15], [391, 201, 1, -1, 16], [137, 250, 0, -1, 17]], ai: { d: 2.03, j: 1.21, a: 0.79, ub: 0.69, sm: 0.89 }, objective: { type: "conquer_all" } },
  { id: 100, name: "Legend V", hq: [1, 18, 3, 36], center: [2, 1, 18], pairs: [[263, 248, 2, 1, 20], [339, 397, 0, -1, 16], [425, 286, 1, -1, 17], [168, 115, 2, -1, 16], [334, 174, 1, -1, 17], [110, 283, 1, -1, 20]], ai: { d: 2, j: 1.2, a: 0.8, ub: 0.7, sm: 0.9 }, objective: { type: "conquer_all" } },
];

/**
 * Deterministic endless generator for level 101+, ported from the legacy
 * `generateEndlessBlueprint` (mulberry32 seeded by the level number).
 */
export function generateEndlessLevel(levelNum: number): CityLevelData {
  const seed = (levelNum * 2654435761) >>> 0;
  const r = createSeededRandom(seed);
  const t = Math.min(1, (levelNum - 101) / 120);
  const pairCount = 5 + (levelNum % 2);
  const pairs: [number, number, number, number, number][] = [];
  const used: [number, number][] = [];

  for (let p = 0; p < pairCount; p += 1) {
    let best = { x: 90, y: 90 };
    let bestScore = -1;
    for (let tries = 0; tries < 220; tries += 1) {
      const x = 90 + r() * (MAP_WIDTH - 180);
      const y = 90 + r() * (MAP_HEIGHT - 180);
      const mx = MAP_WIDTH - x;
      const my = MAP_HEIGHT - y;
      let score = Math.hypot(x - mx, y - my);
      const points: [number, number][] = [
        [86, MAP_HEIGHT - 86],
        [MAP_WIDTH - 86, 86],
        [MAP_WIDTH / 2, MAP_HEIGHT / 2],
        ...used,
      ];
      for (const point of points) {
        score = Math.min(score, Math.hypot(x - point[0], y - point[1]));
        score = Math.min(score, Math.hypot(mx - point[0], my - point[1]));
      }
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
      if (score >= 78) break;
    }
    const bx = Math.round(best.x);
    const by = Math.round(best.y);
    used.push([bx, by]);
    const s = r() < 0.35 ? 0 : r() < 0.7 ? 1 : 2;
    const u = 8 + Math.floor(r() * 10) + Math.floor(t * 8);
    let owner = -1;
    if (p === 0 && r() < 0.35 + t * 0.25) owner = 1;
    if (p === 1 && r() < 0.15 + t * 0.2) owner = 1;
    pairs.push([
      bx,
      by,
      Math.min(4, s + (t > 0.7 && p % 3 === 0 ? 1 : 0)),
      owner,
      Math.min(40, u),
    ]);
  }

  const playerStars = t > 0.5 ? 1 : 2;
  const playerTroops = Math.max(16, 22 - Math.floor(t * 6));
  const rivalStars = 3;
  const rivalTroops = Math.min(40, 30 + Math.floor(t * 10));
  const centerStars = t > 0.4 ? 2 : 1;
  const centerOwner = r() < 0.35 + t * 0.25 ? 1 : -1;
  const centerTroops = 12 + Math.floor(t * 10);
  const ai = {
    d: Number((2.2 - t * 0.8).toFixed(2)),
    j: Number((1.3 - t * 0.5).toFixed(2)),
    a: Number((0.65 + t * 0.25).toFixed(2)),
    ub: Number((0.55 + t * 0.25).toFixed(2)),
    sm: Number((0.75 + t * 0.2).toFixed(2)),
  };

  return {
    id: levelNum,
    name: `Endless ${levelNum - 100}`,
    hq: [playerStars, playerTroops, rivalStars, rivalTroops],
    center: [centerStars, centerOwner, centerTroops],
    pairs,
    ai,
    objective: { type: "conquer_all" },
  };
}

/** Level payload for a 1-based campaign index. */
export function levelDataFor(index: number): CityLevelData {
  if (index <= CITY_LEVELS.length) {
    const level = CITY_LEVELS[index - 1];
    if (!level) throw new Error(`Missing static level ${index}`);
    return level;
  }
  return generateEndlessLevel(index);
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const cityTakeOverCampaign: LevelCampaign<CityLevelData> = defineCampaign({
  gameId: GAME_ID,
  levels: staticLevels(GAME_ID, CITY_LEVELS, { difficulty: difficultyFor }),
  generate(index: number): LevelEnvelope<CityLevelData> {
    return {
      id: `${GAME_ID}-endless-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isOwner(value: unknown): boolean {
  return value === -1 || value === 0 || value === 1;
}

function isStars(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < MAX_STARS;
}

/** Structural checks shared by static and generated levels. */
export function validateCityLevel(data: CityLevelData, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (
    code: string,
    message: string,
    severity: LevelProblem["severity"] = "error",
  ): void => {
    problems.push({ severity, code, message });
  };

  if (data.id !== index) push("city/id", `Level id ${data.id} does not match index ${index}.`);
  if (typeof data.name !== "string" || data.name.trim() === "") {
    push("city/name", "Level name is empty.");
  }

  const hq = data.hq;
  if (!Array.isArray(hq) || hq.length !== 4) {
    push("city/hq", "hq must be [playerStars, playerTroops, rivalStars, rivalTroops].");
  } else {
    const [playerStars, playerTroops, rivalStars, rivalTroops] = hq;
    if (!isStars(playerStars) || playerStars < 1) {
      push("city/hq-stars", `Player HQ stars ${playerStars} outside 1..${MAX_STARS}.`);
    }
    if (!isStars(rivalStars) || rivalStars < 1) {
      push("city/hq-stars", `Rival HQ stars ${rivalStars} outside 1..${MAX_STARS}.`);
    }
    if (!isFiniteNumber(playerTroops) || playerTroops < 1 || playerTroops > 500) {
      push("city/hq-troops", `Player HQ troops ${playerTroops} outside 1..500.`);
    }
    if (!isFiniteNumber(rivalTroops) || rivalTroops < 1 || rivalTroops > 500) {
      push("city/hq-troops", `Rival HQ troops ${rivalTroops} outside 1..500.`);
    }
  }

  const center = data.center;
  if (!Array.isArray(center) || center.length !== 3) {
    push("city/center", "center must be [stars, owner, troops].");
  } else {
    const [stars, owner, troops] = center;
    if (!isStars(stars)) push("city/center-stars", `Center stars ${stars} outside 0..4.`);
    if (!isOwner(owner)) push("city/center-owner", `Center owner ${owner} is not -1, 0 or 1.`);
    if (!isFiniteNumber(troops) || troops < 0 || troops > 500) {
      push("city/center-troops", `Center troops ${troops} outside 0..500.`);
    }
  }

  if (!Array.isArray(data.pairs)) {
    push("city/pairs", "pairs must be an array.");
  } else {
    if (data.pairs.length > 8) push("city/pairs", `Too many pair entries (${data.pairs.length}).`);
    data.pairs.forEach((pair, i) => {
      if (!Array.isArray(pair) || pair.length !== 5) {
        push("city/pair", `Pair ${i} must be [x, y, stars, owner, troops].`);
        return;
      }
      const [x, y, stars, owner, troops] = pair;
      if (!isFiniteNumber(x) || x < 0 || x > MAP_WIDTH) {
        push("city/pair-x", `Pair ${i} x ${x} outside 0..${MAP_WIDTH}.`);
      }
      if (!isFiniteNumber(y) || y < 0 || y > MAP_HEIGHT) {
        push("city/pair-y", `Pair ${i} y ${y} outside 0..${MAP_HEIGHT}.`);
      }
      if (!isStars(stars)) push("city/pair-stars", `Pair ${i} stars ${stars} outside 0..4.`);
      if (!isOwner(owner)) push("city/pair-owner", `Pair ${i} owner ${owner} is not -1, 0 or 1.`);
      if (!isFiniteNumber(troops) || troops < 0 || troops > 500) {
        push("city/pair-troops", `Pair ${i} troops ${troops} outside 0..500.`);
      }
    });
  }

  const ai = data.ai;
  if (!ai || typeof ai !== "object") {
    push("city/ai", "AI config is missing.");
  } else {
    if (!isFiniteNumber(ai.d) || ai.d <= 0) push("city/ai-delay", `AI delay ${ai.d} must be > 0.`);
    if (!isFiniteNumber(ai.j) || ai.j < 0) push("city/ai-jitter", `AI jitter ${ai.j} must be >= 0.`);
    for (const key of ["a", "ub", "sm"] as const) {
      const value = ai[key];
      if (!isFiniteNumber(value) || value < 0 || value > 1) {
        push("city/ai-param", `AI ${key} ${value} outside 0..1.`);
      }
    }
  }

  if (data.objective?.type !== "conquer_all") {
    push("city/objective", `Unsupported objective ${data.objective?.type}.`);
  }

  const nodes = buildNodes(data);
  if (nodes.length < 3) push("city/nodes", `Only ${nodes.length} cities on the map.`);
  if (nodes.length > 16) push("city/nodes", `${nodes.length} cities is more than the map supports.`);
  nodes.forEach((node, i) => {
    if (!isFiniteNumber(node.x) || node.x < 20 || node.x > MAP_WIDTH - 20) {
      push("city/node-x", `City ${i} x ${node.x} outside the map.`);
    }
    if (!isFiniteNumber(node.y) || node.y < 20 || node.y > MAP_HEIGHT - 20) {
      push("city/node-y", `City ${i} y ${node.y} outside the map.`);
    }
  });
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      if (!a || !b) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 6) {
        push("city/overlap", `Cities ${i} and ${j} overlap.`);
      }
    }
  }

  return problems;
}

/**
 * A conquest level is solvable when both sides own at least one city, the
 * player can still produce troops and every city is reachable on the map
 * (movement is unrestricted, so reachability is positional validity).
 */
export function isCityLevelSolvable(data: CityLevelData): boolean {
  const nodes = buildNodes(data);
  if (nodes.length < 3) return false;
  const player = nodes.filter((node) => node.owner === 0);
  const rival = nodes.filter((node) => node.owner === 1);
  if (player.length === 0 || rival.length === 0) return false;
  if (nodes.every((node) => node.owner === 0)) return false;
  const inBounds = nodes.every(
    (node) =>
      isFiniteNumber(node.x) &&
      isFiniteNumber(node.y) &&
      node.x >= 20 &&
      node.x <= MAP_WIDTH - 20 &&
      node.y >= 20 &&
      node.y <= MAP_HEIGHT - 20,
  );
  return inBounds && player.some((node) => node.u >= 1);
}

export const cityLevelValidator: LevelValidator<CityLevelData> = {
  validate(level) {
    return validateCityLevel(level.data, level.index);
  },
  isSolvable(level) {
    return isCityLevelSolvable(level.data);
  },
};
