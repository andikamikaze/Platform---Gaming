import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { TARGET, solvable, solveSteps } from "./logic";
import { type Target24Level, target24Campaign } from "./levels";

const validator = createPuzzleValidator<Target24Level>({
  solve: (level) => {
    const numbers = level.data.numbers;
    return (
      Array.isArray(numbers) &&
      numbers.length === 4 &&
      numbers.every((value) => Number.isInteger(value) && value >= 1 && value <= 13) &&
      solvable(numbers, TARGET)
    );
  },
});

describe("target-24 campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(target24Campaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels intact", () => {
    expect(target24Campaign.levels).toHaveLength(100);
    expect(target24Campaign.levels[0]?.id).toBe("target-24-001");
    expect(target24Campaign.levels[0]?.data.numbers).toEqual([2, 3, 9, 3]);
    expect(target24Campaign.levels[99]?.id).toBe("target-24-100");
    expect(target24Campaign.levels[99]?.data.numbers).toEqual([3, 6, 11, 10]);
    for (const level of target24Campaign.levels) {
      expect(level.data.objective.type, level.id).toBe("merge");
      expect(level.data.numbers, level.id).toHaveLength(4);
      expect(level.data.limits?.timeSeconds, level.id).toBe(100);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 105, 150, 250, 500]) {
      const first = target24Campaign.generate(index);
      const second = target24Campaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`target-24-${index}`);
      expect(first.data.numbers, first.id).toHaveLength(4);
      expect(solvable(first.data.numbers, TARGET), first.id).toBe(true);
      expect(solveSteps(first.data.numbers, TARGET), first.id).not.toBeNull();
    }
  });
});
