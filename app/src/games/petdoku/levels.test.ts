import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { countSolutions, findSolution, validatePlacement } from "./logic";
import { CAMPAIGN_LEVELS, type PetdokuLevel, petdokuCampaign } from "./levels";

const validator = createPuzzleValidator<PetdokuLevel>({
  solve: (level) => countSolutions(level.data.givens, 1) > 0,
  countSolutions: (level, limit) => countSolutions(level.data.givens, limit),
});

describe("petdoku campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    // Only levels 1-10 have a single solution; the open legacy boards from 11
    // on accept several completions, so the harness uniqueness gate is off and
    // the locked levels are checked separately below.
    const issues = await validateCampaign(petdokuCampaign, validator, { checkUniqueSolutions: false });
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(petdokuCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(petdokuCampaign.levels[0]?.id).toBe("petdoku-001");
    expect(petdokuCampaign.levels[0]?.data.givens).toHaveLength(5);
    expect(petdokuCampaign.levels[9]?.data.givens).toHaveLength(5);
    expect(petdokuCampaign.levels[99]?.id).toBe("petdoku-100");
    expect(petdokuCampaign.levels[99]?.data.givens).toHaveLength(0);
  });

  it("keeps the ten locked legacy levels single-solution", () => {
    for (const level of petdokuCampaign.levels.slice(0, 10)) {
      expect(countSolutions(level.data.givens, 2), level.id).toBe(1);
    }
  });

  it("keeps every static level solvable", () => {
    for (const level of petdokuCampaign.levels) {
      expect(validatePlacement(level.data.givens).ok, level.id).toBe(true);
      expect(findSolution(level.data.givens), level.id).not.toBeNull();
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 120, 121, 160, 161, 500]) {
      const first = petdokuCampaign.generate(index);
      const second = petdokuCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`petdoku-${index}`);
      expect(findSolution(first.data.givens), first.id).not.toBeNull();
    }
  });
});
