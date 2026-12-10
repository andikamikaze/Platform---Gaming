/*
 * Yahtzee campaign data. Levels 1-100 are the handcrafted scenarios from
 * Gaming/yahtzee.js (the legacy LEVELS table, extracted verbatim). Level 101+
 * is the legacy endless generator, driven by the same seed formula so it stays
 * deterministic for a given index.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import { ROUNDS, type YahtzeeLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  startBonus: number;
  target: number;
  rounds: number;
  seed: number;
  bot: { skill: number; blunder: number; name: string };
}

/* Ported verbatim from Gaming/yahtzee.js (LEVELS). */
export const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, startBonus: 15, target: 77, rounds: 13, seed: 1103527590, bot: { skill: 0.13, blunder: 0.5, name: "Rookie" } },
  { id: 2, startBonus: 15, target: 78, rounds: 13, seed: 2207042835, bot: { skill: 0.14, blunder: 0.49, name: "Rookie" } },
  { id: 3, startBonus: 15, target: 80, rounds: 13, seed: 3310558080, bot: { skill: 0.14, blunder: 0.49, name: "Rookie" } },
  { id: 4, startBonus: 15, target: 81, rounds: 13, seed: 119106029, bot: { skill: 0.15, blunder: 0.48, name: "Rookie" } },
  { id: 5, startBonus: 15, target: 83, rounds: 13, seed: 1222621274, bot: { skill: 0.16, blunder: 0.48, name: "Rookie" } },
  { id: 6, startBonus: 15, target: 84, rounds: 13, seed: 2326136519, bot: { skill: 0.17, blunder: 0.47, name: "Rookie" } },
  { id: 7, startBonus: 15, target: 86, rounds: 13, seed: 3429651764, bot: { skill: 0.18, blunder: 0.47, name: "Rookie" } },
  { id: 8, startBonus: 15, target: 87, rounds: 13, seed: 238199713, bot: { skill: 0.18, blunder: 0.46, name: "Rookie" } },
  { id: 9, startBonus: 15, target: 89, rounds: 13, seed: 1341714958, bot: { skill: 0.19, blunder: 0.46, name: "Rookie" } },
  { id: 10, startBonus: 15, target: 91, rounds: 13, seed: 2445230203, bot: { skill: 0.2, blunder: 0.46, name: "Rookie" } },
  { id: 11, startBonus: 10, target: 92, rounds: 13, seed: 3548745448, bot: { skill: 0.21, blunder: 0.45, name: "Rookie" } },
  { id: 12, startBonus: 10, target: 94, rounds: 13, seed: 357293397, bot: { skill: 0.22, blunder: 0.45, name: "Novice" } },
  { id: 13, startBonus: 10, target: 95, rounds: 13, seed: 1460808642, bot: { skill: 0.22, blunder: 0.44, name: "Novice" } },
  { id: 14, startBonus: 10, target: 97, rounds: 13, seed: 2564323887, bot: { skill: 0.23, blunder: 0.44, name: "Novice" } },
  { id: 15, startBonus: 10, target: 98, rounds: 13, seed: 3667839132, bot: { skill: 0.24, blunder: 0.43, name: "Novice" } },
  { id: 16, startBonus: 10, target: 100, rounds: 13, seed: 476387081, bot: { skill: 0.25, blunder: 0.43, name: "Novice" } },
  { id: 17, startBonus: 10, target: 101, rounds: 13, seed: 1579902326, bot: { skill: 0.26, blunder: 0.42, name: "Novice" } },
  { id: 18, startBonus: 10, target: 103, rounds: 13, seed: 2683417571, bot: { skill: 0.26, blunder: 0.42, name: "Novice" } },
  { id: 19, startBonus: 10, target: 104, rounds: 13, seed: 3786932816, bot: { skill: 0.27, blunder: 0.41, name: "Novice" } },
  { id: 20, startBonus: 10, target: 106, rounds: 13, seed: 595480765, bot: { skill: 0.28, blunder: 0.41, name: "Novice" } },
  { id: 21, startBonus: 10, target: 108, rounds: 13, seed: 1698996010, bot: { skill: 0.29, blunder: 0.41, name: "Novice" } },
  { id: 22, startBonus: 10, target: 109, rounds: 13, seed: 2802511255, bot: { skill: 0.3, blunder: 0.4, name: "Novice" } },
  { id: 23, startBonus: 10, target: 111, rounds: 13, seed: 3906026500, bot: { skill: 0.3, blunder: 0.4, name: "Casual" } },
  { id: 24, startBonus: 10, target: 112, rounds: 13, seed: 714574449, bot: { skill: 0.31, blunder: 0.39, name: "Casual" } },
  { id: 25, startBonus: 10, target: 114, rounds: 13, seed: 1818089694, bot: { skill: 0.32, blunder: 0.39, name: "Casual" } },
  { id: 26, startBonus: 5, target: 115, rounds: 13, seed: 2921604939, bot: { skill: 0.33, blunder: 0.38, name: "Casual" } },
  { id: 27, startBonus: 5, target: 117, rounds: 13, seed: 4025120184, bot: { skill: 0.34, blunder: 0.38, name: "Casual" } },
  { id: 28, startBonus: 5, target: 118, rounds: 13, seed: 833668133, bot: { skill: 0.34, blunder: 0.37, name: "Casual" } },
  { id: 29, startBonus: 5, target: 120, rounds: 13, seed: 1937183378, bot: { skill: 0.35, blunder: 0.37, name: "Casual" } },
  { id: 30, startBonus: 5, target: 122, rounds: 13, seed: 3040698623, bot: { skill: 0.36, blunder: 0.36, name: "Casual" } },
  { id: 31, startBonus: 5, target: 123, rounds: 13, seed: 4144213868, bot: { skill: 0.37, blunder: 0.36, name: "Casual" } },
  { id: 32, startBonus: 5, target: 125, rounds: 13, seed: 952761817, bot: { skill: 0.38, blunder: 0.36, name: "Casual" } },
  { id: 33, startBonus: 5, target: 126, rounds: 13, seed: 2056277062, bot: { skill: 0.38, blunder: 0.35, name: "Casual" } },
  { id: 34, startBonus: 5, target: 128, rounds: 13, seed: 3159792307, bot: { skill: 0.39, blunder: 0.35, name: "Player" } },
  { id: 35, startBonus: 5, target: 129, rounds: 13, seed: 4263307552, bot: { skill: 0.4, blunder: 0.34, name: "Player" } },
  { id: 36, startBonus: 5, target: 131, rounds: 13, seed: 1071855501, bot: { skill: 0.41, blunder: 0.34, name: "Player" } },
  { id: 37, startBonus: 5, target: 132, rounds: 13, seed: 2175370746, bot: { skill: 0.42, blunder: 0.33, name: "Player" } },
  { id: 38, startBonus: 5, target: 134, rounds: 13, seed: 3278885991, bot: { skill: 0.42, blunder: 0.33, name: "Player" } },
  { id: 39, startBonus: 5, target: 135, rounds: 13, seed: 87433940, bot: { skill: 0.43, blunder: 0.32, name: "Player" } },
  { id: 40, startBonus: 5, target: 137, rounds: 13, seed: 1190949185, bot: { skill: 0.44, blunder: 0.32, name: "Player" } },
  { id: 41, startBonus: 0, target: 139, rounds: 13, seed: 2294464430, bot: { skill: 0.45, blunder: 0.32, name: "Player" } },
  { id: 42, startBonus: 0, target: 140, rounds: 13, seed: 3397979675, bot: { skill: 0.46, blunder: 0.31, name: "Player" } },
  { id: 43, startBonus: 0, target: 142, rounds: 13, seed: 206527624, bot: { skill: 0.46, blunder: 0.31, name: "Player" } },
  { id: 44, startBonus: 0, target: 143, rounds: 13, seed: 1310042869, bot: { skill: 0.47, blunder: 0.3, name: "Player" } },
  { id: 45, startBonus: 0, target: 145, rounds: 13, seed: 2413558114, bot: { skill: 0.48, blunder: 0.3, name: "Sharp" } },
  { id: 46, startBonus: 0, target: 146, rounds: 13, seed: 3517073359, bot: { skill: 0.49, blunder: 0.29, name: "Sharp" } },
  { id: 47, startBonus: 0, target: 148, rounds: 13, seed: 325621308, bot: { skill: 0.5, blunder: 0.29, name: "Sharp" } },
  { id: 48, startBonus: 0, target: 149, rounds: 13, seed: 1429136553, bot: { skill: 0.5, blunder: 0.28, name: "Sharp" } },
  { id: 49, startBonus: 0, target: 151, rounds: 13, seed: 2532651798, bot: { skill: 0.51, blunder: 0.28, name: "Sharp" } },
  { id: 50, startBonus: 0, target: 153, rounds: 13, seed: 3636167043, bot: { skill: 0.52, blunder: 0.28, name: "Sharp" } },
  { id: 51, startBonus: 0, target: 154, rounds: 13, seed: 444714992, bot: { skill: 0.53, blunder: 0.27, name: "Sharp" } },
  { id: 52, startBonus: 0, target: 156, rounds: 13, seed: 1548230237, bot: { skill: 0.54, blunder: 0.27, name: "Sharp" } },
  { id: 53, startBonus: 0, target: 157, rounds: 13, seed: 2651745482, bot: { skill: 0.54, blunder: 0.26, name: "Sharp" } },
  { id: 54, startBonus: 0, target: 159, rounds: 13, seed: 3755260727, bot: { skill: 0.55, blunder: 0.26, name: "Sharp" } },
  { id: 55, startBonus: 0, target: 160, rounds: 13, seed: 563808676, bot: { skill: 0.56, blunder: 0.25, name: "Sharp" } },
  { id: 56, startBonus: 0, target: 162, rounds: 13, seed: 1667323921, bot: { skill: 0.57, blunder: 0.25, name: "Pro" } },
  { id: 57, startBonus: 0, target: 163, rounds: 13, seed: 2770839166, bot: { skill: 0.58, blunder: 0.24, name: "Pro" } },
  { id: 58, startBonus: 0, target: 165, rounds: 13, seed: 3874354411, bot: { skill: 0.58, blunder: 0.24, name: "Pro" } },
  { id: 59, startBonus: 0, target: 166, rounds: 13, seed: 682902360, bot: { skill: 0.59, blunder: 0.23, name: "Pro" } },
  { id: 60, startBonus: 0, target: 168, rounds: 13, seed: 1786417605, bot: { skill: 0.6, blunder: 0.23, name: "Pro" } },
  { id: 61, startBonus: 0, target: 170, rounds: 13, seed: 2889932850, bot: { skill: 0.61, blunder: 0.23, name: "Pro" } },
  { id: 62, startBonus: 0, target: 172, rounds: 13, seed: 3993448095, bot: { skill: 0.62, blunder: 0.22, name: "Pro" } },
  { id: 63, startBonus: 0, target: 174, rounds: 13, seed: 801996044, bot: { skill: 0.62, blunder: 0.22, name: "Pro" } },
  { id: 64, startBonus: 0, target: 176, rounds: 13, seed: 1905511289, bot: { skill: 0.63, blunder: 0.21, name: "Pro" } },
  { id: 65, startBonus: 0, target: 178, rounds: 13, seed: 3009026534, bot: { skill: 0.64, blunder: 0.21, name: "Pro" } },
  { id: 66, startBonus: 0, target: 180, rounds: 13, seed: 4112541779, bot: { skill: 0.65, blunder: 0.2, name: "Pro" } },
  { id: 67, startBonus: 0, target: 182, rounds: 13, seed: 921089728, bot: { skill: 0.66, blunder: 0.2, name: "Ace" } },
  { id: 68, startBonus: 0, target: 184, rounds: 13, seed: 2024604973, bot: { skill: 0.66, blunder: 0.19, name: "Ace" } },
  { id: 69, startBonus: 0, target: 186, rounds: 13, seed: 3128120218, bot: { skill: 0.67, blunder: 0.19, name: "Ace" } },
  { id: 70, startBonus: 0, target: 189, rounds: 13, seed: 4231635463, bot: { skill: 0.68, blunder: 0.18, name: "Ace" } },
  { id: 71, startBonus: 0, target: 191, rounds: 13, seed: 1040183412, bot: { skill: 0.69, blunder: 0.18, name: "Ace" } },
  { id: 72, startBonus: 0, target: 193, rounds: 13, seed: 2143698657, bot: { skill: 0.7, blunder: 0.18, name: "Ace" } },
  { id: 73, startBonus: 0, target: 195, rounds: 13, seed: 3247213902, bot: { skill: 0.7, blunder: 0.17, name: "Ace" } },
  { id: 74, startBonus: 0, target: 197, rounds: 13, seed: 55761851, bot: { skill: 0.71, blunder: 0.17, name: "Ace" } },
  { id: 75, startBonus: 0, target: 199, rounds: 13, seed: 1159277096, bot: { skill: 0.72, blunder: 0.16, name: "Ace" } },
  { id: 76, startBonus: 0, target: 201, rounds: 13, seed: 2262792341, bot: { skill: 0.73, blunder: 0.16, name: "Ace" } },
  { id: 77, startBonus: 0, target: 203, rounds: 13, seed: 3366307586, bot: { skill: 0.74, blunder: 0.15, name: "Ace" } },
  { id: 78, startBonus: 0, target: 205, rounds: 13, seed: 174855535, bot: { skill: 0.74, blunder: 0.15, name: "Master" } },
  { id: 79, startBonus: 0, target: 207, rounds: 13, seed: 1278370780, bot: { skill: 0.75, blunder: 0.14, name: "Master" } },
  { id: 80, startBonus: 0, target: 209, rounds: 13, seed: 2381886025, bot: { skill: 0.76, blunder: 0.14, name: "Master" } },
  { id: 81, startBonus: 0, target: 211, rounds: 13, seed: 3485401270, bot: { skill: 0.77, blunder: 0.14, name: "Master" } },
  { id: 82, startBonus: 0, target: 213, rounds: 13, seed: 293949219, bot: { skill: 0.78, blunder: 0.13, name: "Master" } },
  { id: 83, startBonus: 0, target: 215, rounds: 13, seed: 1397464464, bot: { skill: 0.78, blunder: 0.13, name: "Master" } },
  { id: 84, startBonus: 0, target: 217, rounds: 13, seed: 2500979709, bot: { skill: 0.79, blunder: 0.12, name: "Master" } },
  { id: 85, startBonus: 0, target: 219, rounds: 13, seed: 3604494954, bot: { skill: 0.8, blunder: 0.12, name: "Master" } },
  { id: 86, startBonus: 0, target: 221, rounds: 13, seed: 413042903, bot: { skill: 0.81, blunder: 0.11, name: "Master" } },
  { id: 87, startBonus: 0, target: 223, rounds: 13, seed: 1516558148, bot: { skill: 0.82, blunder: 0.11, name: "Master" } },
  { id: 88, startBonus: 0, target: 225, rounds: 13, seed: 2620073393, bot: { skill: 0.82, blunder: 0.1, name: "Master" } },
  { id: 89, startBonus: 0, target: 227, rounds: 13, seed: 3723588638, bot: { skill: 0.83, blunder: 0.1, name: "Grandmaster" } },
  { id: 90, startBonus: 0, target: 230, rounds: 13, seed: 532136587, bot: { skill: 0.84, blunder: 0.1, name: "Grandmaster" } },
  { id: 91, startBonus: 0, target: 232, rounds: 13, seed: 1635651832, bot: { skill: 0.85, blunder: 0.09, name: "Grandmaster" } },
  { id: 92, startBonus: 0, target: 234, rounds: 13, seed: 2739167077, bot: { skill: 0.86, blunder: 0.09, name: "Grandmaster" } },
  { id: 93, startBonus: 0, target: 236, rounds: 13, seed: 3842682322, bot: { skill: 0.86, blunder: 0.08, name: "Grandmaster" } },
  { id: 94, startBonus: 0, target: 238, rounds: 13, seed: 651230271, bot: { skill: 0.87, blunder: 0.08, name: "Grandmaster" } },
  { id: 95, startBonus: 0, target: 240, rounds: 13, seed: 1754745516, bot: { skill: 0.88, blunder: 0.07, name: "Grandmaster" } },
  { id: 96, startBonus: 0, target: 240, rounds: 13, seed: 2858260761, bot: { skill: 0.89, blunder: 0.07, name: "Grandmaster" } },
  { id: 97, startBonus: 0, target: 240, rounds: 13, seed: 3961776006, bot: { skill: 0.9, blunder: 0.06, name: "Grandmaster" } },
  { id: 98, startBonus: 0, target: 240, rounds: 13, seed: 770323955, bot: { skill: 0.9, blunder: 0.06, name: "Grandmaster" } },
  { id: 99, startBonus: 0, target: 240, rounds: 13, seed: 1873839200, bot: { skill: 0.91, blunder: 0.05, name: "Grandmaster" } },
  { id: 100, startBonus: 0, target: 240, rounds: 13, seed: 2977354445, bot: { skill: 0.92, blunder: 0.05, name: "Legend" } },
];

