import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { SIZE, boardFromFlat, hasMove, simulateGreedy } from "./logic";
import { CAMPAIGN_LEVELS, type TapMatchLevel, tapMatchCampaign } from "./levels";

function greedyPotential(level: TapMatchLevel): number {
  const board = boardFromFlat(level.grid, level.seed, level.nextId);
  return simulateGreedy(board, level.moves, level.colors);
}

const validator = createPuzzleValidator<TapMatchLevel>({
  solve: (level) => {
    const data = level.data;
    if (data.grid.length !== SIZE * SIZE) return false;
    if (!Number.isInteger(data.colors) || data.colors < 2 || data.colors > 5) return false;
    if (data.grid.some((k) => !Number.isInteger(k) || k < 0 || k >= data.colors)) return false;
    const board = boardFromFlat(data.grid, data.seed, data.nextId);
    if (!hasMove(board.tiles)) return false;
    // Generated levels keep the legacy guarantee; static boards are handcrafted.
    return level.index <= CAMPAIGN_LEVELS ? true : greedyPotential(data) >= data.target;
  },
});

describe("tap-match campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(tapMatchCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every legacy board well-formed and playable", () => {
    expect(tapMatchCampaign.levels).toHaveLength(100);
    for (const level of tapMatchCampaign.levels) {
      expect(level.data.grid, level.id).toHaveLength(SIZE * SIZE);
      expect(level.data.colors, level.id).toBeGreaterThanOrEqual(2);
      const board = boardFromFlat(level.data.grid, level.data.seed, level.data.nextId);
      expect(hasMove(board.tiles), level.id).toBe(true);
    }
  });

  it("generates deterministic levels whose greedy potential reaches the target", () => {
    for (const index of [101, 102, 150, 240, 999]) {
      const first = tapMatchCampaign.generate(index);
      const second = tapMatchCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.data.grid).toHaveLength(SIZE * SIZE);
      expect(greedyPotential(first.data), first.id).toBeGreaterThanOrEqual(first.data.target);
    }
  });
});
