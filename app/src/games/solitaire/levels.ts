/*
 * Campaign data for Solitaire (Klondike). Levels 1-100 are the legacy
 * campaign seeds from Gaming/solitaire.js (`LEVELS = [{ id, seed }]` with
 * seed === id); 101+ is the endless generator. Every seed feeds the same
 * deterministic reverse-construction deal generator, so a level is fully
 * described by its seed and stays winnable.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { makeSolvableDeal, replaySolution } from "./logic";

export interface SolitaireLevelData extends PuzzleLevelData {
  seed: number;
  name: string;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  seed: number;
}

export const CAMPAIGN_LEVELS = 100;

/* Mirrors the LEVELS table in Gaming/solitaire.js: ids 1-100 seeded 1-100. */
const LEGACY_LEVELS: LegacyLevel[] = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  seed: index + 1,
}));

function toLevel(entry: LegacyLevel): SolitaireLevelData {
  return {
    seed: entry.seed,
    name: `Deal ${entry.id}`,
    objective: { type: "solve" },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 11)));
}

export const solitaireCampaign: LevelCampaign<SolitaireLevelData> = {
  gameId: "solitaire",
  levels: staticLevels("solitaire", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `solitaire-${index}`,
      index,
      difficulty: 10,
      data: {
        seed: index,
        name: `Endless ${index - CAMPAIGN_LEVELS}`,
        endless: true,
        objective: { type: "solve" },
      },
    };
  },
};

export function levelConfig(index: number): SolitaireLevelData {
  return getLevel(solitaireCampaign, index).data;
}

/** Deals a level and replays its guaranteed solution; used by tests and the scene. */
export function dealLevel(level: SolitaireLevelData): ReturnType<typeof makeSolvableDeal> {
  return makeSolvableDeal(level.seed);
}

export function isWinnable(level: SolitaireLevelData): boolean {
  const deal = dealLevel(level);
  return replaySolution(deal, deal.solution);
}
