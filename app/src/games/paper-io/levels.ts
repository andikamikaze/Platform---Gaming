/*
 * Campaign data for paper-io. Levels 1-100 are the curated arenas from
 * Gaming/paper-io.js (verbatim); 101+ is the legacy deterministic endless
 * generator, seeded by level number so every run of a level is identical.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { MODIFIER_IDS, mulberry32, type PaperIoLevel, type PaperIoModifier } from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  name: string;
  seed: number;
  time: number;
  target: number;
  bots: number;
  skill: number;
  mod: PaperIoModifier;
}

/* Ported verbatim from Gaming/paper-io.js (100 curated arenas). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Claim", seed: 1001, time: 120, target: 6, bots: 1, skill: 0.04, mod: "calm" },
  { id: 2, name: "Open Field", seed: 1002, time: 120, target: 6, bots: 1, skill: 0.06, mod: "calm" },
  { id: 3, name: "Small Loop", seed: 1003, time: 118, target: 6, bots: 1, skill: 0.08, mod: "calm" },
  { id: 4, name: "Corner Start", seed: 1004, time: 118, target: 7, bots: 1, skill: 0.1, mod: "normal" },
  { id: 5, name: "Quick Return", seed: 1005, time: 116, target: 7, bots: 1, skill: 0.12, mod: "normal" },
  { id: 6, name: "Wider Net", seed: 1006, time: 116, target: 7, bots: 1, skill: 0.14, mod: "normal" },
  { id: 7, name: "Trail Guard", seed: 1007, time: 114, target: 7, bots: 1, skill: 0.16, mod: "normal" },
  { id: 8, name: "Short Clock", seed: 1008, time: 112, target: 8, bots: 1, skill: 0.18, mod: "normal" },
  { id: 9, name: "Two Corners", seed: 1009, time: 110, target: 8, bots: 1, skill: 0.2, mod: "normal" },
  { id: 10, name: "Rival Surge", seed: 7710, time: 110, target: 8, bots: 2, skill: 0.1, mod: "calm" },
  { id: 11, name: "Double Claim", seed: 1011, time: 110, target: 8, bots: 2, skill: 0.14, mod: "normal" },
  { id: 12, name: "Split Arena", seed: 1012, time: 108, target: 9, bots: 2, skill: 0.16, mod: "normal" },
  { id: 13, name: "Trail Pressure", seed: 1013, time: 108, target: 9, bots: 2, skill: 0.18, mod: "normal" },
  { id: 14, name: "Tight Clock", seed: 1014, time: 106, target: 9, bots: 2, skill: 0.2, mod: "normal" },
  { id: 15, name: "Greedy Pair", seed: 1015, time: 106, target: 10, bots: 2, skill: 0.22, mod: "greedy" },
  { id: 16, name: "Cross Cut", seed: 1016, time: 104, target: 10, bots: 2, skill: 0.24, mod: "normal" },
  { id: 17, name: "Corner Siege", seed: 1017, time: 104, target: 10, bots: 2, skill: 0.26, mod: "normal" },
  { id: 18, name: "Land Rush", seed: 1018, time: 102, target: 10, bots: 2, skill: 0.28, mod: "greedy" },
  { id: 19, name: "No Retreat", seed: 1019, time: 102, target: 11, bots: 2, skill: 0.3, mod: "normal" },
  { id: 20, name: "Twin Hunters", seed: 7720, time: 100, target: 11, bots: 2, skill: 0.32, mod: "greedy" },
  { id: 21, name: "Pincer", seed: 1021, time: 100, target: 11, bots: 2, skill: 0.34, mod: "normal" },
  { id: 22, name: "Fast Loop", seed: 1022, time: 98, target: 11, bots: 2, skill: 0.35, mod: "normal" },
  { id: 23, name: "Edge Play", seed: 1023, time: 98, target: 11, bots: 2, skill: 0.36, mod: "greedy" },
  { id: 24, name: "Cut and Run", seed: 1024, time: 96, target: 12, bots: 2, skill: 0.38, mod: "normal" },
  { id: 25, name: "Half Arena", seed: 1025, time: 96, target: 12, bots: 2, skill: 0.4, mod: "greedy" },
  { id: 26, name: "Double Trail", seed: 1026, time: 94, target: 12, bots: 2, skill: 0.41, mod: "normal" },
  { id: 27, name: "Keep Moving", seed: 1027, time: 94, target: 12, bots: 2, skill: 0.42, mod: "normal" },
  { id: 28, name: "Corner Trap", seed: 1028, time: 92, target: 12, bots: 2, skill: 0.44, mod: "greedy" },
  { id: 29, name: "Long Way Home", seed: 1029, time: 92, target: 13, bots: 2, skill: 0.45, mod: "normal" },
  { id: 30, name: "Three Rivals", seed: 7730, time: 90, target: 13, bots: 3, skill: 0.3, mod: "calm" },
  { id: 31, name: "Three-Way", seed: 1031, time: 90, target: 13, bots: 3, skill: 0.34, mod: "normal" },
  { id: 32, name: "Split Focus", seed: 1032, time: 88, target: 13, bots: 3, skill: 0.36, mod: "normal" },
  { id: 33, name: "No Safe Side", seed: 1033, time: 88, target: 13, bots: 3, skill: 0.38, mod: "greedy" },
  { id: 34, name: "Quick Fingers", seed: 1034, time: 86, target: 13, bots: 3, skill: 0.4, mod: "normal" },
  { id: 35, name: "Ring of Rivals", seed: 1035, time: 86, target: 14, bots: 3, skill: 0.42, mod: "greedy" },
  { id: 36, name: "Halfway Mark", seed: 1036, time: 85, target: 14, bots: 3, skill: 0.44, mod: "normal" },
  { id: 37, name: "Land Lock", seed: 1037, time: 84, target: 14, bots: 3, skill: 0.46, mod: "normal" },
  { id: 38, name: "Trail Maze", seed: 1038, time: 84, target: 14, bots: 3, skill: 0.48, mod: "greedy" },
  { id: 39, name: "Fast Rivals", seed: 1039, time: 82, target: 14, bots: 3, skill: 0.5, mod: "normal" },
  { id: 40, name: "Fortress", seed: 7740, time: 82, target: 15, bots: 3, skill: 0.52, mod: "greedy" },
  { id: 41, name: "Cut Back", seed: 1041, time: 80, target: 15, bots: 3, skill: 0.53, mod: "normal" },
  { id: 42, name: "No Mercy", seed: 1042, time: 80, target: 15, bots: 3, skill: 0.54, mod: "relentless" },
  { id: 43, name: "Shrinking Room", seed: 1043, time: 78, target: 15, bots: 3, skill: 0.55, mod: "normal" },
  { id: 44, name: "Double Loop", seed: 1044, time: 78, target: 15, bots: 3, skill: 0.56, mod: "greedy" },
  { id: 45, name: "Sharp Edge", seed: 1045, time: 76, target: 16, bots: 3, skill: 0.57, mod: "normal" },
  { id: 46, name: "Rival Wall", seed: 1046, time: 76, target: 16, bots: 3, skill: 0.58, mod: "relentless" },
  { id: 47, name: "Quick Claim", seed: 1047, time: 75, target: 16, bots: 3, skill: 0.59, mod: "normal" },
  { id: 48, name: "Tight Lines", seed: 1048, time: 75, target: 16, bots: 3, skill: 0.6, mod: "greedy" },
  { id: 49, name: "Overrun", seed: 1049, time: 74, target: 16, bots: 3, skill: 0.61, mod: "relentless" },
  { id: 50, name: "Half Century", seed: 7750, time: 74, target: 17, bots: 3, skill: 0.62, mod: "relentless" },
  { id: 51, name: "Hold the Line", seed: 1051, time: 73, target: 17, bots: 3, skill: 0.63, mod: "normal" },
  { id: 52, name: "Fast Turn", seed: 1052, time: 73, target: 17, bots: 3, skill: 0.64, mod: "greedy" },
  { id: 53, name: "No Wall", seed: 1053, time: 72, target: 17, bots: 3, skill: 0.65, mod: "normal" },
  { id: 54, name: "Deep Cut", seed: 1054, time: 72, target: 17, bots: 3, skill: 0.66, mod: "relentless" },
  { id: 55, name: "Corner Dance", seed: 1055, time: 71, target: 18, bots: 3, skill: 0.67, mod: "normal" },
  { id: 56, name: "Fast Hands", seed: 1056, time: 71, target: 18, bots: 3, skill: 0.68, mod: "greedy" },
  { id: 57, name: "Long Trail", seed: 1057, time: 70, target: 18, bots: 3, skill: 0.69, mod: "normal" },
  { id: 58, name: "Three Fronts", seed: 1058, time: 70, target: 18, bots: 3, skill: 0.7, mod: "relentless" },
  { id: 59, name: "Needle", seed: 1059, time: 69, target: 18, bots: 3, skill: 0.71, mod: "normal" },
  { id: 60, name: "Expert Arena", seed: 7760, time: 69, target: 19, bots: 3, skill: 0.72, mod: "relentless" },
  { id: 61, name: "Close Call", seed: 1061, time: 68, target: 19, bots: 3, skill: 0.73, mod: "normal" },
  { id: 62, name: "Cutthroat", seed: 1062, time: 68, target: 19, bots: 3, skill: 0.74, mod: "greedy" },
  { id: 63, name: "Last Corner", seed: 1063, time: 67, target: 19, bots: 3, skill: 0.75, mod: "relentless" },
  { id: 64, name: "Fast Clock", seed: 1064, time: 67, target: 19, bots: 3, skill: 0.76, mod: "normal" },
  { id: 65, name: "Pressure Cooker", seed: 1065, time: 66, target: 19, bots: 3, skill: 0.77, mod: "relentless" },
  { id: 66, name: "Sharp Blade", seed: 1066, time: 66, target: 20, bots: 3, skill: 0.78, mod: "normal" },
  { id: 67, name: "Razor Edge", seed: 1067, time: 65, target: 20, bots: 3, skill: 0.79, mod: "greedy" },
  { id: 68, name: "No Escape", seed: 1068, time: 65, target: 20, bots: 3, skill: 0.8, mod: "relentless" },
  { id: 69, name: "Hunted", seed: 1069, time: 64, target: 20, bots: 3, skill: 0.81, mod: "normal" },
  { id: 70, name: "Seventy", seed: 7770, time: 64, target: 20, bots: 3, skill: 0.82, mod: "relentless" },
  { id: 71, name: "Quick Draw", seed: 1071, time: 63, target: 20, bots: 3, skill: 0.83, mod: "greedy" },
  { id: 72, name: "Fast Reflex", seed: 1072, time: 63, target: 20, bots: 3, skill: 0.84, mod: "normal" },
  { id: 73, name: "Three Trails", seed: 1073, time: 62, target: 20, bots: 3, skill: 0.85, mod: "relentless" },
  { id: 74, name: "Last Stand", seed: 1074, time: 62, target: 21, bots: 3, skill: 0.86, mod: "normal" },
  { id: 75, name: "Diamond", seed: 1075, time: 61, target: 21, bots: 3, skill: 0.87, mod: "relentless" },
  { id: 76, name: "Sharp Turn", seed: 1076, time: 61, target: 21, bots: 3, skill: 0.88, mod: "greedy" },
  { id: 77, name: "Overdrive", seed: 1077, time: 60, target: 21, bots: 3, skill: 0.89, mod: "normal" },
  { id: 78, name: "No Quarter", seed: 1078, time: 60, target: 21, bots: 3, skill: 0.9, mod: "relentless" },
  { id: 79, name: "Final Gate", seed: 1079, time: 59, target: 21, bots: 3, skill: 0.91, mod: "greedy" },
  { id: 80, name: "Paper Veteran", seed: 7780, time: 59, target: 22, bots: 3, skill: 0.92, mod: "relentless" },
  { id: 81, name: "Close Quarters", seed: 1081, time: 58, target: 22, bots: 3, skill: 0.93, mod: "normal" },
  { id: 82, name: "Iron Trail", seed: 1082, time: 58, target: 22, bots: 3, skill: 0.94, mod: "relentless" },
  { id: 83, name: "Fast Claim", seed: 1083, time: 57, target: 22, bots: 3, skill: 0.95, mod: "greedy" },
  { id: 84, name: "Last Loop", seed: 1084, time: 57, target: 22, bots: 3, skill: 0.96, mod: "relentless" },
  { id: 85, name: "Double Edge", seed: 1085, time: 56, target: 22, bots: 3, skill: 0.97, mod: "normal" },
  { id: 86, name: "No Hesitation", seed: 1086, time: 56, target: 22, bots: 3, skill: 0.98, mod: "relentless" },
  { id: 87, name: "Final Cut", seed: 1087, time: 55, target: 23, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 88, name: "One Shot", seed: 1088, time: 55, target: 23, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 89, name: "Almost There", seed: 1089, time: 54, target: 23, bots: 3, skill: 0.99, mod: "normal" },
  { id: 90, name: "Gate Keeper", seed: 7790, time: 54, target: 23, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 91, name: "Paper Master", seed: 1091, time: 53, target: 23, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 92, name: "Needle Point", seed: 1092, time: 53, target: 23, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 93, name: "Final Rush", seed: 1093, time: 52, target: 24, bots: 3, skill: 0.99, mod: "normal" },
  { id: 94, name: "Blade Runner", seed: 1094, time: 52, target: 24, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 95, name: "Last Chance", seed: 1095, time: 51, target: 24, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 96, name: "No Mistakes", seed: 1096, time: 51, target: 24, bots: 3, skill: 0.99, mod: "normal" },
  { id: 97, name: "The Gauntlet", seed: 1097, time: 50, target: 24, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 98, name: "Paper Edge", seed: 1098, time: 50, target: 25, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 99, name: "The Brink", seed: 1099, time: 49, target: 25, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 100, name: "Paper King", seed: 7800, time: 55, target: 26, bots: 3, skill: 0.99, mod: "relentless" },
];

function toLevel(entry: LegacyLevel): PaperIoLevel {
  return {
    name: entry.name,
    seed: entry.seed,
    time: entry.time,
    target: entry.target,
    bots: entry.bots,
    skill: entry.skill,
    mod: entry.mod,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* Endless 101+: the legacy generator, deterministic per level number. */
export function generateEndlessLevel(levelNum: number): PaperIoLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const tier = n - CAMPAIGN_LEVELS;
  const rnd = mulberry32(Math.imul(n, 2654435761) >>> 0);
  const mod = MODIFIER_IDS[Math.floor(rnd() * MODIFIER_IDS.length)] ?? "normal";
  return {
    name: `Endless Arena ${tier}`,
    seed: (Math.imul(n, 1103515245) + 12345) >>> 0,
    time: Math.max(60, 92 - Math.floor(tier * 0.6)),
    target: Math.min(32, 18 + Math.floor(tier * 0.4)),
    bots: 3,
    skill: Math.min(0.99, 0.48 + tier * 0.008),
    mod,
  };
}

export const paperIoCampaign: LevelCampaign<PaperIoLevel> = {
  gameId: "paper-io",
  levels: staticLevels("paper-io", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `paper-io-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): PaperIoLevel {
  return getLevel(paperIoCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `Level ${index}/${CAMPAIGN_LEVELS}`;
}
