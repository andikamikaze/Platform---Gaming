/*
 * Roulette campaign data. Levels 1-100 are the handcrafted bankroll/target
 * scenarios from Gaming/roulette.js (the legacy LEVELS table, extracted
 * verbatim); 101+ is the legacy endless generator, deterministic per index.
 */
import { staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  generateLevel,
  mulberry32,
  endlessSeed,
  type RouletteLevel,
  type RouletteLevelData,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyRouletteLevel extends RouletteLevelData {
  id: number;
}

/** The 100 legacy scenarios, in their original order. */
const LEGACY_LEVELS: readonly LegacyRouletteLevel[] = [
  { id: 1, start: 200, target: 300, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1001 },
  { id: 2, start: 200, target: 325, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1002 },
  { id: 3, start: 250, target: 375, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1003 },
  { id: 4, start: 200, target: 350, limit: 13, minBet: 5, chips: [5, 10, 25], seed: 1004 },
  { id: 5, start: 300, target: 450, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1005 },
  { id: 6, start: 150, target: 250, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1006 },
  { id: 7, start: 200, target: 400, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1007 },
  { id: 8, start: 250, target: 400, limit: 13, minBet: 5, chips: [5, 10, 25], seed: 1008 },
  { id: 9, start: 300, target: 500, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1009 },
  { id: 10, start: 200, target: 400, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1010 },
  { id: 11, start: 200, target: 400, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1011 },
  { id: 12, start: 250, target: 500, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1012 },
  { id: 13, start: 150, target: 300, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1013 },
  { id: 14, start: 300, target: 600, limit: 14, minBet: 10, chips: [5, 10, 25, 50], seed: 1014 },
  { id: 15, start: 200, target: 450, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1015 },
  { id: 16, start: 250, target: 500, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1016 },
  { id: 17, start: 300, target: 600, limit: 12, minBet: 10, chips: [10, 25, 50], seed: 1017 },
  { id: 18, start: 200, target: 400, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1018 },
  { id: 19, start: 150, target: 300, limit: 11, minBet: 5, chips: [5, 10, 25], seed: 1019 },
  { id: 20, start: 250, target: 500, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1020 },
  { id: 21, start: 200, target: 450, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1021 },
  { id: 22, start: 200, target: 500, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1022 },
  { id: 23, start: 250, target: 550, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1023 },
  { id: 24, start: 300, target: 700, limit: 13, minBet: 10, chips: [10, 25, 50], seed: 1024 },
  { id: 25, start: 150, target: 350, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1025 },
  { id: 26, start: 200, target: 500, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1026 },
  { id: 27, start: 250, target: 625, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1027 },
  { id: 28, start: 300, target: 750, limit: 14, minBet: 10, chips: [10, 25, 50], seed: 1028 },
  { id: 29, start: 200, target: 450, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1029 },
  { id: 30, start: 150, target: 375, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1030 },
  { id: 31, start: 250, target: 500, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1031 },
  { id: 32, start: 200, target: 500, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1032 },
  { id: 33, start: 300, target: 650, limit: 12, minBet: 10, chips: [10, 25, 50], seed: 1033 },
  { id: 34, start: 200, target: 450, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1034 },
  { id: 35, start: 250, target: 600, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1035 },
  { id: 36, start: 200, target: 500, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1036 },
  { id: 37, start: 150, target: 375, limit: 11, minBet: 5, chips: [5, 10, 25], seed: 1037 },
  { id: 38, start: 300, target: 750, limit: 12, minBet: 10, chips: [10, 25, 50], seed: 1038 },
  { id: 39, start: 250, target: 625, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1039 },
  { id: 40, start: 200, target: 500, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1040 },
  { id: 41, start: 200, target: 500, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1041 },
  { id: 42, start: 250, target: 625, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1042 },
  { id: 43, start: 300, target: 750, limit: 11, minBet: 10, chips: [10, 25, 50], seed: 1043 },
  { id: 44, start: 150, target: 375, limit: 10, minBet: 5, chips: [5, 10, 25], seed: 1044 },
  { id: 45, start: 200, target: 500, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1045 },
  { id: 46, start: 250, target: 625, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1046 },
  { id: 47, start: 300, target: 750, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1047 },
  { id: 48, start: 200, target: 500, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1048 },
  { id: 49, start: 150, target: 375, limit: 9, minBet: 5, chips: [5, 10, 25], seed: 1049 },
  { id: 50, start: 250, target: 625, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1050 },
  { id: 51, start: 200, target: 550, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1051 },
  { id: 52, start: 300, target: 750, limit: 9, minBet: 10, chips: [10, 25, 50, 100], seed: 1052 },
  { id: 53, start: 250, target: 650, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1053 },
  { id: 54, start: 200, target: 500, limit: 8, minBet: 5, chips: [5, 10, 25, 50], seed: 1054 },
  { id: 55, start: 150, target: 400, limit: 10, minBet: 5, chips: [5, 10, 25], seed: 1055 },
  { id: 56, start: 200, target: 550, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1056 },
  { id: 57, start: 250, target: 700, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1057 },
  { id: 58, start: 300, target: 800, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1058 },
  { id: 59, start: 200, target: 600, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1059 },
  { id: 60, start: 150, target: 450, limit: 11, minBet: 5, chips: [5, 10, 25], seed: 1060 },
  { id: 61, start: 250, target: 625, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1061 },
  { id: 62, start: 200, target: 500, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1062 },
  { id: 63, start: 300, target: 750, limit: 9, minBet: 10, chips: [10, 25, 50, 100], seed: 1063 },
  { id: 64, start: 200, target: 550, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1064 },
  { id: 65, start: 250, target: 750, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1065 },
  { id: 66, start: 200, target: 600, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1066 },
  { id: 67, start: 150, target: 450, limit: 10, minBet: 5, chips: [5, 10, 25], seed: 1067 },
  { id: 68, start: 300, target: 900, limit: 12, minBet: 10, chips: [10, 25, 50, 100], seed: 1068 },
  { id: 69, start: 250, target: 750, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1069 },
  { id: 70, start: 200, target: 600, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1070 },
  { id: 71, start: 200, target: 600, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1071 },
  { id: 72, start: 150, target: 450, limit: 9, minBet: 5, chips: [5, 10, 25], seed: 1072 },
  { id: 73, start: 300, target: 900, limit: 11, minBet: 10, chips: [10, 25, 50, 100], seed: 1073 },
  { id: 74, start: 250, target: 750, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1074 },
  { id: 75, start: 200, target: 600, limit: 8, minBet: 5, chips: [5, 10, 25, 50], seed: 1075 },
  { id: 76, start: 150, target: 450, limit: 8, minBet: 5, chips: [5, 10, 25], seed: 1076 },
  { id: 77, start: 250, target: 700, limit: 9, minBet: 10, chips: [10, 25, 50, 100], seed: 1077 },
  { id: 78, start: 300, target: 850, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1078 },
  { id: 79, start: 200, target: 550, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1079 },
  { id: 80, start: 200, target: 600, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1080 },
  { id: 81, start: 250, target: 750, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1081 },
  { id: 82, start: 300, target: 900, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1082 },
  { id: 83, start: 150, target: 450, limit: 8, minBet: 5, chips: [5, 10, 25, 50], seed: 1083 },
  { id: 84, start: 200, target: 600, limit: 8, minBet: 10, chips: [10, 25, 50, 100], seed: 1084 },
  { id: 85, start: 250, target: 750, limit: 8, minBet: 10, chips: [10, 25, 50, 100], seed: 1085 },
  { id: 86, start: 300, target: 900, limit: 9, minBet: 25, chips: [10, 25, 50, 100], seed: 1086 },
  { id: 87, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1087 },
  { id: 88, start: 150, target: 450, limit: 7, minBet: 5, chips: [5, 10, 25, 50], seed: 1088 },
  { id: 89, start: 250, target: 750, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1089 },
  { id: 90, start: 300, target: 900, limit: 8, minBet: 25, chips: [10, 25, 50, 100], seed: 1090 },
  { id: 91, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50, 100], seed: 1091 },
  { id: 92, start: 150, target: 450, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1092 },
  { id: 93, start: 250, target: 750, limit: 7, minBet: 10, chips: [10, 25, 50, 100], seed: 1093 },
  { id: 94, start: 300, target: 900, limit: 7, minBet: 25, chips: [10, 25, 50, 100], seed: 1094 },
  { id: 95, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1095 },
  { id: 96, start: 250, target: 750, limit: 7, minBet: 25, chips: [25, 50, 100], seed: 1096 },
  { id: 97, start: 300, target: 900, limit: 7, minBet: 25, chips: [10, 25, 50, 100], seed: 1097 },
  { id: 98, start: 150, target: 450, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1098 },
  { id: 99, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50, 100], seed: 1099 },
  { id: 100, start: 250, target: 750, limit: 7, minBet: 25, chips: [25, 50, 100], seed: 1100 },
];

