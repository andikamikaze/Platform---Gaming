import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type ClashLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, clashSmashCampaign } from "./levels";

function problemsFor(level: ClashLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "clash-smash/level",
    message,
  }));
}

const validator: LevelValidator<ClashLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a realtime arena has many ways to clear a wave.
};

describe("clash-smash campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(clashSmashCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the campaign table shape and ramps difficulty", () => {
    expect(clashSmashCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = clashSmashCampaign.levels[0];
    expect(first?.id).toBe("clash-smash-001");
    expect(first?.data.name).toBe("Bee Meadow 1");
    expect(first?.data.timeTarget).toBe(45);
    expect(first?.data.gate).toBe(true);
    expect(first?.data.waves[0]?.enemies).toHaveLength(3);
    expect(
      first?.data.waves[0]?.enemies.every((enemy) => enemy.type === "bee" || enemy.type === "dummy"),
    ).toBe(true);

    const last = clashSmashCampaign.levels[99];
    expect(last?.id).toBe("clash-smash-100");
    expect(last?.data.name).toBe("Finale 100");
    expect(last?.data.gate).toBe(false);
    expect(last?.data.timeTarget).toBe(197);
    expect(last?.data.waves).toHaveLength(3);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of clashSmashCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = clashSmashCampaign.generate(index);
      const second = clashSmashCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`clash-smash-${String(index).padStart(3, "0")}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
