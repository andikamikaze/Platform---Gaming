import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, levelProblems, type BowlingLevelData } from "./logic";
import { CAMPAIGN_LEVELS, bowlingCampaign, generateEndless } from "./levels";

function problemsFor(level: BowlingLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "bowling/level",
    message,
  }));
}

const validator: LevelValidator<BowlingLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("bowling campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(bowlingCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(bowlingCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(bowlingCampaign.levels[0]?.id).toBe("bowling-001");
    expect(bowlingCampaign.levels[0]?.data.name).toBe("Open Lanes");
    expect(bowlingCampaign.levels[0]?.data.target).toBe(40);
    expect(bowlingCampaign.levels[49]?.data.name).toBe("Halfway Hero");
    expect(bowlingCampaign.levels[49]?.data.target).toBe(172);
    expect(bowlingCampaign.levels[99]?.id).toBe("bowling-100");
    expect(bowlingCampaign.levels[99]?.data.name).toBe("Perfect Game");
    expect(bowlingCampaign.levels[99]?.data.target).toBe(260);
    expect(bowlingCampaign.levels[99]?.data.ai.skill).toBeCloseTo(0.98);
    expect(bowlingCampaign.levels[99]?.data.arena.bite).toBeCloseTo(1.28);
  });

  it("keeps every static level solvable", () => {
    for (const level of bowlingCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = bowlingCampaign.generate(index);
      const second = bowlingCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`bowling-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("matches the legacy endless generator fingerprints", () => {
    const level = generateEndless(101);
    expect(level.endless).toBe(true);
    expect(level.name).toBe("Endless Oil 101");
    expect(level.target).toBe(185);
    expect(level.ai.skill).toBeCloseTo(0.6078896644969423);
    expect(level.ai.errX).toBeCloseTo(19.92743673364047);
    expect(level.ai.errP).toBeCloseTo(0.12027144161121521);
    expect(level.ai.hook).toBeCloseTo(0.2293960868122038);
    expect(level.arena.oil).toBeCloseTo(1.1867884810207359);
    expect(level.arena.bite).toBeCloseTo(1.1715748809983837);

    const late = generateEndless(500);
    expect(late.target).toBe(285);
    expect(late.ai.skill).toBe(0.99);
    expect(late.ai.errP).toBe(0.015);
  });
});
