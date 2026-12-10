/*
 * Pemimpin Nusantara campaign: the 100 handcrafted level specs from the
 * legacy game plus its deterministic endless generator for level 101+.
 * No Phaser, no DOM.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  buildLevelFromSpec,
  endlessLevelSpec,
  type BuiltLevel,
  type LegacyLevelSpec,
} from "./logic";
import { LEGACY_LEVELS } from "./levels-data";

export const CAMPAIGN_LEVELS = 100;

export const pemimpinCampaign: LevelCampaign<LegacyLevelSpec> = {
  gameId: "pemimpin-nusantara",
  levels: staticLevels("pemimpin-nusantara", LEGACY_LEVELS),
  generate(index) {
    if (!Number.isInteger(index) || index < CAMPAIGN_LEVELS + 1) {
      throw new Error(`Pemimpin Nusantara endless levels start at 101, got ${index}.`);
    }
    return { id: `pemimpin-nusantara-${index}`, index, data: endlessLevelSpec(index) };
  },
};

/** Level spec for a level number: static for 1-100, generated from 101. */
export function levelSpec(index: number): LegacyLevelSpec {
  return getLevel(pemimpinCampaign, index).data;
}

const built = new Map<number, BuiltLevel>();

/**
 * Builds (and caches) the playable level for a number. The builder is fully
 * deterministic, so the cache only saves the beam search work.
 */
export function levelConfig(index: number): BuiltLevel {
  const cached = built.get(index);
  if (cached) return cached;
  const level = buildLevelFromSpec(levelSpec(index));
  built.set(index, level);
  return level;
}
