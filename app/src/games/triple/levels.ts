/*
 * Campaign data for triple. Levels 1-100 are the handcrafted levels ported
 * verbatim from Gaming/triple.js; 101+ is the legacy deterministic endless
 * generator (seeded RNG + solvability search).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { dealSolvable, mulberry32 } from "./logic";

export interface TripleLevel extends PuzzleLevelData {
  name: string;
  /** Deterministic shuffle of the 81-card deck. */
  seed: number;
  /** Valid sets to clear before the timer/strikes run out. */
  goalSets: number;
  /** Allowed mistakes (invalid triple / wrong no-set call). */
  strikes: number;
  /** Starting face-up cards. */
  tableSize: number;
  /** Paid hints available (-5 points each). */
  hints: number;
  /** Seconds inside which the next set earns the speed bonus (legacy mods). */
  speedBonusSec: number;
}

interface LegacyMods {
  speedBonusSec?: number;
}

interface LegacyLevel {
  id: number;
  name: string;
  seed: number;
  goalSets: number;
  timeLimitSec: number;
  strikes: number;
  tableSize: number;
  hints: number;
  mods: LegacyMods;
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/triple.js (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, name: "First Triple", seed: 1001, goalSets: 3, timeLimitSec: 120, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 2, name: "Seeing Shapes", seed: 1002, goalSets: 3, timeLimitSec: 120, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 3, name: "Color Calls", seed: 1003, goalSets: 3, timeLimitSec: 125, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 4, name: "Count on It", seed: 1004, goalSets: 4, timeLimitSec: 125, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 5, name: "Shade Finder", seed: 1005, goalSets: 4, timeLimitSec: 130, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 6, name: "Quick Pair", seed: 1006, goalSets: 4, timeLimitSec: 130, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 7, name: "Set Starter", seed: 1007, goalSets: 5, timeLimitSec: 135, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 8, name: "Three in Mind", seed: 1008, goalSets: 5, timeLimitSec: 135, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 9, name: "Pattern Eyes", seed: 1009, goalSets: 5, timeLimitSec: 140, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 10, name: "Warm Table", seed: 1010, goalSets: 5, timeLimitSec: 145, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 11, name: "Shape Shift", seed: 1011, goalSets: 5, timeLimitSec: 145, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 12, name: "Color Code", seed: 1012, goalSets: 6, timeLimitSec: 150, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 13, name: "Number Crunch", seed: 1013, goalSets: 6, timeLimitSec: 150, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 14, name: "Shading Plot", seed: 1014, goalSets: 6, timeLimitSec: 155, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 15, name: "Fast Hands", seed: 1015, goalSets: 6, timeLimitSec: 155, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 16, name: "Set Sense", seed: 1016, goalSets: 6, timeLimitSec: 160, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 17, name: "Mixed Features", seed: 1017, goalSets: 7, timeLimitSec: 160, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 18, name: "Triple Threat", seed: 1018, goalSets: 7, timeLimitSec: 165, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 19, name: "Table Reader", seed: 1019, goalSets: 7, timeLimitSec: 165, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 20, name: "Clean Sweep", seed: 1020, goalSets: 7, timeLimitSec: 170, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 21, name: "Diamond Eye", seed: 1021, goalSets: 7, timeLimitSec: 170, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 22, name: "Oval Office", seed: 1022, goalSets: 8, timeLimitSec: 175, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 23, name: "Squiggle Line", seed: 1023, goalSets: 8, timeLimitSec: 175, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 24, name: "Red Alert", seed: 1024, goalSets: 8, timeLimitSec: 180, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 25, name: "Green Light", seed: 1025, goalSets: 8, timeLimitSec: 180, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 26, name: "Purple Haze", seed: 1026, goalSets: 8, timeLimitSec: 185, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 27, name: "One of Each", seed: 1027, goalSets: 9, timeLimitSec: 185, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 28, name: "All Alike", seed: 1028, goalSets: 9, timeLimitSec: 190, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 29, name: "Modulo Mind", seed: 1029, goalSets: 9, timeLimitSec: 190, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 30, name: "Third Degree", seed: 1030, goalSets: 9, timeLimitSec: 195, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 31, name: "Set Mining", seed: 1031, goalSets: 9, timeLimitSec: 195, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 32, name: "Feature Focus", seed: 1032, goalSets: 10, timeLimitSec: 200, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 33, name: "Speed Read", seed: 1033, goalSets: 10, timeLimitSec: 200, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 34, name: "Deal Me In", seed: 1034, goalSets: 10, timeLimitSec: 205, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 35, name: "Table Pressure", seed: 1035, goalSets: 10, timeLimitSec: 205, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 36, name: "Strike Zone", seed: 1036, goalSets: 10, timeLimitSec: 210, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 37, name: "Three Cards Down", seed: 1037, goalSets: 11, timeLimitSec: 210, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 38, name: "Pattern Lock", seed: 1038, goalSets: 11, timeLimitSec: 215, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 39, name: "Quick Scan", seed: 1039, goalSets: 11, timeLimitSec: 215, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 40, name: "Set Streak", seed: 1040, goalSets: 11, timeLimitSec: 220, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 41, name: "Halfway House", seed: 1041, goalSets: 11, timeLimitSec: 220, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 42, name: "Deep Table", seed: 1042, goalSets: 12, timeLimitSec: 225, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 43, name: "Hint Budget", seed: 1043, goalSets: 12, timeLimitSec: 225, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 44, name: "Clock Watcher", seed: 1044, goalSets: 12, timeLimitSec: 230, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 45, name: "Sharp Eyes", seed: 1045, goalSets: 12, timeLimitSec: 230, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 46, name: "Shape Sorter", seed: 1046, goalSets: 12, timeLimitSec: 235, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 47, name: "Number Line", seed: 1047, goalSets: 13, timeLimitSec: 235, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 48, name: "Shade Shift", seed: 1048, goalSets: 13, timeLimitSec: 240, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 49, name: "Set Detective", seed: 1049, goalSets: 13, timeLimitSec: 240, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 50, name: "Fast Lane", seed: 1050, goalSets: 13, timeLimitSec: 245, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 51, name: "Triple Ace", seed: 1051, goalSets: 13, timeLimitSec: 245, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 52, name: "Deck Pressure", seed: 1052, goalSets: 14, timeLimitSec: 250, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 53, name: "No Set Call", seed: 1054, goalSets: 14, timeLimitSec: 250, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 54, name: "Lucky Draw", seed: 1055, goalSets: 14, timeLimitSec: 255, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 55, name: "Feature Storm", seed: 1057, goalSets: 14, timeLimitSec: 255, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 56, name: "Set Chain", seed: 1058, goalSets: 14, timeLimitSec: 260, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 57, name: "Card Sense", seed: 1059, goalSets: 15, timeLimitSec: 260, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 58, name: "Table Turner", seed: 1060, goalSets: 15, timeLimitSec: 265, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 59, name: "Speed Set", seed: 1061, goalSets: 15, timeLimitSec: 265, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 60, name: "Hard Deal", seed: 1062, goalSets: 15, timeLimitSec: 270, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 61, name: "Pattern Surge", seed: 1063, goalSets: 15, timeLimitSec: 270, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 62, name: "Third Strike", seed: 1064, goalSets: 16, timeLimitSec: 275, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 63, name: "Clockwork", seed: 1065, goalSets: 16, timeLimitSec: 275, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 64, name: "Set Reactor", seed: 1066, goalSets: 16, timeLimitSec: 280, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 65, name: "Deep Focus", seed: 1067, goalSets: 16, timeLimitSec: 280, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 66, name: "Triple Lock", seed: 1068, goalSets: 16, timeLimitSec: 285, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 67, name: "Feature Grid", seed: 1069, goalSets: 16, timeLimitSec: 285, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 68, name: "Mind the Gap", seed: 1070, goalSets: 16, timeLimitSec: 290, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 69, name: "Endgame Eyes", seed: 1071, goalSets: 16, timeLimitSec: 290, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 70, name: "Pressure Cooker", seed: 1072, goalSets: 16, timeLimitSec: 295, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 71, name: "Deck Drain", seed: 1073, goalSets: 16, timeLimitSec: 295, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 72, name: "Fast Hands II", seed: 1074, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 73, name: "Set Storm", seed: 1075, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 74, name: "No Mercy", seed: 1076, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 75, name: "Triple Crown", seed: 1077, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 76, name: "Sharp Shooter", seed: 1078, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 77, name: "Card Shark", seed: 1079, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 78, name: "Velocity", seed: 1080, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 79, name: "Overdrive", seed: 1081, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 80, name: "Clock Pressure", seed: 1082, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 81, name: "Set Machine", seed: 1083, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 82, name: "Feature Frenzy", seed: 1084, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 83, name: "Strike Out", seed: 1086, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 84, name: "Deep Water", seed: 1087, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 85, name: "Final Stretch", seed: 1088, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 86, name: "Iron Eyes", seed: 1089, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 87, name: "Last Cards", seed: 1090, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 88, name: "Ace Reader", seed: 1091, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 89, name: "Master Table", seed: 1092, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 90, name: "Set Legend", seed: 1093, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 91, name: "One Minute Mind", seed: 1094, goalSets: 18, timeLimitSec: 295, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 92, name: "Final Deal", seed: 1096, goalSets: 18, timeLimitSec: 295, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 93, name: "Triple Master", seed: 1097, goalSets: 18, timeLimitSec: 290, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 94, name: "Iron Focus", seed: 1098, goalSets: 18, timeLimitSec: 290, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 95, name: "Campaign Crown", seed: 1099, goalSets: 18, timeLimitSec: 285, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 96, name: "Perfect Read", seed: 1100, goalSets: 18, timeLimitSec: 285, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 97, name: "Last Triple", seed: 1101, goalSets: 18, timeLimitSec: 280, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 98, name: "Grand Finale", seed: 1102, goalSets: 18, timeLimitSec: 280, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 99, name: "Edge of Endless", seed: 1103, goalSets: 18, timeLimitSec: 275, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 100, name: "Endless Gate", seed: 1104, goalSets: 18, timeLimitSec: 270, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
];

const ENDLESS_CACHE = new Map<number, TripleLevel>();

function baseLevel(entry: {
  name: string;
  seed: number;
  goalSets: number;
  strikes: number;
  tableSize: number;
  hints: number;
  speedBonusSec: number;
  timeLimitSec: number;
}): TripleLevel {
  return {
    name: entry.name,
    seed: entry.seed,
    goalSets: entry.goalSets,
    strikes: entry.strikes,
    tableSize: entry.tableSize,
    hints: entry.hints,
    speedBonusSec: entry.speedBonusSec,
    objective: { type: "clear" },
    limits: { timeSeconds: entry.timeLimitSec },
  };
}

function toLevel(entry: LegacyLevel): TripleLevel {
  return baseLevel({
    name: entry.name,
    seed: entry.seed,
    goalSets: entry.goalSets,
    strikes: entry.strikes,
    tableSize: entry.tableSize,
    hints: entry.hints,
    speedBonusSec: entry.mods.speedBonusSec ?? 10,
    timeLimitSec: entry.timeLimitSec,
  });
}

/** Maps the legacy goal curve (3..18 sets) onto the shared 1-10 difficulty. */
function difficultyFor(index: number): number {
  const goal = LEGACY_LEVELS[index - 1]?.goalSets ?? 3;
  return Math.max(1, Math.min(10, Math.round(1 + ((goal - 3) / 15) * 9)));
}

/**
 * Legacy endless generator: same level number always lands on the same
 * seed/goal. The seed search keeps advancing until a playout proves the deal
 * can reach the goal; the goal is lowered when a long search cannot.
 */
export function generateEndlessLevel(n: number): TripleLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number(n) || CAMPAIGN_LEVELS + 1));
  const tier = num - CAMPAIGN_LEVELS;
  const goalBase = Math.min(20, 18 + Math.floor((tier - 1) / 12));
  const timeLimitSec = Math.min(360, 300 + Math.floor((tier - 1) / 8) * 5);
  const strikes = tier >= 24 ? 2 : 3;
  const hints = tier >= 48 ? 1 : tier >= 12 ? 2 : 3;
  const tableSize = 12;
  const speedBonusSec = tier >= 16 ? 8 : 10;
  const levelRand = mulberry32((num * 2654435761) >>> 0);
  let seed = Math.floor(levelRand() * 4294967296) >>> 0;
  if (!seed) seed = 1;
  let goalSets = goalBase;

  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (dealSolvable(seed, tableSize, goalSets)) {
      return baseLevel({
        name: `Endless ${tier}`,
        seed,
        goalSets,
        strikes,
        tableSize,
        hints,
        speedBonusSec,
        timeLimitSec,
      });
    }
    seed = (seed + 0x9e3779b9) >>> 0;
    if (attempt > 0 && attempt % 40 === 0 && goalSets > 8) goalSets -= 1;
  }

  // Legacy fallback kept the last seed and a goal of 8. Lower it until the
  // deal is provably solvable so endless levels never ship an impossible table.
  while (goalSets > 1 && !dealSolvable(seed, tableSize, goalSets)) goalSets -= 1;
  return baseLevel({
    name: `Endless ${tier}`,
    seed,
    goalSets,
    strikes,
    tableSize,
    hints,
    speedBonusSec,
    timeLimitSec,
  });
}

/** Static level for 1-100, cached endless level for 101+. */
export function getTripleLevel(index: number): TripleLevel {
  if (index <= CAMPAIGN_LEVELS) return toLevel(LEGACY_LEVELS[Math.max(1, index) - 1] ?? LEGACY_LEVELS[0]!);
  const cached = ENDLESS_CACHE.get(index);
  if (cached) return cached;
  const generated = generateEndlessLevel(index);
  ENDLESS_CACHE.set(index, generated);
  return generated;
}

export const tripleCampaign: LevelCampaign<TripleLevel> = {
  gameId: "triple",
  levels: staticLevels("triple", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `triple-${index}`,
      index,
      difficulty: 10,
      data: getTripleLevel(index),
    };
  },
};

export function levelConfig(index: number): TripleLevel {
  return getLevel(tripleCampaign, index).data;
}
