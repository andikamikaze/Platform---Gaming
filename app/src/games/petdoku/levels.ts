/*
 * Campaign data for petdoku. Levels 1-100 are the handcrafted givens ported
 * verbatim from Gaming/petdoku.js; 101+ is the deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { generateEndlessGivens, type PetCell } from "./logic";

export interface PetdokuLevel extends PuzzleLevelData {
  /** Pre-placed pets that are locked for the level. */
  givens: PetCell[];
}

interface LegacyLevel {
  id: number;
  givens: PetCell[];
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/petdoku.js (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, givens: [{ r: 2, c: 0, a: 0 }, { r: 5, c: 1, a: 1 }, { r: 1, c: 5, a: 2 }, { r: 0, c: 3, a: 4 }, { r: 3, c: 2, a: 5 }] },
  { id: 2, givens: [{ r: 5, c: 5, a: 0 }, { r: 3, c: 4, a: 1 }, { r: 1, c: 3, a: 2 }, { r: 4, c: 2, a: 4 }, { r: 2, c: 1, a: 5 }] },
  { id: 3, givens: [{ r: 1, c: 5, a: 0 }, { r: 3, c: 4, a: 1 }, { r: 2, c: 1, a: 2 }, { r: 0, c: 2, a: 4 }, { r: 5, c: 3, a: 5 }] },
  { id: 4, givens: [{ r: 5, c: 2, a: 0 }, { r: 1, c: 3, a: 1 }, { r: 4, c: 0, a: 2 }, { r: 2, c: 1, a: 4 }, { r: 0, c: 5, a: 5 }] },
  { id: 5, givens: [{ r: 5, c: 0, a: 0 }, { r: 4, c: 2, a: 1 }, { r: 2, c: 1, a: 3 }, { r: 0, c: 3, a: 4 }, { r: 1, c: 5, a: 5 }] },
  { id: 6, givens: [{ r: 0, c: 4, a: 0 }, { r: 4, c: 5, a: 1 }, { r: 2, c: 0, a: 3 }, { r: 5, c: 1, a: 4 }, { r: 3, c: 3, a: 5 }] },
  { id: 7, givens: [{ r: 1, c: 1, a: 0 }, { r: 2, c: 3, a: 1 }, { r: 3, c: 0, a: 2 }, { r: 0, c: 5, a: 4 }, { r: 5, c: 2, a: 5 }] },
  { id: 8, givens: [{ r: 0, c: 0, a: 0 }, { r: 4, c: 4, a: 1 }, { r: 2, c: 5, a: 2 }, { r: 1, c: 3, a: 3 }, { r: 3, c: 2, a: 4 }] },
  { id: 9, givens: [{ r: 5, c: 5, a: 0 }, { r: 4, c: 0, a: 1 }, { r: 2, c: 4, a: 3 }, { r: 0, c: 3, a: 4 }, { r: 1, c: 1, a: 5 }] },
  { id: 10, givens: [{ r: 1, c: 0, a: 0 }, { r: 2, c: 2, a: 1 }, { r: 3, c: 4, a: 2 }, { r: 5, c: 3, a: 3 }, { r: 0, c: 5, a: 4 }] },
  { id: 11, givens: [{ r: 1, c: 0, a: 1 }, { r: 0, c: 3, a: 2 }, { r: 3, c: 2, a: 3 }, { r: 5, c: 1, a: 4 }] },
  { id: 12, givens: [{ r: 2, c: 5, a: 1 }, { r: 1, c: 3, a: 2 }, { r: 0, c: 0, a: 4 }, { r: 3, c: 2, a: 5 }] },
  { id: 13, givens: [{ r: 0, c: 2, a: 0 }, { r: 4, c: 0, a: 2 }, { r: 3, c: 3, a: 3 }, { r: 5, c: 5, a: 5 }] },
  { id: 14, givens: [{ r: 2, c: 2, a: 0 }, { r: 3, c: 5, a: 1 }, { r: 5, c: 4, a: 3 }, { r: 1, c: 0, a: 4 }] },
  { id: 15, givens: [{ r: 2, c: 2, a: 0 }, { r: 3, c: 0, a: 3 }, { r: 1, c: 4, a: 4 }, { r: 5, c: 3, a: 5 }] },
  { id: 16, givens: [{ r: 5, c: 0, a: 0 }, { r: 3, c: 3, a: 1 }, { r: 2, c: 1, a: 2 }, { r: 0, c: 2, a: 3 }] },
  { id: 17, givens: [{ r: 2, c: 3, a: 0 }, { r: 5, c: 4, a: 1 }, { r: 4, c: 2, a: 2 }, { r: 3, c: 0, a: 5 }] },
  { id: 18, givens: [{ r: 3, c: 0, a: 0 }, { r: 4, c: 4, a: 1 }, { r: 0, c: 1, a: 3 }, { r: 5, c: 2, a: 5 }] },
  { id: 19, givens: [{ r: 4, c: 4, a: 0 }, { r: 0, c: 3, a: 3 }, { r: 5, c: 1, a: 4 }, { r: 2, c: 0, a: 5 }] },
  { id: 20, givens: [{ r: 0, c: 3, a: 0 }, { r: 3, c: 4, a: 1 }, { r: 2, c: 1, a: 2 }, { r: 4, c: 0, a: 5 }] },
  { id: 21, givens: [{ r: 2, c: 0, a: 0 }, { r: 5, c: 4, a: 1 }, { r: 0, c: 2, a: 2 }, { r: 1, c: 5, a: 3 }] },
  { id: 22, givens: [{ r: 0, c: 5, a: 0 }, { r: 5, c: 1, a: 1 }, { r: 4, c: 3, a: 2 }, { r: 1, c: 2, a: 5 }] },
  { id: 23, givens: [{ r: 5, c: 2, a: 0 }, { r: 1, c: 5, a: 1 }, { r: 0, c: 1, a: 2 }, { r: 3, c: 0, a: 4 }] },
  { id: 24, givens: [{ r: 4, c: 5, a: 0 }, { r: 1, c: 4, a: 1 }, { r: 2, c: 0, a: 2 }, { r: 5, c: 2, a: 4 }] },
  { id: 25, givens: [{ r: 2, c: 1, a: 1 }, { r: 3, c: 3, a: 2 }, { r: 0, c: 2, a: 3 }, { r: 1, c: 5, a: 4 }] },
  { id: 26, givens: [{ r: 4, c: 2, a: 1 }, { r: 2, c: 1, a: 2 }, { r: 1, c: 3, a: 5 }] },
  { id: 27, givens: [{ r: 2, c: 5, a: 0 }, { r: 1, c: 0, a: 1 }, { r: 4, c: 4, a: 4 }] },
  { id: 28, givens: [{ r: 5, c: 5, a: 2 }, { r: 0, c: 2, a: 4 }, { r: 1, c: 0, a: 5 }] },
  { id: 29, givens: [{ r: 0, c: 4, a: 0 }, { r: 2, c: 3, a: 3 }, { r: 5, c: 0, a: 4 }] },
  { id: 30, givens: [{ r: 5, c: 0, a: 0 }, { r: 2, c: 3, a: 1 }, { r: 1, c: 5, a: 3 }] },
  { id: 31, givens: [{ r: 4, c: 5, a: 0 }, { r: 1, c: 1, a: 1 }, { r: 3, c: 0, a: 4 }] },
  { id: 32, givens: [{ r: 5, c: 1, a: 1 }, { r: 2, c: 2, a: 2 }, { r: 4, c: 3, a: 3 }] },
  { id: 33, givens: [{ r: 4, c: 1, a: 1 }, { r: 1, c: 2, a: 3 }, { r: 5, c: 4, a: 5 }] },
  { id: 34, givens: [{ r: 2, c: 1, a: 1 }, { r: 5, c: 0, a: 2 }, { r: 0, c: 2, a: 3 }] },
  { id: 35, givens: [{ r: 4, c: 1, a: 1 }, { r: 5, c: 4, a: 2 }, { r: 0, c: 0, a: 5 }] },
  { id: 36, givens: [{ r: 0, c: 2, a: 1 }, { r: 4, c: 1, a: 3 }, { r: 3, c: 4, a: 4 }] },
  { id: 37, givens: [{ r: 1, c: 1, a: 0 }, { r: 3, c: 0, a: 2 }, { r: 2, c: 3, a: 4 }] },
  { id: 38, givens: [{ r: 4, c: 0, a: 0 }, { r: 1, c: 5, a: 1 }, { r: 0, c: 3, a: 3 }] },
  { id: 39, givens: [{ r: 5, c: 0, a: 0 }, { r: 4, c: 3, a: 1 }, { r: 2, c: 4, a: 2 }] },
  { id: 40, givens: [{ r: 2, c: 5, a: 0 }, { r: 4, c: 0, a: 2 }, { r: 0, c: 1, a: 5 }] },
  { id: 41, givens: [{ r: 0, c: 2, a: 0 }, { r: 2, c: 0, a: 3 }, { r: 4, c: 3, a: 5 }] },
  { id: 42, givens: [{ r: 3, c: 2, a: 2 }, { r: 1, c: 4, a: 3 }, { r: 0, c: 1, a: 4 }] },
  { id: 43, givens: [{ r: 0, c: 4, a: 0 }, { r: 4, c: 5, a: 2 }, { r: 3, c: 0, a: 4 }] },
  { id: 44, givens: [{ r: 5, c: 0, a: 1 }, { r: 1, c: 4, a: 2 }, { r: 2, c: 2, a: 3 }] },
  { id: 45, givens: [{ r: 5, c: 2, a: 1 }, { r: 4, c: 4, a: 4 }, { r: 2, c: 5, a: 5 }] },
  { id: 46, givens: [{ r: 2, c: 2, a: 0 }, { r: 3, c: 4, a: 1 }] },
  { id: 47, givens: [{ r: 5, c: 3, a: 0 }, { r: 4, c: 0, a: 2 }] },
  { id: 48, givens: [{ r: 0, c: 1, a: 2 }, { r: 1, c: 3, a: 5 }] },
  { id: 49, givens: [{ r: 3, c: 5, a: 0 }, { r: 2, c: 1, a: 3 }] },
  { id: 50, givens: [{ r: 0, c: 3, a: 2 }, { r: 5, c: 5, a: 4 }] },
  { id: 51, givens: [{ r: 3, c: 0, a: 0 }, { r: 4, c: 5, a: 1 }] },
  { id: 52, givens: [{ r: 0, c: 1, a: 0 }, { r: 3, c: 2, a: 1 }] },
  { id: 53, givens: [{ r: 4, c: 5, a: 0 }, { r: 2, c: 4, a: 5 }] },
  { id: 54, givens: [{ r: 1, c: 1, a: 2 }, { r: 2, c: 3, a: 3 }] },
  { id: 55, givens: [{ r: 3, c: 1, a: 2 }, { r: 4, c: 5, a: 5 }] },
  { id: 56, givens: [{ r: 0, c: 3, a: 0 }, { r: 4, c: 0, a: 5 }] },
  { id: 57, givens: [{ r: 2, c: 1, a: 0 }, { r: 1, c: 4, a: 3 }] },
  { id: 58, givens: [{ r: 3, c: 1, a: 1 }, { r: 5, c: 0, a: 3 }] },
  { id: 59, givens: [{ r: 0, c: 3, a: 1 }, { r: 3, c: 2, a: 4 }] },
  { id: 60, givens: [{ r: 2, c: 4, a: 0 }, { r: 0, c: 2, a: 3 }] },
  { id: 61, givens: [{ r: 3, c: 3, a: 2 }, { r: 5, c: 2, a: 4 }] },
  { id: 62, givens: [{ r: 4, c: 4, a: 0 }, { r: 2, c: 5, a: 2 }] },
  { id: 63, givens: [{ r: 1, c: 4, a: 1 }, { r: 5, c: 3, a: 4 }] },
  { id: 64, givens: [{ r: 5, c: 4, a: 0 }, { r: 2, c: 5, a: 5 }] },
  { id: 65, givens: [{ r: 5, c: 3, a: 1 }, { r: 0, c: 0, a: 2 }] },
  { id: 66, givens: [{ r: 4, c: 2, a: 1 }, { r: 0, c: 0, a: 4 }] },
  { id: 67, givens: [{ r: 3, c: 0, a: 0 }, { r: 1, c: 1, a: 1 }] },
  { id: 68, givens: [{ r: 2, c: 5, a: 3 }, { r: 5, c: 0, a: 5 }] },
  { id: 69, givens: [{ r: 2, c: 0, a: 0 }, { r: 5, c: 1, a: 1 }] },
  { id: 70, givens: [{ r: 5, c: 3, a: 1 }, { r: 4, c: 1, a: 2 }] },
  { id: 71, givens: [{ r: 5, c: 3, a: 5 }] },
  { id: 72, givens: [{ r: 0, c: 1, a: 4 }] },
  { id: 73, givens: [{ r: 5, c: 2, a: 2 }] },
  { id: 74, givens: [{ r: 5, c: 0, a: 2 }] },
  { id: 75, givens: [{ r: 5, c: 2, a: 0 }] },
  { id: 76, givens: [{ r: 1, c: 4, a: 5 }] },
  { id: 77, givens: [{ r: 1, c: 2, a: 0 }] },
  { id: 78, givens: [{ r: 3, c: 3, a: 2 }] },
  { id: 79, givens: [{ r: 2, c: 5, a: 4 }] },
  { id: 80, givens: [{ r: 1, c: 1, a: 1 }] },
  { id: 81, givens: [{ r: 3, c: 0, a: 1 }] },
  { id: 82, givens: [{ r: 2, c: 5, a: 2 }] },
  { id: 83, givens: [{ r: 2, c: 0, a: 2 }] },
  { id: 84, givens: [{ r: 3, c: 1, a: 5 }] },
  { id: 85, givens: [{ r: 3, c: 3, a: 0 }] },
  { id: 86, givens: [{ r: 4, c: 0, a: 4 }] },
  { id: 87, givens: [{ r: 0, c: 4, a: 4 }] },
  { id: 88, givens: [{ r: 1, c: 1, a: 3 }] },
  { id: 89, givens: [{ r: 5, c: 3, a: 0 }] },
  { id: 90, givens: [{ r: 4, c: 2, a: 1 }] },
  { id: 91, givens: [{ r: 1, c: 0, a: 0 }] },
  { id: 92, givens: [{ r: 5, c: 5, a: 4 }] },
  { id: 93, givens: [{ r: 2, c: 0, a: 4 }] },
  { id: 94, givens: [{ r: 0, c: 4, a: 5 }] },
  { id: 95, givens: [{ r: 1, c: 4, a: 0 }] },
  { id: 96, givens: [{ r: 4, c: 5, a: 3 }] },
  { id: 97, givens: [{ r: 0, c: 4, a: 1 }] },
  { id: 98, givens: [{ r: 0, c: 3, a: 1 }] },
  { id: 99, givens: [{ r: 3, c: 1, a: 3 }] },
  { id: 100, givens: [] },
];

function toLevel(entry: LegacyLevel): PetdokuLevel {
  return {
    givens: entry.givens.map((given) => ({ ...given })),
    objective: { type: "solve" },
  };
}

/** Fewer fixed pets means a harder deduction, so difficulty follows the count. */
function difficultyFor(index: number): number {
  const givens = LEGACY_LEVELS[index - 1]?.givens.length ?? 0;
  return Math.max(1, Math.min(10, 11 - givens * 2));
}

export const petdokuCampaign: LevelCampaign<PetdokuLevel> = {
  gameId: "petdoku",
  levels: staticLevels("petdoku", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `petdoku-${index}`,
      index,
      difficulty: 10,
      data: {
        givens: generateEndlessGivens(index),
        objective: { type: "solve" },
      },
    };
  },
};

export function levelConfig(index: number): PetdokuLevel {
  return getLevel(petdokuCampaign, index).data;
}
