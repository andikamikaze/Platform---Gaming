import type { LevelCampaign, LevelEnvelope } from "./types";

export function defineCampaign<TData>(campaign: LevelCampaign<TData>): LevelCampaign<TData> {
  return campaign;
}

/** Reads a static level (<= levels.length) or falls through to the generator. */
export function getLevel<TData>(campaign: LevelCampaign<TData>, index: number): LevelEnvelope<TData> {
  if (!Number.isInteger(index) || index < 1) {
    throw new Error(`Invalid level index: ${index}`);
  }
  if (index <= campaign.levels.length) {
    const level = campaign.levels[index - 1];
    if (level) return level;
  }
  return campaign.generate(index);
}

export interface StaticLevelsOptions {
  difficulty?: (index: number) => number | undefined;
}

/** Builds levels 1..N with stable ids like "water-sort-001". */
export function staticLevels<TData>(
  gameId: string,
  items: readonly TData[],
  options: StaticLevelsOptions = {},
): LevelEnvelope<TData>[] {
  return items.map((data, position) => {
    const index = position + 1;
    return {
      id: `${gameId}-${String(index).padStart(3, "0")}`,
      index,
      difficulty: options.difficulty?.(index),
      data,
    };
  });
}
