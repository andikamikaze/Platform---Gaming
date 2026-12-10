import { describe, expect, it } from "vitest";
import { createPuzzleValidator, validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { ARTS } from "./art";
import { countSpecSolutions, isSolvableSpec } from "./logic";
import {
  CAMPAIGN_LEVELS,
  generateEndlessLevel,
  jigsawPuzzleCampaign,
  validateJigsawLevel,
  type JigsawLevel,
} from "./levels";

const base = createPuzzleValidator<JigsawLevel>({
  solve: (level) => isSolvableSpec(level.data),
  countSolutions: (level) => countSpecSolutions(level.data),
});

const validator: LevelValidator<JigsawLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...validateJigsawLevel(level)],
  isSolvable: base.isSolvable,
  countSolutions: base.countSolutions,
};

describe("jigsaw-puzzle campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(jigsawPuzzleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the 100 legacy handcrafted levels", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(jigsawPuzzleCampaign.levels).toHaveLength(100);
    expect(jigsawPuzzleCampaign.levels[0]?.data).toMatchObject({
      cols: 3,
      rows: 2,
      rotation: false,
      artIdx: 0,
      edgeSeed: 527590,
    });
    expect(jigsawPuzzleCampaign.levels[99]?.data).toMatchObject({
      cols: 9,
      rows: 6,
      rotation: true,
      artIdx: 4,
      edgeSeed: 354445,
    });
  });

  it("keeps every picture index inside the artwork list", () => {
    for (const level of jigsawPuzzleCampaign.levels) {
      expect(level.data.artIdx, level.id).toBeGreaterThanOrEqual(0);
      expect(level.data.artIdx, level.id).toBeLessThan(ARTS.length);
    }
  });

  it("keeps the generator deterministic and solvable beyond the sampled range", () => {
    for (let index = 101; index <= 140; index += 1) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first, String(index)).toEqual(second);
      expect(first.id).toBe(`jigsaw-puzzle-${index}`);
      expect(isSolvableSpec(first.data), String(index)).toBe(true);
    }
  });
});