export function toLevel(entry: LegacyLevel): YahtzeeLevel {
  return {
    id: entry.id,
    startBonus: entry.startBonus,
    target: entry.target,
    rounds: entry.rounds,
    seed: entry.seed,
    bot: { skill: entry.bot.skill, blunder: entry.bot.blunder, name: entry.bot.name },
  };
}

export const YAHTZEE_LEVELS: readonly YahtzeeLevel[] = LEGACY_LEVELS.map(toLevel);

/** Difficulty curve for the audit/level list; the table values do the real ramp. */
export function difficultyFor(index: number): number {
  if (index > CAMPAIGN_LEVELS) return 10;
  return Math.min(10, Math.max(1, Math.round(1 + ((index - 1) * 9) / 99)));
}

const ENDLESS_NAMES = ["Legend", "Mythic", "Oracle", "Titan", "Immortal"] as const;

/**
 * Endless 101+ (legacy levelDef): the same deterministic formula, so a given
 * index always produces the same scenario.
 */
export function generateEndlessLevel(index: number): LevelEnvelope<YahtzeeLevel> {
  const num = Math.max(CAMPAIGN_LEVELS + 1, index | 0);
  const over = num - CAMPAIGN_LEVELS;
  const target = Math.min(300, 240 + Math.floor(over * 1.5));
  const seed = (num * 1103515245 + 12345) >>> 0;
  const skill = Math.min(0.98, 0.92 + over * 0.002);
  const blunder = Math.max(0.01, 0.05 - over * 0.001);
  const name = ENDLESS_NAMES[Math.min(ENDLESS_NAMES.length - 1, Math.floor(over / 25))] ?? "Legend";
  return {
    id: `yahtzee-${num}`,
    index: num,
    difficulty: 10,
    data: {
      id: num,
      startBonus: 0,
      target,
      rounds: ROUNDS,
      seed,
      bot: { skill: Number(skill.toFixed(2)), blunder: Number(blunder.toFixed(2)), name },
      endless: true,
    },
  };
}

export const YAHTZEE_CAMPAIGN: LevelCampaign<YahtzeeLevel> = {
  gameId: "yahtzee",
  levels: staticLevels("yahtzee", YAHTZEE_LEVELS, { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

/** Level for gameplay: static 1-100, deterministic endless 101+. */
export function levelConfig(index: number): YahtzeeLevel {
  return getLevel(YAHTZEE_CAMPAIGN, index).data;
}
