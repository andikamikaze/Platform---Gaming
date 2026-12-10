/*
 * FreeCell campaign - 100 static deals ported from the legacy game plus a
 * deterministic generator for level 101+.
 *
 * The legacy campaign used Microsoft FreeCell deals #1-32000 (minus the one
 * unsolvable deal, #11982), which are all proven solvable. Level 1-100 keep
 * the exact legacy deal list; 101+ picks another solvable Microsoft deal from
 * a seeded RNG so progression is endless but reproducible.
 */
import type { LevelCampaign, LevelProblem, LevelValidator } from "../../engine/levels";
import { defineCampaign, staticLevels } from "../../engine/levels";
import { solveDeal } from "./solver";

export interface FreeCellLevelData {
  /** Microsoft FreeCell deal number. */
  deal: number;
}

export const CAMPAIGN_LEVELS = 100;
export const MIN_DEAL = 1;
export const MAX_DEAL = 32000;

/** Microsoft deal #11982 is the one FreeCell deal proven unsolvable. */
export const UNSOLVABLE_DEALS: ReadonlySet<number> = new Set([11982]);

/**
 * Legacy level list: deals 1-60, then curated round numbers up to 32000.
 * Ported verbatim from Gaming/freecell.js so existing progress maps 1:1.
 */
export const LEGACY_LEVEL_DEALS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27,
  28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52,
  53, 54, 55, 56, 57, 58, 59, 60, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000, 1200,
  1400, 1600, 1800, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 6000, 7000, 8000, 9000, 10000, 12000,
  14000, 16000, 18000, 20000, 22000, 24000, 26000, 28000, 30000, 31000, 32000,
];

/** Deterministic 32-bit PRNG used by the endless generator. */
export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic deal for an endless level; never the unsolvable #11982. */
export function generatedDeal(index: number): number {
  const random = mulberry32((0x9e3779b9 ^ Math.imul(index, 2654435761)) >>> 0);
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const deal = MIN_DEAL + Math.floor(random() * (MAX_DEAL - MIN_DEAL + 1));
    if (!UNSOLVABLE_DEALS.has(deal)) return deal;
  }
  return MIN_DEAL;
}

export const freeCellCampaign: LevelCampaign<FreeCellLevelData> = defineCampaign({
  gameId: "freecell",
  levels: staticLevels(
    "freecell",
    LEGACY_LEVEL_DEALS.map((deal) => ({ deal })),
    { difficulty: (index) => Math.min(10, Math.ceil(index / 10)) },
  ),
  generate(index) {
    return {
      id: `freecell-${index}`,
      index,
      difficulty: 10,
      data: { deal: generatedDeal(index) },
    };
  },
});

/** Deal for any 1-based level number (static up to 100, then generated). */
export function dealForLevel(level: number): number {
  const index = Math.max(1, Math.floor(Number(level) || 1));
  if (index <= CAMPAIGN_LEVELS) {
    return freeCellCampaign.levels[index - 1]?.data.deal ?? LEGACY_LEVEL_DEALS[0] ?? 1;
  }
  return freeCellCampaign.generate(index).data.deal;
}

export const freeCellValidator: LevelValidator<FreeCellLevelData> = {
  validate(level) {
    const problems: LevelProblem[] = [];
    const { deal } = level.data;
    if (!Number.isInteger(deal) || deal < MIN_DEAL || deal > MAX_DEAL) {
      problems.push({
        severity: "error",
        code: "freecell/deal-range",
        message: `Deal must be an integer between ${MIN_DEAL} and ${MAX_DEAL}.`,
      });
    } else if (UNSOLVABLE_DEALS.has(deal)) {
      problems.push({
        severity: "error",
        code: "freecell/unsolvable-deal",
        message: `Deal #${deal} is the known unsolvable Microsoft FreeCell deal.`,
      });
    }
    return problems;
  },
  isSolvable: (level) => solveDeal(level.data.deal).solved,
};
