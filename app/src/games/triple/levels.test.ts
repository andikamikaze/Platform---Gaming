import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { findSets, hasSet, shuffledDeck, solveSeed } from "./logic";
import { CAMPAIGN_LEVELS, type TripleLevel, tripleCampaign } from "./levels";

const validator = createPuzzleValidator<TripleLevel>({
  solve: (level) => {
    const data = level.data;
    if (!Number.isInteger(data.goalSets) || data.goalSets < 1) return false;
    if (!Number.isInteger(data.tableSize) || data.tableSize < 9 || data.tableSize > 21) return false;
    if (!Number.isInteger(data.strikes) || data.strikes < 1) return false;
    if (!Number.isInteger(data.seed) || data.seed < 0) return false;
    const table = shuffledDeck(data.seed).slice(0, data.tableSize);
    if (!hasSet(table)) return false;
    const trials = level.index <= CAMPAIGN_LEVELS ? 16 : 8;
    return solveSeed(data.seed, data.tableSize, data.goalSets, trials) >= data.goalSets;
  },
});

describe("triple campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(tripleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 static levels and starts each table with a visible set", () => {
    expect(tripleCampaign.levels).toHaveLength(100);
    for (const level of tripleCampaign.levels) {
      expect(level.data.tableSize, level.id).toBe(12);
      expect(level.data.goalSets, level.id).toBeGreaterThan(0);
      const table = shuffledDeck(level.data.seed).slice(0, level.data.tableSize);
      expect(findSets(table).length, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic, solvable endless levels", () => {
    for (const index of [101, 102, 150, 240, 999]) {
      const first = tripleCampaign.generate(index);
      const second = tripleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.data.goalSets, first.id).toBeGreaterThan(0);
      expect(
        solveSeed(first.data.seed, first.data.tableSize, first.data.goalSets, 8),
        first.id,
      ).toBeGreaterThanOrEqual(first.data.goalSets);
    }
  });
});
