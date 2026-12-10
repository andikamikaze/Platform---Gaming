import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { matchingBins, validatePuzzle } from "./logic";
import { CAMPAIGN_LEVELS, shapeSorterCampaign, type ShapeSorterLevel } from "./levels";

const validator: LevelValidator<ShapeSorterLevel> = {
  validate(level): LevelProblem[] {
    const problems: LevelProblem[] = [...validatePuzzleLevel(level)];
    for (const message of validatePuzzle(level.data)) {
      problems.push({ severity: "error", code: "shape-sorter/puzzle", message });
    }
    return problems;
  },
  isSolvable(level): boolean {
    const matches = matchingBins(level.data);
    return matches.length === 1 && matches[0] === level.data.answer;
  },
  countSolutions(level): number {
    const matches = matchingBins(level.data);
    return matches.length === 1 && matches[0] === level.data.answer ? 1 : 0;
  },
};

describe("shape-sorter campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(shapeSorterCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in their original order", () => {
    expect(shapeSorterCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(shapeSorterCampaign.levels[0]?.id).toBe("shape-sorter-001");
    expect(shapeSorterCampaign.levels[0]?.data.kind).toBe("shape");
    expect(shapeSorterCampaign.levels[10]?.data.kind).toBe("color");
    expect(shapeSorterCampaign.levels[20]?.data.kind).toBe("word");
    expect(shapeSorterCampaign.levels[30]?.data.kind).toBe("count");
    expect(shapeSorterCampaign.levels[40]?.data.kind).toBe("pattern");
    expect(shapeSorterCampaign.levels[50]?.data.kind).toBe("odd");
    expect(shapeSorterCampaign.levels[99]?.id).toBe("shape-sorter-100");
    expect(shapeSorterCampaign.levels[99]?.data.kind).toBe("word");
  });

  it("keeps every static level solvable with exactly one matching bin", () => {
    for (const level of shapeSorterCampaign.levels) {
      const matches = matchingBins(level.data);
      expect(matches, level.id).toEqual([level.data.answer]);
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150]) {
      const first = shapeSorterCampaign.generate(index);
      const second = shapeSorterCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`shape-sorter-${index}`);
      expect(validatePuzzle(first.data), first.id).toEqual([]);
    }
  });

  it("keeps the legacy no-three-in-a-row kind guard in the endless run", () => {
    const kinds: string[] = [];
    for (let index = 101; index <= 130; index += 1) kinds.push(shapeSorterCampaign.generate(index).data.kind);
    for (let index = 2; index < kinds.length; index += 1) {
      const triple = kinds[index] === kinds[index - 1] && kinds[index] === kinds[index - 2];
      expect(triple, `three "${kinds[index]}" in a row at endless level ${index + 101}`).toBe(false);
    }
  });
});
