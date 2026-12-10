/*
 * Campaign data for Little Detective. Levels 1-100 are the legacy authored
 * case specs, resolved deterministically by the legacy case builder; 101+ is
 * the deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, caseForLevel, generateEndlessCase, type CaseFile } from "./case";
import { LEVEL_SPECS } from "./data";

export { CAMPAIGN_LEVELS };

export interface LittleDetectiveLevel extends PuzzleLevelData {
  /** Everything the seven investigation stages need for this case. */
  caseFile: CaseFile;
}

export function levelData(caseFile: CaseFile): LittleDetectiveLevel {
  return {
    caseFile,
    objective: { type: "solve" },
    limits: { timeSeconds: caseFile.timeLimit },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, Math.ceil(index / 10)));
}

export const littleDetectiveCampaign: LevelCampaign<LittleDetectiveLevel> = {
  gameId: "little-detective",
  levels: staticLevels(
    "little-detective",
    LEVEL_SPECS.map((_, position) => levelData(caseForLevel(position + 1))),
    { difficulty: difficultyFor },
  ),
  generate(index) {
    return {
      id: `little-detective-${index}`,
      index,
      difficulty: 10,
      data: levelData(generateEndlessCase(index)),
    };
  },
};

export function levelConfig(index: number): LittleDetectiveLevel {
  return getLevel(littleDetectiveCampaign, index).data;
}
