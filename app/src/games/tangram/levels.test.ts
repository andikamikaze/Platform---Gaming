import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { polyArea, solutionFits } from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, tangramCampaign, type TangramLevel } from "./levels";

const validator = createPuzzleValidator<TangramLevel>({
  solve: (level) => solutionFits(level.data),
});

describe("tangram campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(tangramCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the 100 legacy handcrafted levels", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(tangramCampaign.levels).toHaveLength(100);
  });

  it("keeps piece area equal to silhouette area on every level", () => {
    for (const level of tangramCampaign.levels) {
      const pieceArea = level.data.pieces.reduce((sum, piece) => sum + polyArea(piece.shape), 0);
      const silhouetteArea = level.data.silhouette.reduce((sum, poly) => sum + polyArea(poly), 0);
      expect(pieceArea, level.id).toBeCloseTo(silhouetteArea, 0);
    }
  });

  it("keeps generated endless levels solvable beyond the sampled range", () => {
    for (let index = 101; index <= 130; index += 1) {
      expect(solutionFits(generateEndlessLevel(index)), String(index)).toBe(true);
    }
  });
});
