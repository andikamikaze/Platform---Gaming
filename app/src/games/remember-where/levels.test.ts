import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isSolvable, type RememberWhereLevelData } from "./logic";
import { rememberWhereCampaign } from "./levels";

const validator = createPuzzleValidator<RememberWhereLevelData>({
  solve: (level) => isSolvable(level.data),
  countSolutions: (level) => (isSolvable(level.data) ? 1 : 0),
});

describe("remember-where campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(rememberWhereCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every static level solvable and inside the memory-grid bounds", () => {
    for (const level of rememberWhereCampaign.levels) {
      expect(isSolvable(level.data), level.id).toBe(true);
      expect(level.data.grid, level.id).toBeGreaterThanOrEqual(3);
      expect(level.data.grid, level.id).toBeLessThanOrEqual(5);
      expect(level.data.objects.length, level.id).toBeLessThanOrEqual(6);
    }
  });
});
