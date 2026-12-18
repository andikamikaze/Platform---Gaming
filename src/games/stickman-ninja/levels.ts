/*
 * Campaign data for stickman-ninja. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/stickman-ninja.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type Archetype, type LevelDef, type Weather, clamp, generateLevelDef } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/stickman-ninja.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LevelDef[] = [
  { id: 1, seed: 2654435761, w: 2240, guards: 2, gSpd: [36, 57], lamps: 590, bush: 0.9, gap: 0.08, crate: 0.3, coin: 1.1, target: { time: 120, alarms: 3, coins: 3 } },
  { id: 2, seed: 1013904226, w: 2298, guards: 2, gSpd: [38, 62], lamps: 577, bush: 0.9, gap: 0.08, crate: 0.3, coin: 1.1, target: { time: 119, alarms: 3, coins: 3 } },
  { id: 3, seed: 3668339987, w: 2356, guards: 2, gSpd: [35, 62], lamps: 565, bush: 0.89, gap: 0.08, crate: 0.31, coin: 1.09, target: { time: 119, alarms: 3, coins: 3 } },
  { id: 4, seed: 2027808452, w: 2415, guards: 2, gSpd: [37, 55], lamps: 552, bush: 0.89, gap: 0.09, crate: 0.36, coin: 1.09, target: { time: 118, alarms: 3, coins: 3 } },
  { id: 5, seed: 387276917, w: 2273, guards: 2, gSpd: [39, 60], lamps: 539, bush: 0.88, gap: 0.09, crate: 0.31, coin: 1.09, target: { time: 118, alarms: 3, coins: 1 } },
  { id: 6, seed: 3041712678, w: 2331, guards: 3, gSpd: [36, 60], lamps: 527, bush: 0.88, gap: 0.12, crate: 0.32, coin: 1.08, target: { time: 117, alarms: 3, coins: 3 } },
  { id: 7, seed: 1401181143, w: 2389, guards: 3, gSpd: [38, 65], lamps: 584, bush: 0.87, gap: 0.09, crate: 0.32, coin: 1.08, target: { time: 117, alarms: 3, coins: 3 } },
  { id: 8, seed: 4055616904, w: 2447, guards: 3, gSpd: [40, 58], lamps: 572, bush: 0.87, gap: 0.1, crate: 0.37, coin: 1.08, target: { time: 116, alarms: 3, coins: 4 } },
  { id: 9, seed: 2415085369, w: 2505, guards: 3, gSpd: [36, 57], lamps: 559, bush: 0.86, gap: 0.1, crate: 0.32, coin: 1.07, target: { time: 116, alarms: 3, coins: 4 } },
  { id: 10, seed: 774553834, w: 2364, guards: 3, gSpd: [39, 63], lamps: 546, bush: 0.94, gap: 0.1, crate: 0.33, coin: 1.07, target: { time: 115, alarms: 3, coins: 2 } },
  { id: 11, seed: 3428989595, w: 2422, guards: 3, gSpd: [41, 68], lamps: 534, bush: 0.85, gap: 0.1, crate: 0.33, coin: 1.06, target: { time: 114, alarms: 3, coins: 4 } },
  { id: 12, seed: 1788458060, w: 2480, guards: 3, gSpd: [37, 55], lamps: 521, bush: 0.85, gap: 0.13, crate: 0.38, coin: 1.06, target: { time: 114, alarms: 3, coins: 4 } },
  { id: 13, seed: 147926525, w: 2538, guards: 3, gSpd: [40, 61], lamps: 508, bush: 0.85, gap: 0.11, crate: 0.34, coin: 1.06, target: { time: 113, alarms: 3, coins: 4 } },
  { id: 14, seed: 2802362286, w: 2596, guards: 3, gSpd: [42, 66], lamps: 566, bush: 0.84, gap: 0.11, crate: 0.34, coin: 1.05, target: { time: 113, alarms: 3, coins: 4 } },
  { id: 15, seed: 1161830751, w: 2455, guards: 3, gSpd: [38, 65], lamps: 553, bush: 0.84, gap: 0.11, crate: 0.34, coin: 1.05, target: { time: 112, alarms: 3, coins: 2 } },
  { id: 16, seed: 3816266512, w: 2513, guards: 4, gSpd: [41, 59], lamps: 541, bush: 0.83, gap: 0.11, crate: 0.4, coin: 1.05, target: { time: 112, alarms: 3, coins: 4 } },
  { id: 17, seed: 2175734977, w: 2571, guards: 4, gSpd: [43, 64], lamps: 528, bush: 0.83, gap: 0.12, crate: 0.35, coin: 1.04, target: { time: 111, alarms: 3, coins: 4 } },
  { id: 18, seed: 535203442, w: 2629, guards: 4, gSpd: [39, 63], lamps: 515, bush: 0.82, gap: 0.15, crate: 0.35, coin: 1.04, target: { time: 111, alarms: 3, coins: 4 } },
  { id: 19, seed: 3189639203, w: 2687, guards: 4, gSpd: [41, 68], lamps: 503, bush: 0.82, gap: 0.12, crate: 0.35, coin: 1.04, target: { time: 110, alarms: 3, coins: 4 } },
  { id: 20, seed: 1549107668, w: 2545, guards: 4, gSpd: [44, 62], lamps: 490, bush: 0.89, gap: 0.12, crate: 0.41, coin: 1.03, target: { time: 109, alarms: 3, coins: 3 } },
  { id: 21, seed: 4203543429, w: 2604, guards: 4, gSpd: [40, 61], lamps: 547, bush: 0.81, gap: 0.12, crate: 0.36, coin: 1.03, target: { time: 109, alarms: 2, coins: 5 } },
  { id: 22, seed: 2563011894, w: 2662, guards: 4, gSpd: [42, 66], lamps: 535, bush: 0.8, gap: 0.13, crate: 0.36, coin: 1.03, target: { time: 108, alarms: 2, coins: 5 } },
  { id: 23, seed: 922480359, w: 2720, guards: 4, gSpd: [45, 72], lamps: 522, bush: 0.8, gap: 0.13, crate: 0.37, coin: 1.02, target: { time: 108, alarms: 2, coins: 5 } },
  { id: 24, seed: 3576916120, w: 2778, guards: 4, gSpd: [41, 59], lamps: 510, bush: 0.8, gap: 0.16, crate: 0.42, coin: 1.02, target: { time: 107, alarms: 2, coins: 5 } },
  { id: 25, seed: 1936384585, w: 2636, guards: 4, gSpd: [43, 64], lamps: 497, bush: 0.79, gap: 0.13, crate: 0.37, coin: 1.02, target: { time: 107, alarms: 2, coins: 3 } },
  { id: 26, seed: 295853050, w: 2695, guards: 4, gSpd: [46, 70], lamps: 484, bush: 0.79, gap: 0.14, crate: 0.38, coin: 1.01, target: { time: 106, alarms: 2, coins: 5 } },
  { id: 27, seed: 2950288811, w: 2753, guards: 4, gSpd: [42, 69], lamps: 472, bush: 0.78, gap: 0.14, crate: 0.38, coin: 1.01, target: { time: 106, alarms: 2, coins: 5 } },
  { id: 28, seed: 1309757276, w: 2811, guards: 4, gSpd: [44, 62], lamps: 529, bush: 0.78, gap: 0.14, crate: 0.43, coin: 1, target: { time: 105, alarms: 2, coins: 5 } },
  { id: 29, seed: 3964193037, w: 2869, guards: 4, gSpd: [46, 67], lamps: 516, bush: 0.77, gap: 0.14, crate: 0.38, coin: 1, target: { time: 104, alarms: 2, coins: 5 } },
  { id: 30, seed: 2323661502, w: 2727, guards: 4, gSpd: [43, 67], lamps: 504, bush: 0.85, gap: 0.17, crate: 0.39, coin: 1, target: { time: 104, alarms: 2, coins: 3 } },
  { id: 31, seed: 683129967, w: 2785, guards: 5, gSpd: [45, 72], lamps: 491, bush: 0.76, gap: 0.15, crate: 0.39, coin: 0.99, target: { time: 103, alarms: 2, coins: 5 } },
  { id: 32, seed: 3337565728, w: 2844, guards: 5, gSpd: [47, 65], lamps: 479, bush: 0.76, gap: 0.15, crate: 0.44, coin: 0.99, target: { time: 103, alarms: 2, coins: 6 } },
  { id: 33, seed: 1697034193, w: 2902, guards: 5, gSpd: [44, 65], lamps: 466, bush: 0.75, gap: 0.15, crate: 0.4, coin: 0.99, target: { time: 102, alarms: 2, coins: 6 } },
  { id: 34, seed: 56502658, w: 2960, guards: 5, gSpd: [46, 70], lamps: 453, bush: 0.75, gap: 0.15, crate: 0.4, coin: 0.98, target: { time: 102, alarms: 2, coins: 6 } },
  { id: 35, seed: 2710938419, w: 2818, guards: 5, gSpd: [48, 75], lamps: 511, bush: 0.75, gap: 0.16, crate: 0.4, coin: 0.98, target: { time: 101, alarms: 2, coins: 4 } },
  { id: 36, seed: 1070406884, w: 2876, guards: 5, gSpd: [45, 63], lamps: 498, bush: 0.74, gap: 0.19, crate: 0.46, coin: 0.98, target: { time: 101, alarms: 2, coins: 6 } },
  { id: 37, seed: 3724842645, w: 2935, guards: 5, gSpd: [47, 68], lamps: 485, bush: 0.74, gap: 0.16, crate: 0.41, coin: 0.97, target: { time: 100, alarms: 2, coins: 6 } },
  { id: 38, seed: 2084311110, w: 2993, guards: 5, gSpd: [49, 73], lamps: 473, bush: 0.73, gap: 0.16, crate: 0.41, coin: 0.97, target: { time: 99, alarms: 2, coins: 6 } },
  { id: 39, seed: 443779575, w: 3051, guards: 5, gSpd: [46, 73], lamps: 460, bush: 0.73, gap: 0.16, crate: 0.42, coin: 0.97, target: { time: 99, alarms: 2, coins: 6 } },
  { id: 40, seed: 3098215336, w: 2909, guards: 5, gSpd: [48, 66], lamps: 448, bush: 0.8, gap: 0.17, crate: 0.47, coin: 0.96, target: { time: 98, alarms: 2, coins: 4 } },
  { id: 41, seed: 1457683801, w: 2967, guards: 5, gSpd: [50, 71], lamps: 435, bush: 0.72, gap: 0.17, crate: 0.42, coin: 0.96, target: { time: 98, alarms: 2, coins: 6 } },
  { id: 42, seed: 4112119562, w: 3025, guards: 5, gSpd: [46, 70], lamps: 492, bush: 0.71, gap: 0.2, crate: 0.42, coin: 0.96, target: { time: 97, alarms: 2, coins: 6 } },
  { id: 43, seed: 2471588027, w: 3084, guards: 5, gSpd: [49, 76], lamps: 480, bush: 0.71, gap: 0.17, crate: 0.43, coin: 0.95, target: { time: 97, alarms: 2, coins: 6 } },
  { id: 44, seed: 831056492, w: 3142, guards: 5, gSpd: [51, 69], lamps: 467, bush: 0.7, gap: 0.18, crate: 0.48, coin: 0.95, target: { time: 96, alarms: 2, coins: 6 } },
  { id: 45, seed: 3485492253, w: 3000, guards: 5, gSpd: [47, 68], lamps: 454, bush: 0.7, gap: 0.18, crate: 0.43, coin: 0.94, target: { time: 96, alarms: 2, coins: 5 } },
  { id: 46, seed: 1844960718, w: 3058, guards: 5, gSpd: [50, 74], lamps: 442, bush: 0.7, gap: 0.18, crate: 0.44, coin: 0.94, target: { time: 95, alarms: 2, coins: 7 } },
  { id: 47, seed: 204429183, w: 3116, guards: 5, gSpd: [52, 79], lamps: 429, bush: 0.69, gap: 0.18, crate: 0.44, coin: 0.94, target: { time: 94, alarms: 2, coins: 7 } },
  { id: 48, seed: 2858864944, w: 3175, guards: 5, gSpd: [48, 66], lamps: 417, bush: 0.69, gap: 0.21, crate: 0.49, coin: 0.93, target: { time: 94, alarms: 2, coins: 7 } },
  { id: 49, seed: 1218333409, w: 3233, guards: 5, gSpd: [51, 72], lamps: 474, bush: 0.68, gap: 0.19, crate: 0.45, coin: 0.93, target: { time: 93, alarms: 2, coins: 7 } },
  { id: 50, seed: 3872769170, w: 3091, guards: 5, gSpd: [53, 77], lamps: 461, bush: 0.76, gap: 0.19, crate: 0.45, coin: 0.93, target: { time: 93, alarms: 2, coins: 5 } },
  { id: 51, seed: 2232237635, w: 3149, guards: 5, gSpd: [49, 76], lamps: 449, bush: 0.67, gap: 0.19, crate: 0.45, coin: 0.92, target: { time: 92, alarms: 2, coins: 7 } },
  { id: 52, seed: 591706100, w: 3207, guards: 5, gSpd: [51, 69], lamps: 436, bush: 0.67, gap: 0.19, crate: 0.5, coin: 0.92, target: { time: 92, alarms: 2, coins: 7 } },
  { id: 53, seed: 3246141861, w: 3265, guards: 5, gSpd: [54, 75], lamps: 423, bush: 0.66, gap: 0.2, crate: 0.46, coin: 0.92, target: { time: 91, alarms: 2, coins: 7 } },
  { id: 54, seed: 1605610326, w: 3324, guards: 5, gSpd: [50, 74], lamps: 411, bush: 0.66, gap: 0.23, crate: 0.46, coin: 0.91, target: { time: 91, alarms: 2, coins: 7 } },
  { id: 55, seed: 4260046087, w: 3182, guards: 5, gSpd: [52, 79], lamps: 398, bush: 0.65, gap: 0.2, crate: 0.46, coin: 0.91, target: { time: 90, alarms: 2, coins: 5 } },
  { id: 56, seed: 2619514552, w: 3240, guards: 6, gSpd: [55, 73], lamps: 456, bush: 0.65, gap: 0.2, crate: 0.52, coin: 0.91, target: { time: 99, alarms: 2, coins: 7 } },
  { id: 57, seed: 978983017, w: 3298, guards: 6, gSpd: [51, 72], lamps: 443, bush: 0.65, gap: 0.2, crate: 0.47, coin: 0.9, target: { time: 99, alarms: 2, coins: 8 } },
  { id: 58, seed: 3633418778, w: 3356, guards: 6, gSpd: [53, 77], lamps: 430, bush: 0.64, gap: 0.21, crate: 0.47, coin: 0.9, target: { time: 98, alarms: 2, coins: 8 } },
  { id: 59, seed: 1992887243, w: 3415, guards: 6, gSpd: [56, 83], lamps: 418, bush: 0.64, gap: 0.21, crate: 0.48, coin: 0.89, target: { time: 98, alarms: 2, coins: 8 } },
  { id: 60, seed: 352355708, w: 3273, guards: 6, gSpd: [52, 70], lamps: 405, bush: 0.71, gap: 0.24, crate: 0.53, coin: 0.89, target: { time: 97, alarms: 2, coins: 6 } },
  { id: 61, seed: 3006791469, w: 3331, guards: 6, gSpd: [54, 75], lamps: 392, bush: 0.63, gap: 0.21, crate: 0.48, coin: 0.89, target: { time: 97, alarms: 2, coins: 8 } },
  { id: 62, seed: 1366259934, w: 3389, guards: 6, gSpd: [56, 80], lamps: 380, bush: 0.62, gap: 0.22, crate: 0.48, coin: 0.88, target: { time: 96, alarms: 2, coins: 8 } },
  { id: 63, seed: 4020695695, w: 3447, guards: 6, gSpd: [53, 80], lamps: 437, bush: 0.62, gap: 0.22, crate: 0.49, coin: 0.88, target: { time: 96, alarms: 2, coins: 8 } },
  { id: 64, seed: 2380164160, w: 3505, guards: 6, gSpd: [55, 73], lamps: 425, bush: 0.61, gap: 0.22, crate: 0.54, coin: 0.88, target: { time: 95, alarms: 2, coins: 8 } },
  { id: 65, seed: 739632625, w: 3364, guards: 6, gSpd: [57, 78], lamps: 412, bush: 0.61, gap: 0.22, crate: 0.49, coin: 0.87, target: { time: 94, alarms: 2, coins: 6 } },
  { id: 66, seed: 3394068386, w: 3422, guards: 6, gSpd: [54, 78], lamps: 399, bush: 0.6, gap: 0.25, crate: 0.5, coin: 0.87, target: { time: 94, alarms: 2, coins: 8 } },
  { id: 67, seed: 1753536851, w: 3480, guards: 6, gSpd: [56, 83], lamps: 387, bush: 0.6, gap: 0.23, crate: 0.5, coin: 0.87, target: { time: 93, alarms: 2, coins: 8 } },
  { id: 68, seed: 113005316, w: 3538, guards: 6, gSpd: [58, 76], lamps: 374, bush: 0.6, gap: 0.23, crate: 0.55, coin: 0.86, target: { time: 93, alarms: 2, coins: 8 } },
  { id: 69, seed: 2767441077, w: 3596, guards: 6, gSpd: [55, 76], lamps: 361, bush: 0.59, gap: 0.23, crate: 0.51, coin: 0.86, target: { time: 92, alarms: 2, coins: 8 } },
  { id: 70, seed: 1126909542, w: 3455, guards: 6, gSpd: [57, 81], lamps: 419, bush: 0.67, gap: 0.23, crate: 0.51, coin: 0.86, target: { time: 92, alarms: 2, coins: 7 } },
  { id: 71, seed: 3781345303, w: 3513, guards: 6, gSpd: [59, 86], lamps: 406, bush: 0.58, gap: 0.24, crate: 0.51, coin: 0.85, target: { time: 91, alarms: 2, coins: 9 } },
  { id: 72, seed: 2140813768, w: 3571, guards: 6, gSpd: [56, 74], lamps: 394, bush: 0.58, gap: 0.27, crate: 0.57, coin: 0.85, target: { time: 91, alarms: 2, coins: 9 } },
  { id: 73, seed: 500282233, w: 3629, guards: 6, gSpd: [58, 79], lamps: 381, bush: 0.57, gap: 0.24, crate: 0.52, coin: 0.85, target: { time: 90, alarms: 2, coins: 9 } },
  { id: 74, seed: 3154717994, w: 3687, guards: 6, gSpd: [60, 84], lamps: 368, bush: 0.57, gap: 0.24, crate: 0.52, coin: 0.84, target: { time: 89, alarms: 2, coins: 9 } },
  { id: 75, seed: 1514186459, w: 3545, guards: 6, gSpd: [56, 83], lamps: 356, bush: 0.56, gap: 0.24, crate: 0.52, coin: 0.84, target: { time: 89, alarms: 2, coins: 7 } },
  { id: 76, seed: 4168622220, w: 3604, guards: 6, gSpd: [59, 77], lamps: 343, bush: 0.56, gap: 0.25, crate: 0.58, coin: 0.83, target: { time: 88, alarms: 2, coins: 9 } },
  { id: 77, seed: 2528090685, w: 3662, guards: 6, gSpd: [61, 82], lamps: 400, bush: 0.55, gap: 0.25, crate: 0.53, coin: 0.83, target: { time: 88, alarms: 2, coins: 9 } },
  { id: 78, seed: 887559150, w: 3720, guards: 6, gSpd: [57, 81], lamps: 388, bush: 0.55, gap: 0.28, crate: 0.53, coin: 0.83, target: { time: 87, alarms: 2, coins: 9 } },
  { id: 79, seed: 3541994911, w: 3778, guards: 6, gSpd: [60, 87], lamps: 375, bush: 0.55, gap: 0.25, crate: 0.54, coin: 0.82, target: { time: 87, alarms: 2, coins: 9 } },
  { id: 80, seed: 1901463376, w: 3636, guards: 6, gSpd: [62, 80], lamps: 363, bush: 0.62, gap: 0.26, crate: 0.59, coin: 0.82, target: { time: 86, alarms: 2, coins: 7 } },
  { id: 81, seed: 260931841, w: 3695, guards: 7, gSpd: [58, 79], lamps: 350, bush: 0.54, gap: 0.26, crate: 0.54, coin: 0.82, target: { time: 86, alarms: 2, coins: 9 } },
  { id: 82, seed: 2915367602, w: 3753, guards: 7, gSpd: [61, 85], lamps: 337, bush: 0.53, gap: 0.26, crate: 0.55, coin: 0.81, target: { time: 85, alarms: 2, coins: 10 } },
  { id: 83, seed: 1274836067, w: 3811, guards: 7, gSpd: [63, 90], lamps: 325, bush: 0.53, gap: 0.26, crate: 0.55, coin: 0.81, target: { time: 84, alarms: 2, coins: 10 } },
  { id: 84, seed: 3929271828, w: 3869, guards: 7, gSpd: [59, 77], lamps: 382, bush: 0.52, gap: 0.29, crate: 0.6, coin: 0.81, target: { time: 84, alarms: 2, coins: 10 } },
  { id: 85, seed: 2288740293, w: 3727, guards: 7, gSpd: [61, 82], lamps: 369, bush: 0.52, gap: 0.27, crate: 0.55, coin: 0.8, target: { time: 83, alarms: 2, coins: 8 } },
  { id: 86, seed: 648208758, w: 3785, guards: 7, gSpd: [64, 88], lamps: 357, bush: 0.51, gap: 0.27, crate: 0.56, coin: 0.8, target: { time: 83, alarms: 2, coins: 10 } },
  { id: 87, seed: 3302644519, w: 3844, guards: 7, gSpd: [60, 87], lamps: 344, bush: 0.51, gap: 0.27, crate: 0.56, coin: 0.8, target: { time: 82, alarms: 2, coins: 10 } },
  { id: 88, seed: 1662112984, w: 3902, guards: 7, gSpd: [62, 80], lamps: 332, bush: 0.5, gap: 0.27, crate: 0.61, coin: 0.79, target: { time: 82, alarms: 2, coins: 10 } },
  { id: 89, seed: 21581449, w: 3960, guards: 7, gSpd: [65, 86], lamps: 319, bush: 0.5, gap: 0.28, crate: 0.57, coin: 0.79, target: { time: 81, alarms: 2, coins: 10 } },
  { id: 90, seed: 2676017210, w: 3818, guards: 7, gSpd: [61, 85], lamps: 306, bush: 0.58, gap: 0.31, crate: 0.57, coin: 0.79, target: { time: 81, alarms: 2, coins: 8 } },
  { id: 91, seed: 1035485675, w: 3876, guards: 7, gSpd: [63, 90], lamps: 364, bush: 0.49, gap: 0.28, crate: 0.57, coin: 0.78, target: { time: 80, alarms: 2, coins: 10 } },
  { id: 92, seed: 3689921436, w: 3935, guards: 7, gSpd: [66, 84], lamps: 351, bush: 0.49, gap: 0.28, crate: 0.63, coin: 0.78, target: { time: 79, alarms: 2, coins: 10 } },
  { id: 93, seed: 2049389901, w: 3993, guards: 7, gSpd: [62, 83], lamps: 338, bush: 0.48, gap: 0.28, crate: 0.58, coin: 0.77, target: { time: 79, alarms: 2, coins: 10 } },
  { id: 94, seed: 408858366, w: 4051, guards: 7, gSpd: [64, 88], lamps: 326, bush: 0.48, gap: 0.29, crate: 0.58, coin: 0.77, target: { time: 78, alarms: 2, coins: 11 } },
  { id: 95, seed: 3063294127, w: 3909, guards: 8, gSpd: [66, 93], lamps: 313, bush: 0.47, gap: 0.29, crate: 0.58, coin: 0.77, target: { time: 78, alarms: 2, coins: 9 } },
  { id: 96, seed: 1422762592, w: 3967, guards: 8, gSpd: [63, 81], lamps: 301, bush: 0.47, gap: 0.32, crate: 0.64, coin: 0.76, target: { time: 77, alarms: 2, coins: 11 } },
  { id: 97, seed: 4077198353, w: 4025, guards: 8, gSpd: [65, 86], lamps: 288, bush: 0.46, gap: 0.29, crate: 0.59, coin: 0.76, target: { time: 77, alarms: 2, coins: 11 } },
  { id: 98, seed: 2436666818, w: 4084, guards: 8, gSpd: [67, 91], lamps: 345, bush: 0.46, gap: 0.3, crate: 0.59, coin: 0.76, target: { time: 76, alarms: 2, coins: 11 } },
  { id: 99, seed: 796135283, w: 4142, guards: 8, gSpd: [64, 91], lamps: 333, bush: 0.45, gap: 0.3, crate: 0.6, coin: 0.75, target: { time: 76, alarms: 2, coins: 11 } },
  { id: 100, seed: 3450571044, w: 4000, guards: 8, gSpd: [66, 84], lamps: 320, bush: 0.53, gap: 0.3, crate: 0.65, coin: 0.75, target: { time: 75, alarms: 2, coins: 9 } },
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

const ARCHETYPE_CYCLE: Archetype[] = ["street", "castle", "forest"];
const WEATHER_CYCLE: Weather[] = ["clear", "mist", "rain"];

/**
 * Mixed rotation: the family cycles every level and the night mood every
 * three, so no two neighbouring levels look the same.
 */
function withTheme(def: LevelDef): LevelDef {
  const index = Math.max(0, def.id - 1);
  return {
    ...def,
    archetype: ARCHETYPE_CYCLE[index % ARCHETYPE_CYCLE.length] ?? "street",
    weather: WEATHER_CYCLE[Math.floor(index / ARCHETYPE_CYCLE.length) % WEATHER_CYCLE.length] ?? "clear",
  };
}

export const stickmanNinjaCampaign: LevelCampaign<LevelDef> = {
  gameId: "stickman-ninja",
  levels: staticLevels("stickman-ninja", LEGACY_LEVELS, { difficulty: difficultyFor }).map((level) => ({
    ...level,
    data: withTheme(level.data),
  })),
  generate(index) {
    return {
      id: `stickman-ninja-${String(index).padStart(3, "0")}`,
      index,
      difficulty: 10,
      data: withTheme(generateLevelDef(index)),
    };
  },
};

export function levelConfig(index: number): LevelDef {
  return getLevel(stickmanNinjaCampaign, clamp(Math.floor(index), 1, CAMPAIGN_LEVELS + 9999)).data;
}

export { LEGACY_LEVELS };
