/*
 * Campaign data for nuts-sort. Levels 1-100 are the handcrafted specs from
 * the legacy DOM game (each starting layout is rebuilt deterministically from
 * its seed); 101+ is the endless generator, ported as-is.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData, PuzzleLimits } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  endlessColors,
  makeStart,
  solve,
  type Bolts,
  type NutLevelSpec,
} from "./logic";

export interface NutSortLevel extends PuzzleLevelData {
  name: string;
  colors: number;
  nutsPerColor: number;
  emptyBolts: number;
  /** Legacy par (move target the level was tuned around). */
  par: number;
  moveLimit: number;
  /** 0 means no time limit. */
  timeLimitSec: number;
  seed: number;
  start: Bolts;
}

/* Ported verbatim from Gaming/nuts-sort.js. */
const LEGACY_LEVELS: NutLevelSpec[] = [
  { id: 1, name: "First Bolt", colors: 3, nutsPerColor: 4, bolts: 5, emptyBolts: 2, moveLimit: 16, timeLimitSec: 0, seed: 2654435761, par: 6 },
  { id: 2, name: "Loose Nut", colors: 3, nutsPerColor: 4, bolts: 5, emptyBolts: 2, moveLimit: 24, timeLimitSec: 0, seed: 1013904226, par: 9 },
  { id: 3, name: "Brass Basics", colors: 3, nutsPerColor: 4, bolts: 5, emptyBolts: 2, moveLimit: 26, timeLimitSec: 0, seed: 3668339987, par: 10 },
  { id: 4, name: "Twist & Turn", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 39, timeLimitSec: 0, seed: 2027808452, par: 15 },
  { id: 5, name: "Tight Fit", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 26, timeLimitSec: 0, seed: 387276917, par: 10 },
  { id: 6, name: "Mixed Metal", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 34, timeLimitSec: 0, seed: 3041712678, par: 13 },
  { id: 7, name: "Short Thread", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 34, timeLimitSec: 0, seed: 1401181143, par: 13 },
  { id: 8, name: "Spanner Ready", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 42, timeLimitSec: 0, seed: 4055616904, par: 16 },
  { id: 9, name: "Bench Test", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 39, timeLimitSec: 0, seed: 2415085369, par: 15 },
  { id: 10, name: "First Torque", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 32, timeLimitSec: 0, seed: 774553834, par: 12 },
  { id: 11, name: "Five Shades", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 42, timeLimitSec: 0, seed: 3428989595, par: 18 },
  { id: 12, name: "Copper Coil", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 35, timeLimitSec: 0, seed: 1788458060, par: 15 },
  { id: 13, name: "Hex Head", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 37, timeLimitSec: 0, seed: 147926525, par: 16 },
  { id: 14, name: "Spring Load", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 46, timeLimitSec: 0, seed: 2802362286, par: 20 },
  { id: 15, name: "Washer Woes", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 44, timeLimitSec: 0, seed: 1161830751, par: 19 },
  { id: 16, name: "Six Pack", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 56, timeLimitSec: 0, seed: 3816266512, par: 24 },
  { id: 17, name: "Rusty Stack", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 63, timeLimitSec: 0, seed: 2175734977, par: 27 },
  { id: 18, name: "Lock Washer", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 49, timeLimitSec: 0, seed: 535203442, par: 21 },
  { id: 19, name: "Socket Set", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 46, timeLimitSec: 0, seed: 3189639203, par: 20 },
  { id: 20, name: "Seven Bolts", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 58, timeLimitSec: 0, seed: 1549107668, par: 25 },
  { id: 21, name: "Gear Grind", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 65, timeLimitSec: 0, seed: 4203543429, par: 28 },
  { id: 22, name: "Chrome Line", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 63, timeLimitSec: 0, seed: 2563011894, par: 27 },
  { id: 23, name: "Ratchet Run", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 76, timeLimitSec: 0, seed: 922480359, par: 33 },
  { id: 24, name: "Iron Grip", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 69, timeLimitSec: 0, seed: 3576916120, par: 30 },
  { id: 25, name: "Workbench", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 72, timeLimitSec: 0, seed: 1936384585, par: 31 },
  { id: 26, name: "Steel Garden", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 64, timeLimitSec: 0, seed: 295853050, par: 32 },
  { id: 27, name: "Blue Collar", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 64, timeLimitSec: 0, seed: 2950288811, par: 32 },
  { id: 28, name: "Thread Count", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 66, timeLimitSec: 0, seed: 1309757276, par: 33 },
  { id: 29, name: "Nutcase", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 68, timeLimitSec: 0, seed: 3964193037, par: 34 },
  { id: 30, name: "Bolted Up", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 62, timeLimitSec: 0, seed: 2323661502, par: 31 },
  { id: 31, name: "Nine Iron", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 90, timeLimitSec: 0, seed: 683129967, par: 45 },
  { id: 32, name: "Heavy Duty", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 82, timeLimitSec: 0, seed: 3337565728, par: 41 },
  { id: 33, name: "Torque Wrench", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 86, timeLimitSec: 0, seed: 1697034193, par: 43 },
  { id: 34, name: "Assembly Line", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 88, timeLimitSec: 0, seed: 56502658, par: 44 },
  { id: 35, name: "Ten Penny", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 80, timeLimitSec: 0, seed: 2710938419, par: 40 },
  { id: 36, name: "Machine Shop", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 92, timeLimitSec: 0, seed: 1070406884, par: 46 },
  { id: 37, name: "Hardened", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 90, timeLimitSec: 0, seed: 3724842645, par: 45 },
  { id: 38, name: "Galvanized", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 74, timeLimitSec: 0, seed: 2084311110, par: 37 },
  { id: 39, name: "Cross Thread", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 116, timeLimitSec: 0, seed: 443779575, par: 58 },
  { id: 40, name: "Foundry", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 94, timeLimitSec: 0, seed: 3098215336, par: 47 },
  { id: 41, name: "Dozen Bolts", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 99, timeLimitSec: 475, seed: 1457683801, par: 53 },
  { id: 42, name: "Fine Thread", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 95, timeLimitSec: 460, seed: 4112119562, par: 51 },
  { id: 43, name: "Precision Fit", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 110, timeLimitSec: 530, seed: 2471588027, par: 59 },
  { id: 44, name: "Lock Nut", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 102, timeLimitSec: 495, seed: 831056492, par: 55 },
  { id: 45, name: "Overdrive", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 108, timeLimitSec: 520, seed: 3485492253, par: 58 },
  { id: 46, name: "Eleven Heaven", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 106, timeLimitSec: 515, seed: 1844960718, par: 57 },
  { id: 47, name: "Metric Mix", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 102, timeLimitSec: 495, seed: 204429183, par: 55 },
  { id: 48, name: "Industrial", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 110, timeLimitSec: 530, seed: 2858864944, par: 59 },
  { id: 49, name: "Power Tool", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 111, timeLimitSec: 540, seed: 1218333409, par: 60 },
  { id: 50, name: "Midnight Shift", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 121, timeLimitSec: 585, seed: 3872769170, par: 65 },
  { id: 51, name: "Copper Rush", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 97, timeLimitSec: 515, seed: 2232237635, par: 57 },
  { id: 52, name: "Brass Band", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 102, timeLimitSec: 540, seed: 591706100, par: 60 },
  { id: 53, name: "Silver Lining", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 102, timeLimitSec: 540, seed: 3246141861, par: 60 },
  { id: 54, name: "Torque Test", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 94, timeLimitSec: 495, seed: 1605610326, par: 55 },
  { id: 55, name: "Wrench Time", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 114, timeLimitSec: 605, seed: 4260046087, par: 67 },
  { id: 56, name: "Thirteen Coils", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 128, timeLimitSec: 675, seed: 2619514552, par: 75 },
  { id: 57, name: "Nutty Professor", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 140, timeLimitSec: 740, seed: 978983017, par: 82 },
  { id: 58, name: "Bolt Cutter", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 135, timeLimitSec: 710, seed: 3633418778, par: 79 },
  { id: 59, name: "Spring Steel", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 126, timeLimitSec: 665, seed: 1992887243, par: 74 },
  { id: 60, name: "High Tension", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 135, timeLimitSec: 710, seed: 352355708, par: 79 },
  { id: 61, name: "Gear Works", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 152, timeLimitSec: 625, seed: 3006791469, par: 89 },
  { id: 62, name: "Chrome Dome", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 128, timeLimitSec: 525, seed: 1366259934, par: 75 },
  { id: 63, name: "Fourteen Carat", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 142, timeLimitSec: 580, seed: 4020695695, par: 83 },
  { id: 64, name: "Alloy", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 125, timeLimitSec: 510, seed: 2380164160, par: 73 },
  { id: 65, name: "Rivet Run", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 128, timeLimitSec: 525, seed: 739632625, par: 75 },
  { id: 66, name: "Nutmeg", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 128, timeLimitSec: 560, seed: 3394068386, par: 80 },
  { id: 67, name: "Bearing Point", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 124, timeLimitSec: 540, seed: 1753536851, par: 77 },
  { id: 68, name: "Fast Lane", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 127, timeLimitSec: 555, seed: 113005316, par: 79 },
  { id: 69, name: "Turn Screw", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 111, timeLimitSec: 485, seed: 2767441077, par: 69 },
  { id: 70, name: "Workshop Floor", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 125, timeLimitSec: 545, seed: 1126909542, par: 78 },
  { id: 71, name: "Fifteen Fathoms", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 148, timeLimitSec: 645, seed: 3781345303, par: 92 },
  { id: 72, name: "Titanium", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 112, timeLimitSec: 490, seed: 2140813768, par: 70 },
  { id: 73, name: "Hex Mix", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 140, timeLimitSec: 610, seed: 500282233, par: 87 },
  { id: 74, name: "Bolt Action", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 133, timeLimitSec: 580, seed: 3154717994, par: 83 },
  { id: 75, name: "Pressure Plate", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 133, timeLimitSec: 580, seed: 1514186459, par: 83 },
  { id: 76, name: "Machine Oil", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 143, timeLimitSec: 625, seed: 4168622220, par: 89 },
  { id: 77, name: "Ratchet City", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 151, timeLimitSec: 660, seed: 2528090685, par: 94 },
  { id: 78, name: "Socket Wrench", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 141, timeLimitSec: 615, seed: 887559150, par: 88 },
  { id: 79, name: "Steel Mill", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 128, timeLimitSec: 560, seed: 3541994911, par: 80 },
  { id: 80, name: "Thread Mill", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 143, timeLimitSec: 625, seed: 1901463376, par: 89 },
  { id: 81, name: "Grand Assembly", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 137, timeLimitSec: 485, seed: 260931841, par: 88 },
  { id: 82, name: "Blue Bolt", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 142, timeLimitSec: 500, seed: 2915367602, par: 91 },
  { id: 83, name: "Iron Works", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 134, timeLimitSec: 475, seed: 1274836067, par: 86 },
  { id: 84, name: "Nut Stack", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 134, timeLimitSec: 475, seed: 3929271828, par: 86 },
  { id: 85, name: "Torque Master", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 145, timeLimitSec: 510, seed: 2288740293, par: 93 },
  { id: 86, name: "Brass Tack", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 142, timeLimitSec: 500, seed: 648208758, par: 91 },
  { id: 87, name: "Gear Shift", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 134, timeLimitSec: 475, seed: 3302644519, par: 86 },
  { id: 88, name: "Bolt Bucket", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 146, timeLimitSec: 515, seed: 1662112984, par: 94 },
  { id: 89, name: "Wrench & Co", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 140, timeLimitSec: 495, seed: 21581449, par: 90 },
  { id: 90, name: "Final Fit", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 132, timeLimitSec: 470, seed: 2676017210, par: 85 },
  { id: 91, name: "Master Mechanic", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 155, timeLimitSec: 550, seed: 1035485675, par: 100 },
  { id: 92, name: "Full House", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 213, timeLimitSec: 755, seed: 3689921436, par: 137 },
  { id: 93, name: "Alloy Storm", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 166, timeLimitSec: 590, seed: 2049389901, par: 107 },
  { id: 94, name: "Bolt Baron", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 149, timeLimitSec: 530, seed: 408858366, par: 96 },
  { id: 95, name: "Nut Tycoon", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 160, timeLimitSec: 565, seed: 3063294127, par: 103 },
  { id: 96, name: "Endless Thread", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 148, timeLimitSec: 525, seed: 1422762592, par: 95 },
  { id: 97, name: "Chrome Crown", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 171, timeLimitSec: 605, seed: 4077198353, par: 110 },
  { id: 98, name: "Grand Torque", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 165, timeLimitSec: 585, seed: 2436666818, par: 106 },
  { id: 99, name: "Last Nut", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 152, timeLimitSec: 540, seed: 796135283, par: 98 },
  { id: 100, name: "Bolt for Glory", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 159, timeLimitSec: 560, seed: 3450571044, par: 102 },
];

