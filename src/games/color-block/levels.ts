/*
 * Campaign data for color-block. Levels 1-100 are the 100 handcrafted levels
 * ported verbatim from Gaming/color-block.js; 101+ is the legacy deterministic
 * endless generator (seeded tray RNG with a rising score/line target).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { mulberry32 } from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface ColorBlockLevel extends PuzzleLevelData {
  /** Score required to clear the level. */
  targetScore: number;
  /** Total cleared lines required (0 = no line objective). */
  targetLines: number;
  /** Deterministic tray RNG seed. */
  seed: number;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  targetScore: number;
  targetLines: number;
  seed: number;
}

/* Ported verbatim from Gaming/color-block.js (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, targetScore: 60, targetLines: 0, seed: 1001 },
  { id: 2, targetScore: 80, targetLines: 0, seed: 1002 },
  { id: 3, targetScore: 100, targetLines: 0, seed: 1003 },
  { id: 4, targetScore: 120, targetLines: 1, seed: 1004 },
  { id: 5, targetScore: 140, targetLines: 0, seed: 1005 },
  { id: 6, targetScore: 160, targetLines: 1, seed: 1006 },
  { id: 7, targetScore: 180, targetLines: 0, seed: 1007 },
  { id: 8, targetScore: 200, targetLines: 1, seed: 1008 },
  { id: 9, targetScore: 220, targetLines: 0, seed: 1009 },
  { id: 10, targetScore: 240, targetLines: 2, seed: 1010 },
  { id: 11, targetScore: 260, targetLines: 0, seed: 1011 },
  { id: 12, targetScore: 280, targetLines: 2, seed: 1012 },
  { id: 13, targetScore: 300, targetLines: 0, seed: 1013 },
  { id: 14, targetScore: 320, targetLines: 2, seed: 1014 },
  { id: 15, targetScore: 340, targetLines: 0, seed: 1015 },
  { id: 16, targetScore: 360, targetLines: 2, seed: 1016 },
  { id: 17, targetScore: 380, targetLines: 0, seed: 1017 },
  { id: 18, targetScore: 400, targetLines: 3, seed: 1018 },
  { id: 19, targetScore: 420, targetLines: 0, seed: 1019 },
  { id: 20, targetScore: 450, targetLines: 3, seed: 1020 },
  { id: 21, targetScore: 470, targetLines: 0, seed: 1021 },
  { id: 22, targetScore: 490, targetLines: 3, seed: 1022 },
  { id: 23, targetScore: 510, targetLines: 0, seed: 1023 },
  { id: 24, targetScore: 530, targetLines: 3, seed: 1024 },
  { id: 25, targetScore: 560, targetLines: 0, seed: 1025 },
  { id: 26, targetScore: 580, targetLines: 3, seed: 1026 },
  { id: 27, targetScore: 600, targetLines: 0, seed: 1027 },
  { id: 28, targetScore: 630, targetLines: 4, seed: 1028 },
  { id: 29, targetScore: 650, targetLines: 0, seed: 1029 },
  { id: 30, targetScore: 680, targetLines: 4, seed: 1030 },
  { id: 31, targetScore: 700, targetLines: 0, seed: 1031 },
  { id: 32, targetScore: 730, targetLines: 4, seed: 1032 },
  { id: 33, targetScore: 760, targetLines: 0, seed: 1033 },
  { id: 34, targetScore: 790, targetLines: 4, seed: 1034 },
  { id: 35, targetScore: 820, targetLines: 0, seed: 1035 },
  { id: 36, targetScore: 850, targetLines: 5, seed: 1036 },
  { id: 37, targetScore: 880, targetLines: 0, seed: 1037 },
  { id: 38, targetScore: 910, targetLines: 5, seed: 1038 },
  { id: 39, targetScore: 940, targetLines: 0, seed: 1039 },
  { id: 40, targetScore: 970, targetLines: 5, seed: 1040 },
  { id: 41, targetScore: 1000, targetLines: 0, seed: 1041 },
  { id: 42, targetScore: 1030, targetLines: 5, seed: 1042 },
  { id: 43, targetScore: 1060, targetLines: 0, seed: 1043 },
  { id: 44, targetScore: 1090, targetLines: 6, seed: 1044 },
  { id: 45, targetScore: 1120, targetLines: 0, seed: 1045 },
  { id: 46, targetScore: 1150, targetLines: 6, seed: 1046 },
  { id: 47, targetScore: 1180, targetLines: 0, seed: 1047 },
  { id: 48, targetScore: 1210, targetLines: 6, seed: 1048 },
  { id: 49, targetScore: 1240, targetLines: 0, seed: 1049 },
  { id: 50, targetScore: 1280, targetLines: 6, seed: 1050 },
  { id: 51, targetScore: 1310, targetLines: 0, seed: 1051 },
  { id: 52, targetScore: 1340, targetLines: 7, seed: 1052 },
  { id: 53, targetScore: 1370, targetLines: 0, seed: 1053 },
  { id: 54, targetScore: 1400, targetLines: 7, seed: 1054 },
  { id: 55, targetScore: 1440, targetLines: 0, seed: 1055 },
  { id: 56, targetScore: 1470, targetLines: 7, seed: 1056 },
  { id: 57, targetScore: 1500, targetLines: 0, seed: 1057 },
  { id: 58, targetScore: 1540, targetLines: 7, seed: 1058 },
  { id: 59, targetScore: 1570, targetLines: 0, seed: 1059 },
  { id: 60, targetScore: 1610, targetLines: 8, seed: 1060 },
  { id: 61, targetScore: 1640, targetLines: 0, seed: 1061 },
  { id: 62, targetScore: 1680, targetLines: 8, seed: 1062 },
  { id: 63, targetScore: 1710, targetLines: 0, seed: 1063 },
  { id: 64, targetScore: 1750, targetLines: 8, seed: 1064 },
  { id: 65, targetScore: 1790, targetLines: 0, seed: 1065 },
  { id: 66, targetScore: 1830, targetLines: 8, seed: 1066 },
  { id: 67, targetScore: 1870, targetLines: 0, seed: 1067 },
  { id: 68, targetScore: 1910, targetLines: 9, seed: 1068 },
  { id: 69, targetScore: 1950, targetLines: 0, seed: 1069 },
  { id: 70, targetScore: 1990, targetLines: 9, seed: 1070 },
  { id: 71, targetScore: 2030, targetLines: 0, seed: 1071 },
  { id: 72, targetScore: 2070, targetLines: 9, seed: 1072 },
  { id: 73, targetScore: 2110, targetLines: 0, seed: 1073 },
  { id: 74, targetScore: 2150, targetLines: 9, seed: 1074 },
  { id: 75, targetScore: 2200, targetLines: 0, seed: 1075 },
  { id: 76, targetScore: 2240, targetLines: 10, seed: 1076 },
  { id: 77, targetScore: 2280, targetLines: 0, seed: 1077 },
  { id: 78, targetScore: 2320, targetLines: 10, seed: 1078 },
  { id: 79, targetScore: 2360, targetLines: 0, seed: 1079 },
  { id: 80, targetScore: 2410, targetLines: 10, seed: 1080 },
  { id: 81, targetScore: 2450, targetLines: 0, seed: 1081 },
  { id: 82, targetScore: 2500, targetLines: 10, seed: 1082 },
  { id: 83, targetScore: 2540, targetLines: 0, seed: 1083 },
  { id: 84, targetScore: 2590, targetLines: 11, seed: 1084 },
  { id: 85, targetScore: 2640, targetLines: 0, seed: 1085 },
  { id: 86, targetScore: 2690, targetLines: 11, seed: 1086 },
  { id: 87, targetScore: 2740, targetLines: 0, seed: 1087 },
  { id: 88, targetScore: 2790, targetLines: 11, seed: 1088 },
  { id: 89, targetScore: 2840, targetLines: 0, seed: 1089 },
  { id: 90, targetScore: 2890, targetLines: 12, seed: 1090 },
  { id: 91, targetScore: 2940, targetLines: 0, seed: 1091 },
  { id: 92, targetScore: 2990, targetLines: 12, seed: 1092 },
  { id: 93, targetScore: 3040, targetLines: 0, seed: 1093 },
  { id: 94, targetScore: 3090, targetLines: 12, seed: 1094 },
  { id: 95, targetScore: 3150, targetLines: 0, seed: 1095 },
  { id: 96, targetScore: 3200, targetLines: 13, seed: 1096 },
  { id: 97, targetScore: 3260, targetLines: 0, seed: 1097 },
  { id: 98, targetScore: 3320, targetLines: 13, seed: 1098 },
  { id: 99, targetScore: 3380, targetLines: 0, seed: 1099 },
  { id: 100, targetScore: 3450, targetLines: 14, seed: 1100 },
];

function toLevel(entry: LegacyLevel): ColorBlockLevel {
  return {
    targetScore: entry.targetScore,
    targetLines: entry.targetLines,
    seed: entry.seed,
    objective: { type: "target-score", target: entry.targetScore },
  };
}

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 1;
  return Math.max(1, Math.min(10, Math.round(1 + (level.targetScore - 60) / 380)));
}

/**
 * Legacy endless generator (101+): tier-based rising targets with a seeded
 * jitter, alternating line objectives. Same formula as the legacy script.
 */
export function generateEndlessLevel(n: number): ColorBlockLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n));
  const tier = num - CAMPAIGN_LEVELS;
  const random = mulberry32(num * 2654435761);
  const baseScore = 3450 + tier * 55 + Math.floor(random() * 60);
  const targetScore = Math.round(baseScore / 10) * 10;
  const targetLines = tier % 2 === 0 ? Math.min(30, 14 + Math.floor(tier / 2)) : 0;
  return {
    targetScore,
    targetLines,
    seed: 2000 + num * 37,
    endless: true,
    objective: { type: "target-score", target: targetScore },
  };
}

export const colorBlockCampaign: LevelCampaign<ColorBlockLevel> = {
  gameId: "color-block",
  levels: staticLevels("color-block", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `color-block-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): ColorBlockLevel {
  return getLevel(colorBlockCampaign, index).data;
}

export function legacyLevelCount(): number {
  return LEGACY_LEVELS.length;
}
