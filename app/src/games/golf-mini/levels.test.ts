import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, levelProblems, type GolfLevelData } from "./logic";
import { CAMPAIGN_LEVELS, golfMiniCampaign } from "./levels";

function problemsFor(level: GolfLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "golf-mini/level",
    message,
  }));
}

const validator: LevelValidator<GolfLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("golf-mini campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(golfMiniCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(golfMiniCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(golfMiniCampaign.levels[0]?.id).toBe("golf-mini-001");
    expect(golfMiniCampaign.levels[0]?.data.name).toBe("Open Lane 1-1");
    expect(golfMiniCampaign.levels[0]?.data.hole.par).toBe(2);
    expect(golfMiniCampaign.levels[49]?.data.arena.windX).toBe(8);
    expect(golfMiniCampaign.levels[99]?.id).toBe("golf-mini-100");
    expect(golfMiniCampaign.levels[99]?.data.name).toBe("The Fork 10-10");
    expect(golfMiniCampaign.levels[99]?.data.arena.frictionMult).toBe(1.27);
  });

  it("keeps every static level solvable", () => {
    for (const level of golfMiniCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = golfMiniCampaign.generate(index);
      const second = golfMiniCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`golf-mini-${index}`);
      expect(first.data.name).toContain("Endless");
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("keeps the generator deterministic across calls", () => {
    const a = golfMiniCampaign.generate(137).data;
    const b = golfMiniCampaign.generate(137).data;
    expect(a).toEqual(b);
    expect(a.id).toBe(137);
    expect(a.arena.cupR).toBeLessThanOrEqual(11);
  });
});
