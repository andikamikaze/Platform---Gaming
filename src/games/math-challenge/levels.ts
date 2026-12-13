/*
 * Campaign data for Math Challenge. Levels 1-100 are the curated legacy
 * packs extracted from Gaming/math-challenge.js; 101+ is the deterministic
 * endless generator from the same file. Level payloads are plain
 * serialisable data.
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, TARGET, generateEndlessQuestions, materializeQuestion, type MathQuestion } from "./logic";
import { LEGACY_LEVEL_SPECS, type LegacyLevelSpec } from "./legacy-levels";

export interface MathLevelData {
  name: string;
  desc: string;
  questions: MathQuestion[];
  endless?: boolean;
}

function toLevelData(spec: LegacyLevelSpec): MathLevelData {
  return {
    name: spec.name,
    desc: spec.desc,
    questions: spec.q.map(materializeQuestion),
  };
}

/** The 100 handcrafted packs, materialised exactly like the legacy LEVELS. */
export const LEGACY_LEVELS: readonly MathLevelData[] = LEGACY_LEVEL_SPECS.map(toLevelData);

/** Endless pack for level 101+, deterministic from the level number. */
export function generateEndlessLevel(index: number): MathLevelData {
  const n = Math.max(101, Math.floor(index));
  return {
    name: `Endless ${n}`,
    desc: `Generated challenge level ${n}`,
    questions: generateEndlessQuestions(n),
    endless: true,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, Math.ceil(index / 10)));
}

export const mathChallengeCampaign: LevelCampaign<MathLevelData> = defineCampaign({
  gameId: "math-challenge",
  levels: staticLevels("math-challenge", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `math-challenge-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

export function levelConfig(index: number): MathLevelData {
  return getLevel(mathChallengeCampaign, index).data;
}

export { CAMPAIGN_LEVELS, TARGET };
