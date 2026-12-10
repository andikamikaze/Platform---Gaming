import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isSolved, isSolvable } from "./logic";
import { type SlidingPuzzleLevel, slidingPuzzleCampaign } from "./levels";

const validator = createPuzzleValidator<SlidingPuzzleLevel>({
  solve: (level) => {
    const { size, tiles } = level.data;
    return (
      tiles.length === size * size &&
      new Set(tiles).size === tiles.length &&
      isSolvable(tiles, size) &&
      !isSolved(tiles)
    );
  },
});

describe("sliding-puzzle campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(slidingPuzzleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every static level solvable and non-trivial", () => {
    for (const level of slidingPuzzleCampaign.levels) {
      expect(isSolvable(level.data.tiles, level.data.size), level.id).toBe(true);
      expect(isSolved(level.data.tiles), level.id).toBe(false);
    }
  });
});
