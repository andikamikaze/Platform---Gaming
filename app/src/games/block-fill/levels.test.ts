import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { completion, isValidSolution } from "./logic";
import { type BlockFillLevel, blockFillCampaign } from "./levels";

const validator = createPuzzleValidator<BlockFillLevel>({
  solve: (level) => isValidSolution(level.data.solution, level.data),
});

describe("block-fill campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(blockFillCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every static level solvable", () => {
    for (const level of blockFillCampaign.levels) {
      expect(isValidSolution(level.data.solution, level.data), level.id).toBe(true);
      const full = completion([], level.data);
      expect(full, level.id).not.toBeNull();
      expect(isValidSolution(full ?? [], level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels from 101", () => {
    for (const index of [101, 123, 250]) {
      const first = blockFillCampaign.generate(index);
      const second = blockFillCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`block-fill-${index}`);
      expect(isValidSolution(first.data.solution, first.data), first.id).toBe(true);
    }
  });
});
