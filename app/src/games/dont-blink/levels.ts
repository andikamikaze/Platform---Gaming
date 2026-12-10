/*
 * Campaign data for dont-blink. Levels 1-100 are the handcrafted table
 * ported from Gaming/dont-blink.js; 101+ is the legacy deterministic
 * endless generator (seeded from the level number).
 *
 * A level is just the round recipe (grid size, change kind, watch time,
 * seed). logic.ts rebuilds the exact same board from it.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { CHANGE_KINDS, FIND_MS, mulberry32, type ChangeKind, type DontBlinkSpec } from "./logic";

export interface DontBlinkLevel extends DontBlinkSpec, PuzzleLevelData {}

interface LegacyLevel {
  id: number;
  n: number;
  kind: ChangeKind;
  obsMs: number;
  seed: number;
}

/* Ported verbatim from Gaming/dont-blink.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, n: 2, kind: "color", obsMs: 4500, seed: 1001 },
  { id: 2, n: 2, kind: "color", obsMs: 4300, seed: 1002 },
  { id: 3, n: 2, kind: "shape", obsMs: 4200, seed: 1003 },
  { id: 4, n: 2, kind: "shape", obsMs: 4000, seed: 1004 },
  { id: 5, n: 2, kind: "size", obsMs: 4000, seed: 1005 },
  { id: 6, n: 3, kind: "color", obsMs: 4000, seed: 1006 },
  { id: 7, n: 3, kind: "color", obsMs: 3800, seed: 1007 },
  { id: 8, n: 3, kind: "shape", obsMs: 3800, seed: 1008 },
  { id: 9, n: 3, kind: "shape", obsMs: 3600, seed: 1009 },
  { id: 10, n: 3, kind: "size", obsMs: 3600, seed: 1010 },
  { id: 11, n: 3, kind: "color", obsMs: 3400, seed: 1011 },
  { id: 12, n: 3, kind: "shape", obsMs: 3400, seed: 1012 },
  { id: 13, n: 3, kind: "size", obsMs: 3400, seed: 1013 },
  { id: 14, n: 3, kind: "color", obsMs: 3200, seed: 1014 },
  { id: 15, n: 3, kind: "shape", obsMs: 3200, seed: 1015 },
  { id: 16, n: 3, kind: "size", obsMs: 3200, seed: 1016 },
  { id: 17, n: 3, kind: "color", obsMs: 3000, seed: 1017 },
  { id: 18, n: 3, kind: "shape", obsMs: 3000, seed: 1018 },
  { id: 19, n: 3, kind: "size", obsMs: 3000, seed: 1019 },
  { id: 20, n: 3, kind: "color", obsMs: 2900, seed: 1020 },
  { id: 21, n: 4, kind: "color", obsMs: 3400, seed: 1021 },
  { id: 22, n: 4, kind: "shape", obsMs: 3300, seed: 1022 },
  { id: 23, n: 4, kind: "size", obsMs: 3300, seed: 1023 },
  { id: 24, n: 4, kind: "color", obsMs: 3200, seed: 1024 },
  { id: 25, n: 4, kind: "shape", obsMs: 3100, seed: 1025 },
  { id: 26, n: 4, kind: "size", obsMs: 3100, seed: 1026 },
  { id: 27, n: 4, kind: "color", obsMs: 3000, seed: 1027 },
  { id: 28, n: 4, kind: "shape", obsMs: 3000, seed: 1028 },
  { id: 29, n: 4, kind: "size", obsMs: 2900, seed: 1029 },
  { id: 30, n: 4, kind: "color", obsMs: 2900, seed: 1030 },
  { id: 31, n: 4, kind: "shape", obsMs: 2800, seed: 1031 },
  { id: 32, n: 4, kind: "size", obsMs: 2800, seed: 1032 },
  { id: 33, n: 4, kind: "color", obsMs: 2700, seed: 1033 },
  { id: 34, n: 4, kind: "shape", obsMs: 2700, seed: 1034 },
  { id: 35, n: 4, kind: "size", obsMs: 2600, seed: 1035 },
  { id: 36, n: 4, kind: "color", obsMs: 2600, seed: 1036 },
  { id: 37, n: 4, kind: "shape", obsMs: 2500, seed: 1037 },
  { id: 38, n: 4, kind: "size", obsMs: 2500, seed: 1038 },
  { id: 39, n: 4, kind: "color", obsMs: 2400, seed: 1039 },
  { id: 40, n: 4, kind: "shape", obsMs: 2400, seed: 1040 },
  { id: 41, n: 4, kind: "size", obsMs: 2300, seed: 1041 },
  { id: 42, n: 4, kind: "color", obsMs: 2300, seed: 1042 },
  { id: 43, n: 4, kind: "shape", obsMs: 2200, seed: 1043 },
  { id: 44, n: 4, kind: "size", obsMs: 2200, seed: 1044 },
  { id: 45, n: 4, kind: "color", obsMs: 2100, seed: 1045 },
  { id: 46, n: 5, kind: "color", obsMs: 3200, seed: 1046 },
  { id: 47, n: 5, kind: "shape", obsMs: 3100, seed: 1047 },
  { id: 48, n: 5, kind: "size", obsMs: 3100, seed: 1048 },
  { id: 49, n: 5, kind: "color", obsMs: 3000, seed: 1049 },
  { id: 50, n: 5, kind: "shape", obsMs: 3000, seed: 1050 },
  { id: 51, n: 5, kind: "size", obsMs: 2900, seed: 1051 },
  { id: 52, n: 5, kind: "color", obsMs: 2900, seed: 1052 },
  { id: 53, n: 5, kind: "shape", obsMs: 2800, seed: 1053 },
  { id: 54, n: 5, kind: "size", obsMs: 2800, seed: 1054 },
  { id: 55, n: 5, kind: "color", obsMs: 2700, seed: 1055 },
  { id: 56, n: 5, kind: "shape", obsMs: 2700, seed: 1056 },
  { id: 57, n: 5, kind: "size", obsMs: 2600, seed: 1057 },
  { id: 58, n: 5, kind: "color", obsMs: 2600, seed: 1058 },
  { id: 59, n: 5, kind: "shape", obsMs: 2500, seed: 1059 },
  { id: 60, n: 5, kind: "size", obsMs: 2500, seed: 1060 },
  { id: 61, n: 5, kind: "color", obsMs: 2400, seed: 1061 },
  { id: 62, n: 5, kind: "shape", obsMs: 2400, seed: 1062 },
  { id: 63, n: 5, kind: "size", obsMs: 2300, seed: 1063 },
  { id: 64, n: 5, kind: "color", obsMs: 2300, seed: 1064 },
  { id: 65, n: 5, kind: "shape", obsMs: 2200, seed: 1065 },
  { id: 66, n: 5, kind: "size", obsMs: 2200, seed: 1066 },
  { id: 67, n: 5, kind: "color", obsMs: 2100, seed: 1067 },
  { id: 68, n: 5, kind: "shape", obsMs: 2100, seed: 1068 },
  { id: 69, n: 5, kind: "size", obsMs: 2000, seed: 1069 },
  { id: 70, n: 5, kind: "color", obsMs: 2000, seed: 1070 },
  { id: 71, n: 5, kind: "shape", obsMs: 1950, seed: 1071 },
  { id: 72, n: 5, kind: "size", obsMs: 1900, seed: 1072 },
  { id: 73, n: 5, kind: "color", obsMs: 1850, seed: 1073 },
  { id: 74, n: 5, kind: "shape", obsMs: 1800, seed: 1074 },
  { id: 75, n: 5, kind: "size", obsMs: 1800, seed: 1075 },
  { id: 76, n: 6, kind: "color", obsMs: 3000, seed: 1076 },
  { id: 77, n: 6, kind: "shape", obsMs: 2900, seed: 1077 },
  { id: 78, n: 6, kind: "size", obsMs: 2900, seed: 1078 },
  { id: 79, n: 6, kind: "color", obsMs: 2800, seed: 1079 },
  { id: 80, n: 6, kind: "shape", obsMs: 2800, seed: 1080 },
  { id: 81, n: 6, kind: "size", obsMs: 2700, seed: 1081 },
  { id: 82, n: 6, kind: "color", obsMs: 2600, seed: 1082 },
  { id: 83, n: 6, kind: "shape", obsMs: 2600, seed: 1083 },
  { id: 84, n: 6, kind: "size", obsMs: 2500, seed: 1084 },
  { id: 85, n: 6, kind: "color", obsMs: 2500, seed: 1085 },
  { id: 86, n: 6, kind: "shape", obsMs: 2400, seed: 1086 },
  { id: 87, n: 6, kind: "size", obsMs: 2400, seed: 1087 },
  { id: 88, n: 6, kind: "color", obsMs: 2300, seed: 1088 },
  { id: 89, n: 6, kind: "shape", obsMs: 2300, seed: 1089 },
  { id: 90, n: 6, kind: "size", obsMs: 2200, seed: 1090 },
  { id: 91, n: 6, kind: "color", obsMs: 2100, seed: 1091 },
  { id: 92, n: 6, kind: "shape", obsMs: 2100, seed: 1092 },
  { id: 93, n: 6, kind: "size", obsMs: 2000, seed: 1093 },
  { id: 94, n: 6, kind: "color", obsMs: 2000, seed: 1094 },
  { id: 95, n: 6, kind: "shape", obsMs: 1900, seed: 1095 },
  { id: 96, n: 6, kind: "size", obsMs: 1900, seed: 1096 },
  { id: 97, n: 6, kind: "color", obsMs: 1800, seed: 1097 },
  { id: 98, n: 6, kind: "shape", obsMs: 1700, seed: 1098 },
  { id: 99, n: 6, kind: "size", obsMs: 1600, seed: 1099 },
  { id: 100, n: 6, kind: "color", obsMs: 1500, seed: 1100 },
];

export const CAMPAIGN_LEVELS = 100;

function toLevel(entry: LegacyLevel): DontBlinkLevel {
  return {
    n: entry.n,
    kind: entry.kind,
    watchMs: entry.obsMs,
    findMs: FIND_MS,
    seed: entry.seed,
    objective: { type: "clear" },
    limits: { timeSeconds: FIND_MS / 1000 },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Legacy endless generator (101+): the grid size, change kind, watch time
 * and round seed are all derived deterministically from the level number.
 */
export function generateLevel(levelNumber: number): DontBlinkLevel {
  const num = Math.max(1, Math.floor(levelNumber));
  const cycle = num % 101;
  const random = mulberry32((num * 2654435761 + 1013904223) >>> 0);
  const kind = CHANGE_KINDS[Math.floor(random() * CHANGE_KINDS.length) % CHANGE_KINDS.length] ?? "color";
  return {
    n: 5 + (cycle % 2),
    kind,
    watchMs: Math.max(1100, 1700 - (cycle % 20) * 30),
    findMs: FIND_MS,
    seed: ((num * 7919) ^ 0x9e3779b9) >>> 0,
    objective: { type: "clear" },
    limits: { timeSeconds: FIND_MS / 1000 },
  };
}

export const dontBlinkCampaign: LevelCampaign<DontBlinkLevel> = {
  gameId: "dont-blink",
  levels: staticLevels("dont-blink", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `dont-blink-${index}`,
      index,
      difficulty: 10,
      data: generateLevel(index),
    };
  },
};

export function levelConfig(index: number): DontBlinkLevel {
  return getLevel(dontBlinkCampaign, index).data;
}
