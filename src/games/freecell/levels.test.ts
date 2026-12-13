import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import {
  CAMPAIGN_LEVELS,
  LEGACY_LEVEL_DEALS,
  UNSOLVABLE_DEALS,
  freeCellCampaign,
  freeCellValidator,
  generatedDeal,
} from "./levels";

describe("freecell campaign", () => {
  it("validates 100 static levels and a deterministic, solvable generator", async () => {
    const issues = await validateCampaign(freeCellCampaign, freeCellValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 900_000);

  it("keeps all 100 legacy deals in their original order", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(LEGACY_LEVEL_DEALS).toHaveLength(100);
    expect(freeCellCampaign.levels).toHaveLength(100);
    expect(freeCellCampaign.levels.map((level) => level.data.deal)).toEqual([...LEGACY_LEVEL_DEALS]);
    expect(freeCellCampaign.levels[0]?.data.deal).toBe(1);
    expect(freeCellCampaign.levels[99]?.data.deal).toBe(32000);
  });

  it("generates deterministic endless deals that skip the unsolvable deal", () => {
    for (let index = 101; index <= 140; index += 1) {
      const first = freeCellCampaign.generate(index);
      const second = freeCellCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`freecell-${index}`);
      expect(first.data.deal).toBeGreaterThanOrEqual(1);
      expect(first.data.deal).toBeLessThanOrEqual(32000);
      expect(UNSOLVABLE_DEALS.has(first.data.deal)).toBe(false);
    }
    expect(generatedDeal(101)).toBe(generatedDeal(101));
  });

  it("flags out-of-range and known-unsolvable deals", async () => {
    const bad = await freeCellValidator.validate({ id: "bad", index: 1, data: { deal: 0 } });
    expect(bad.some((problem) => problem.code === "freecell/deal-range")).toBe(true);
    const unsolvable = await freeCellValidator.validate({ id: "bad", index: 1, data: { deal: 11982 } });
    expect(unsolvable.some((problem) => problem.code === "freecell/unsolvable-deal")).toBe(true);
    expect(await freeCellValidator.validate({ id: "ok", index: 1, data: { deal: 1 } })).toEqual([]);
  });
});
