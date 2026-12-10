/*
 * Campaign data for whack-a-mole. Levels 1-100 are the legacy campaign bands
 * from Gaming/whack-a-mole.js expanded exactly as the original loop did;
 * 101+ is the legacy deterministic endless generator.
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  MAX_WAVE_LEVEL,
  type WhackLevelRules,
  clamp,
  levelSeed,
  mulberry32,
  round2,
} from "./logic";

export interface WhackAMoleLevel extends WhackLevelRules {
  name: string;
  endless?: boolean;
}

/**
 * Legacy curated bands: [from, to, waveDiff, missLimit, goalPct0, goalStep, baseName].
 * goalPct is the share of the wave's possible mole points needed to clear.
 */
type LegacyBand = readonly [
  from: number,
  to: number,
  diff: number,
  missLimit: number,
  goalStart: number,
  goalStep: number,
  baseName: string,
];

const LEVEL_BANDS: readonly LegacyBand[] = [
  [1, 10, 1, 6, 40, 1, "Pemanasan"],
  [11, 20, 2, 6, 50, 0.5, "Lubang Ganda"],
  [21, 40, 3, 5, 55, 0.25, "Boneka Nakal"],
  [41, 60, 4, 5, 60, 0.15, "Refleks Kilat"],
  [61, 80, 5, 4, 63, 0.15, "Mol Gila"],
  [81, 100, 6, 3, 66, 0.2, "Palu Baja"],
];

function buildLegacyLevels(): WhackAMoleLevel[] {
  const levels: WhackAMoleLevel[] = [];
  for (const [from, to, diff, missLimit, goalStart, goalStep, baseName] of LEVEL_BANDS) {
    for (let n = from; n <= to; n += 1) {
      levels.push({
        name: `${baseName} ${n - from + 1}`,
        diff,
        missLimit,
        goalPct: round2(goalStart + (n - from) * goalStep),
        seed: levelSeed(n),
      });
    }
  }
  return levels;
}

/** 100 handcrafted levels expanded from the legacy bands. */
export const LEGACY_LEVELS: readonly WhackAMoleLevel[] = buildLegacyLevels();

/** Exactly 100 static levels before the endless generator takes over. */
export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

/** Legacy endless generator (level 101+), seeded by the level number. */
export function generateEndlessLevel(levelNumber: number): WhackAMoleLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNumber));
  const k = n - CAMPAIGN_LEVELS;
  const random = mulberry32(levelSeed(n));
  return {
    name: `Endless ${k}`,
    diff: clamp(6 + Math.floor(k / 5), 1, MAX_WAVE_LEVEL),
    missLimit: Math.max(2, 3 - Math.floor(k / 20)),
    goalPct: Math.min(80, round2(66 + Math.floor(k / 8) + Math.floor(random() * 2) * 0.5)),
    seed: levelSeed(n),
    endless: true,
  };
}

export const whackAMoleCampaign: LevelCampaign<WhackAMoleLevel> = defineCampaign({
  gameId: "whack-a-mole",
  levels: staticLevels("whack-a-mole", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, Math.max(1, Math.ceil(index / 10))),
  }),
  generate(index) {
    return {
      id: `whack-a-mole-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

export function clampLevelIndex(index: number): number {
  if (!Number.isFinite(index)) return 1;
  return Math.max(1, Math.min(99999, Math.trunc(index)));
}

/** Static level 1-100 or the deterministic endless level for 101+. */
export function levelConfig(index: number): WhackAMoleLevel {
  return getLevel(whackAMoleCampaign, clampLevelIndex(index)).data;
}
