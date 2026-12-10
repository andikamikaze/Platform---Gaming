import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { MAX_SYMBOLS, dealBoard, findRemovalOrder, verifySolution } from "./logic";
import { type MahjongLevel, mahjongCampaign } from "./levels";

function layoutProblems(level: MahjongLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const { layout, name } = level;

  if (!name.trim()) push("mahjong/name", "Level name is empty.");
  if (layout.length === 0) push("mahjong/empty", "Layout has no tiles.");
  if (layout.length % 2 !== 0) push("mahjong/odd", `Layout has ${layout.length} tiles; pairs need an even count.`);
  if (layout.length > MAX_SYMBOLS * 2) {
    push("mahjong/too-many", `Layout has ${layout.length} tiles, max is ${MAX_SYMBOLS * 2}.`);
  }

  const seen = new Set<string>();
  for (const tile of layout) {
    if (!Number.isInteger(tile.col) || !Number.isInteger(tile.row) || !Number.isInteger(tile.layer)) {
      push("mahjong/coords", `Tile ${tile.col},${tile.row},${tile.layer} is not integral.`);
      continue;
    }
    if (tile.col < 0 || tile.row < 0 || tile.layer < 0) {
      push("mahjong/negative", `Tile ${tile.col},${tile.row},${tile.layer} is outside the board.`);
    }
    if (tile.col % 2 !== 0 || tile.row % 2 !== 0) {
      push("mahjong/half-unit", `Tile ${tile.col},${tile.row} is not on the half-unit grid.`);
    }
    const key = `${tile.col},${tile.row},${tile.layer}`;
    if (seen.has(key)) push("mahjong/duplicate", `Two tiles share ${key}.`);
    seen.add(key);
  }

  return problems;
}

const validator: LevelValidator<MahjongLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...layoutProblems(level.data)],
  isSolvable: (level) => findRemovalOrder(level.data.layout) !== null,
  // No countSolutions: mahjong boards have many valid pair orders by nature.
};

describe("mahjong campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(mahjongCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level tables intact", () => {
    expect(mahjongCampaign.levels).toHaveLength(100);
    expect(mahjongCampaign.levels[0]?.id).toBe("mahjong-001");
    expect(mahjongCampaign.levels[0]?.data.name).toBe("First Pair");
    expect(mahjongCampaign.levels[0]?.data.layout).toHaveLength(2);
    expect(mahjongCampaign.levels[99]?.id).toBe("mahjong-100");
    expect(mahjongCampaign.levels[99]?.data.name).toBe("The Dragon");
    expect(mahjongCampaign.levels[99]?.data.layout).toHaveLength(36);
    for (const level of mahjongCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
      expect(level.data.layout.length % 2, level.id).toBe(0);
    }
  });

  it("checks every layout is solvable and deals a replayable board", () => {
    for (const level of mahjongCampaign.levels) {
      expect(findRemovalOrder(level.data.layout), level.id).not.toBeNull();
      const deal = dealBoard(level.data.layout, level.index * 104729);
      expect(deal, level.id).not.toBeNull();
      if (deal) expect(verifySolution(deal.tiles, deal.solution), level.id).toBe(true);
    }
  }, 120_000);

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = mahjongCampaign.generate(index);
      const second = mahjongCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`mahjong-${index}`);
      expect(first.data.endless).toBe(true);
      expect(findRemovalOrder(first.data.layout), first.id).not.toBeNull();
      expect(dealBoard(first.data.layout, index), first.id).not.toBeNull();
    }
  });
});