/** The legacy campaign payloads without the legacy numeric id. */
export const ROULETTE_LEVELS: readonly RouletteLevelData[] = LEGACY_LEVELS.map((entry) => ({
  start: entry.start,
  target: entry.target,
  limit: entry.limit,
  minBet: entry.minBet,
  chips: entry.chips.slice(),
  seed: entry.seed,
}));

/** Rough 1-10 curve from target ratio, spin budget slack and chip pressure. */
export function difficultyFor(data: RouletteLevelData): number {
  const ratio = data.target / Math.max(1, data.start);
  const need = Math.ceil(Math.log2(Math.max(1, ratio))) + 4;
  const slack = data.limit - need;
  const chipPressure = data.minBet / Math.max(1, data.start);
  const raw = 2 + (ratio - 1) * 2.2 + Math.max(0, 2 - slack) + chipPressure * 10;
  return Math.max(1, Math.min(10, Math.round(raw)));
}

/** Legacy endless scenario for level 101+ (getLevelDef beyond LEVEL_COUNT). */
export function generateEndlessLevel(index: number): LevelEnvelope<RouletteLevelData> {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(index) || 0);
  const seed = endlessSeed(n);
  const generated = generateLevel(mulberry32(seed), seed);
  return {
    id: `roulette-${n}`,
    index: n,
    difficulty: difficultyFor(generated),
    data: {
      start: generated.start,
      target: generated.target,
      limit: generated.limit,
      minBet: generated.minBet,
      chips: generated.chips,
      seed: generated.seed,
    },
  };
}

export const rouletteCampaign: LevelCampaign<RouletteLevelData> = {
  gameId: "roulette",
  levels: staticLevels("roulette", ROULETTE_LEVELS, {
    difficulty: (index) => {
      const level = ROULETTE_LEVELS[index - 1];
      return level ? difficultyFor(level) : undefined;
    },
  }),
  generate: generateEndlessLevel,
};

/** Level for gameplay: static 1-100, seeded endless 101+. */
export function levelConfig(index: number): RouletteLevel {
  const safe = Math.max(1, Math.floor(index) || 1);
  const staticLevel = safe <= CAMPAIGN_LEVELS ? rouletteCampaign.levels[safe - 1] : undefined;
  const data = staticLevel?.data ?? generateEndlessLevel(safe).data;
  return { num: safe, ...data, endless: safe > CAMPAIGN_LEVELS };
}

export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `E${index - CAMPAIGN_LEVELS}`;
}
