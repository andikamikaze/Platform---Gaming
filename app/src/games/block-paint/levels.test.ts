import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { solveBoard } from "./logic";
import { type BlockPaintLevel, blockPaintCampaign } from "./levels";

const validator = createPuzzleValidator<BlockPaintLevel>({
  solve: (level) => solveBoard(level.data).ok,
});

describe("block-paint campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(blockPaintCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels intact", () => {
    expect(blockPaintCampaign.levels).toHaveLength(100);
    expect(blockPaintCampaign.levels[0]?.id).toBe("block-paint-001");
    expect(blockPaintCampaign.levels[0]?.data.width).toBe(4);
    expect(blockPaintCampaign.levels[0]?.data.height).toBe(4);
    expect(blockPaintCampaign.levels[0]?.data.walls).toEqual([3]);
    expect(blockPaintCampaign.levels[99]?.id).toBe("block-paint-100");
    expect(blockPaintCampaign.levels[99]?.data.width).toBe(5);
    expect(blockPaintCampaign.levels[99]?.data.height).toBe(6);
    for (const level of blockPaintCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 150, 500]) {
      const first = blockPaintCampaign.generate(index);
      const second = blockPaintCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`block-paint-${index}`);
      expect(solveBoard(first.data).ok, first.id).toBe(true);
    }
  });
});
