import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type StickmanLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, stickmanWarCampaign } from "./levels";

function problemsFor(level: StickmanLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "stickman-war/level",
    message,
  }));
}

const validator: LevelValidator<StickmanLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a realtime battle has many ways to win.
};

describe("stickman-war campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(stickmanWarCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 300_000);

  it("keeps the legacy campaign table intact", () => {
    expect(stickmanWarCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = stickmanWarCampaign.levels[0];
    expect(first?.id).toBe("stickman-war-001");
    expect(first?.data.name).toBe("Padang Latihan");
    expect(first?.data.scenario.ebase).toBe(160);
    expect(first?.data.scenario.pGold).toBe(90);
    expect(first?.data.ai.sword).toBe(5);

    const last = stickmanWarCampaign.levels[99];
    expect(last?.id).toBe("stickman-war-100");
    expect(last?.data.name).toBe("Takhta Stickman");
    expect(last?.data.scenario.ebase).toBe(500);
    expect(last?.data.scenario.mul).toBe(1.27);
    expect(last?.data.ai.medic).toBe(3.5);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of stickmanWarCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 300_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = stickmanWarCampaign.generate(index);
      const second = stickmanWarCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`stickman-war-${String(index).padStart(3, "0")}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 300_000);
});