export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

function limitsFor(spec: Pick<NutLevelSpec, "moveLimit" | "timeLimitSec">): PuzzleLimits {
  const limits: PuzzleLimits = { moves: spec.moveLimit };
  if (spec.timeLimitSec > 0) limits.timeSeconds = spec.timeLimitSec;
  return limits;
}

function toLevel(spec: NutLevelSpec): NutSortLevel {
  return {
    name: spec.name,
    colors: spec.colors,
    nutsPerColor: spec.nutsPerColor,
    emptyBolts: spec.emptyBolts,
    par: spec.par,
    moveLimit: spec.moveLimit,
    timeLimitSec: spec.timeLimitSec,
    seed: spec.seed,
    start: makeStart(spec),
    objective: { type: "sort" },
    limits: limitsFor(spec),
  };
}

function difficultyFor(index: number): number {
  const spec = LEGACY_LEVELS[index - 1];
  if (!spec) return 1;
  return Math.max(1, Math.min(10, Math.round(1 + ((spec.colors - 3) * 9) / 13)));
}

/** Stable per-index seed: the endless generator never uses Math.random(). */
function endlessSeed(index: number, attempt: number): number {
  return ((index * 2654435761) ^ (attempt * 2246822519)) >>> 0;
}

const ENDLESS_CACHE = new Map<number, NutSortLevel>();

