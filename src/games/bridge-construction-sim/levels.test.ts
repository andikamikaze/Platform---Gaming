import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { BEAM_COST, REFERENCE_BEAMS, isSolvable, levelCols, simulateLevel } from "./logic";
import {
  CAMPAIGN_LEVELS,
  bridgeConstructionCampaign,
  generateEndlessLevel,
  type BridgeLevel,
} from "./levels";

const validator = createPuzzleValidator<BridgeLevel>({
  solve: (level) => isSolvable(level.data),
});

describe("bridge-construction-sim campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(bridgeConstructionCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the 100 legacy handcrafted levels", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(bridgeConstructionCampaign.levels).toHaveLength(100);
    const first = bridgeConstructionCampaign.levels[0];
    const last = bridgeConstructionCampaign.levels[99];
    expect(first?.data.name).toBe("Langkah Pertama");
    expect(last?.data.name).toBe("Jembatan Sang Master");
    expect(first?.data.budget).toBe(900);
    expect(last?.data.gap).toBe(840);
    expect(last?.data.maxLoad).toBe(10);
  });

  it("keeps the reference truss inside every level budget", () => {
    for (const level of bridgeConstructionCampaign.levels) {
      const result = simulateLevel(level.data);
      expect(result.survived, level.id).toBe(true);
      expect(result.spent, level.id).toBeLessThanOrEqual(level.data.budget);
    }
  });

  it("generates deterministic endless levels with a fair budget", () => {
    for (let index = 101; index <= 120; index += 1) {
      const first = generateEndlessLevel(index);
      expect(first).toEqual(generateEndlessLevel(index));
      const cols = levelCols(first);
      expect(first.budget, String(index)).toBeGreaterThanOrEqual((REFERENCE_BEAMS[cols] ?? 0) * BEAM_COST);
      expect(simulateLevel(first).survived, String(index)).toBe(true);
    }
    expect(generateEndlessLevel(101)).not.toEqual(generateEndlessLevel(102));
  });
});
