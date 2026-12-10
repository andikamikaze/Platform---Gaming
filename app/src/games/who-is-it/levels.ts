/*
 * Campaign data for who-is-it. Levels 1-100 are the handcrafted cases ported
 * verbatim from Gaming/who-is-it.js; 101+ is the legacy deterministic
 * endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  CHARS,
  type CampaignCase,
  type Difficulty,
  clampLevel,
} from "./logic";

export type WhoIsItLevel = CampaignCase;

interface LegacyLevel extends CampaignCase {
  id: number;
}

/* Ported verbatim from Gaming/who-is-it.js (100 handcrafted cases). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, p0: 4, p1: 0, diff: "easy", miss: true },
  { id: 2, p0: 10, p1: 8, diff: "easy", miss: true },
  { id: 3, p0: 1, p1: 6, diff: "easy", miss: true },
  { id: 4, p0: 15, p1: 12, diff: "easy", miss: true },
  { id: 5, p0: 7, p1: 3, diff: "easy", miss: true },
  { id: 6, p0: 18, p1: 21, diff: "easy", miss: true },
  { id: 7, p0: 2, p1: 9, diff: "easy", miss: true },
  { id: 8, p0: 13, p1: 16, diff: "easy", miss: true },
  { id: 9, p0: 20, p1: 5, diff: "easy", miss: true },
  { id: 10, p0: 11, p1: 23, diff: "easy", miss: true },
  { id: 11, p0: 22, p1: 14, diff: "easy", miss: true },
  { id: 12, p0: 6, p1: 19, diff: "easy", miss: true },
  { id: 13, p0: 17, p1: 1, diff: "easy", miss: true },
  { id: 14, p0: 3, p1: 20, diff: "easy", miss: true },
  { id: 15, p0: 9, p1: 7, diff: "easy", miss: true },
  { id: 16, p0: 5, p1: 11, diff: "easy", miss: true },
  { id: 17, p0: 23, p1: 2, diff: "easy", miss: true },
  { id: 18, p0: 14, p1: 18, diff: "easy", miss: true },
  { id: 19, p0: 8, p1: 22, diff: "easy", miss: true },
  { id: 20, p0: 19, p1: 4, diff: "easy", miss: true },
  { id: 21, p0: 0, p1: 15, diff: "easy", miss: true },
  { id: 22, p0: 12, p1: 10, diff: "easy", miss: true },
  { id: 23, p0: 16, p1: 13, diff: "easy", miss: true },
  { id: 24, p0: 21, p1: 17, diff: "easy", miss: true },
  { id: 25, p0: 7, p1: 23, diff: "easy", miss: true },
  { id: 26, p0: 4, p1: 19, diff: "normal", miss: true },
  { id: 27, p0: 11, p1: 5, diff: "normal", miss: true },
  { id: 28, p0: 20, p1: 8, diff: "normal", miss: true },
  { id: 29, p0: 2, p1: 14, diff: "normal", miss: true },
  { id: 30, p0: 15, p1: 3, diff: "normal", miss: true },
  { id: 31, p0: 9, p1: 22, diff: "normal", miss: true },
  { id: 32, p0: 6, p1: 0, diff: "normal", miss: true },
  { id: 33, p0: 18, p1: 12, diff: "normal", miss: true },
  { id: 34, p0: 1, p1: 21, diff: "normal", miss: true },
  { id: 35, p0: 13, p1: 7, diff: "normal", miss: true },
  { id: 36, p0: 23, p1: 16, diff: "normal", miss: true },
  { id: 37, p0: 10, p1: 2, diff: "normal", miss: true },
  { id: 38, p0: 17, p1: 4, diff: "normal", miss: true },
  { id: 39, p0: 5, p1: 20, diff: "normal", miss: true },
  { id: 40, p0: 22, p1: 11, diff: "normal", miss: true },
  { id: 41, p0: 8, p1: 6, diff: "normal", miss: true },
  { id: 42, p0: 14, p1: 1, diff: "normal", miss: true },
  { id: 43, p0: 3, p1: 18, diff: "normal", miss: true },
  { id: 44, p0: 19, p1: 9, diff: "normal", miss: true },
  { id: 45, p0: 12, p1: 23, diff: "normal", miss: true },
  { id: 46, p0: 0, p1: 17, diff: "normal", miss: true },
  { id: 47, p0: 21, p1: 10, diff: "normal", miss: true },
  { id: 48, p0: 16, p1: 15, diff: "normal", miss: true },
  { id: 49, p0: 7, p1: 13, diff: "normal", miss: true },
  { id: 50, p0: 4, p1: 22, diff: "normal", miss: true },
  { id: 51, p0: 11, p1: 3, diff: "normal", miss: true },
  { id: 52, p0: 20, p1: 6, diff: "normal", miss: true },
  { id: 53, p0: 2, p1: 19, diff: "normal", miss: true },
  { id: 54, p0: 15, p1: 8, diff: "normal", miss: true },
  { id: 55, p0: 9, p1: 0, diff: "normal", miss: true },
  { id: 56, p0: 18, p1: 5, diff: "normal", miss: true },
  { id: 57, p0: 1, p1: 23, diff: "normal", miss: true },
  { id: 58, p0: 13, p1: 14, diff: "normal", miss: true },
  { id: 59, p0: 6, p1: 21, diff: "normal", miss: true },
  { id: 60, p0: 22, p1: 7, diff: "normal", miss: true },
  { id: 61, p0: 10, p1: 16, diff: "normal", miss: true },
  { id: 62, p0: 17, p1: 12, diff: "normal", miss: true },
  { id: 63, p0: 5, p1: 2, diff: "normal", miss: true },
  { id: 64, p0: 23, p1: 4, diff: "normal", miss: true },
  { id: 65, p0: 8, p1: 20, diff: "normal", miss: true },
  { id: 66, p0: 14, p1: 11, diff: "normal", miss: true },
  { id: 67, p0: 3, p1: 9, diff: "normal", miss: true },
  { id: 68, p0: 19, p1: 15, diff: "normal", miss: true },
  { id: 69, p0: 12, p1: 18, diff: "normal", miss: true },
  { id: 70, p0: 0, p1: 1, diff: "normal", miss: true },
  { id: 71, p0: 21, p1: 6, diff: "normal", miss: true },
  { id: 72, p0: 16, p1: 23, diff: "normal", miss: true },
  { id: 73, p0: 7, p1: 10, diff: "normal", miss: true },
  { id: 74, p0: 4, p1: 17, diff: "normal", miss: true },
  { id: 75, p0: 11, p1: 13, diff: "normal", miss: true },
  { id: 76, p0: 20, p1: 2, diff: "normal", miss: true },
  { id: 77, p0: 15, p1: 22, diff: "normal", miss: true },
  { id: 78, p0: 9, p1: 5, diff: "normal", miss: true },
  { id: 79, p0: 18, p1: 8, diff: "normal", miss: true },
  { id: 80, p0: 1, p1: 14, diff: "normal", miss: true },
  { id: 81, p0: 13, p1: 19, diff: "normal", miss: true },
  { id: 82, p0: 6, p1: 3, diff: "normal", miss: true },
  { id: 83, p0: 22, p1: 12, diff: "normal", miss: true },
  { id: 84, p0: 10, p1: 0, diff: "normal", miss: true },
  { id: 85, p0: 17, p1: 21, diff: "normal", miss: true },
  { id: 86, p0: 5, p1: 16, diff: "normal", miss: true },
  { id: 87, p0: 23, p1: 7, diff: "normal", miss: true },
  { id: 88, p0: 8, p1: 15, diff: "normal", miss: true },
  { id: 89, p0: 14, p1: 20, diff: "normal", miss: true },
  { id: 90, p0: 3, p1: 4, diff: "normal", miss: true },
  { id: 91, p0: 19, p1: 11, diff: "normal", miss: true },
  { id: 92, p0: 12, p1: 9, diff: "normal", miss: true },
  { id: 93, p0: 0, p1: 18, diff: "normal", miss: true },
  { id: 94, p0: 21, p1: 2, diff: "normal", miss: true },
  { id: 95, p0: 16, p1: 6, diff: "normal", miss: true },
  { id: 96, p0: 7, p1: 22, diff: "normal", miss: true },
  { id: 97, p0: 4, p1: 13, diff: "normal", miss: true },
  { id: 98, p0: 11, p1: 1, diff: "normal", miss: true },
  { id: 99, p0: 20, p1: 17, diff: "normal", miss: true },
  { id: 100, p0: 2, p1: 23, diff: "normal", miss: true },
];

export { CAMPAIGN_LEVELS };

function toLevel(entry: LegacyLevel): WhoIsItLevel {
  return { p0: entry.p0, p1: entry.p1, diff: entry.diff, miss: entry.miss };
}

function difficultyFor(index: number): number {
  const entry = LEGACY_LEVELS[index - 1];
  if (!entry) return 1;
  return entry.diff === "normal" ? Math.min(10, 5 + Math.floor(index / 25)) : Math.min(4, 1 + Math.floor(index / 10));
}

/**
 * Deterministic endless case for 101+. Fair/balanced: two different
 * characters and difficulty that scales with the tier.
 */
export function generateEndlessCase(levelNumber: number): WhoIsItLevel {
  const n = clampLevel(levelNumber);
  let seed = (n * 1103515245 + 12345) >>> 0;
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const p1 = Math.floor(random() * CHARS.length);
  let p0 = Math.floor(random() * CHARS.length);
  if (p0 === p1) p0 = (p0 + 1 + Math.floor(random() * (CHARS.length - 1))) % CHARS.length;
  const tier = n - CAMPAIGN_LEVELS;
  const diff: Difficulty = tier > 30 || random() < Math.min(0.85, 0.45 + tier * 0.01) ? "normal" : "easy";
  const miss = tier < 20 ? true : random() < 0.85;
  return { p0, p1, diff, miss };
}

export const whoIsItCampaign: LevelCampaign<WhoIsItLevel> = {
  gameId: "who-is-it",
  levels: staticLevels("who-is-it", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `who-is-it-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessCase(index),
    };
  },
};

export function levelConfig(index: number): WhoIsItLevel {
  return getLevel(whoIsItCampaign, index).data;
}