/** Endless level 101+: solver-validated, deterministic, ported from legacy. */
export function generateEndless(index: number): NutSortLevel {
  const num = Math.max(101, Math.floor(index));
  const cached = ENDLESS_CACHE.get(num);
  if (cached) {
    return { ...cached, start: cached.start.map((bolt) => [...bolt]) };
  }
  const colors = endlessColors(num);
  const emptyBolts = num >= 130 ? 1 : 2;
  let result: NutSortLevel | null = null;

  for (let attempt = 0; attempt < 40 && !result; attempt += 1) {
    const spec: NutLevelSpec = {
      id: num,
      name: `Endless ${num}`,
      colors,
      nutsPerColor: 4,
      bolts: colors + emptyBolts,
      emptyBolts,
      seed: endlessSeed(num, attempt),
      par: 0,
      moveLimit: 0,
      timeLimitSec: 0,
    };
    const start = makeStart(spec);
    const path = solve(start, { width: 48 });
    if (path && path.length >= colors + 2 && path.length <= colors * 18) {
      const moveLimit = Math.ceil(path.length * 1.6);
      result = {
        name: spec.name,
        colors: spec.colors,
        nutsPerColor: spec.nutsPerColor,
        emptyBolts: spec.emptyBolts,
        par: path.length,
        moveLimit,
        timeLimitSec: 0,
        seed: spec.seed,
        start,
        objective: { type: "sort" },
        limits: limitsFor({ moveLimit, timeLimitSec: 0 }),
      };
    }
  }

  if (!result) {
    const spec: NutLevelSpec = {
      id: num,
      name: `Endless ${num}`,
      colors,
      nutsPerColor: 4,
      bolts: colors + emptyBolts,
      emptyBolts,
      seed: (num * 2654435761) >>> 0,
      par: colors * 3,
      moveLimit: colors * 6,
      timeLimitSec: 0,
    };
    const start = makeStart(spec);
    const path = solve(start, { width: 80 });
    const par = path ? path.length : colors * 3;
    const moveLimit = Math.ceil(par * 1.6);
    result = {
      name: spec.name,
      colors: spec.colors,
      nutsPerColor: spec.nutsPerColor,
      emptyBolts: spec.emptyBolts,
      par,
      moveLimit,
      timeLimitSec: 0,
      seed: spec.seed,
      start,
      objective: { type: "sort" },
      limits: limitsFor({ moveLimit, timeLimitSec: 0 }),
    };
  }

  ENDLESS_CACHE.set(num, result);
  return { ...result, start: result.start.map((bolt) => [...bolt]) };
}

export const nutSortCampaign: LevelCampaign<NutSortLevel> = {
  gameId: "nuts-sort",
  levels: staticLevels("nuts-sort", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `nuts-sort-${index}`,
      index,
      difficulty: 10,
      data: generateEndless(index),
    };
  },
};

export function levelConfig(index: number): NutSortLevel {
  return getLevel(nutSortCampaign, index).data;
}
