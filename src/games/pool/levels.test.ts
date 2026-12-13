import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, levelProblems, type PoolLevelData } from "./logic";
import { CAMPAIGN_LEVELS, generateEndless, poolCampaign } from "./levels";

function problemsFor(level: PoolLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "pool/level",
    message,
  }));
}

const validator: LevelValidator<PoolLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("pool campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(poolCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(poolCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(poolCampaign.levels[0]?.id).toBe("pool-001");
    expect(poolCampaign.levels[0]?.data.name).toBe("L1 triangle");
    expect(poolCampaign.levels[0]?.data.limits.shots).toBe(13);
    expect(poolCampaign.levels[0]?.data.spawn).toHaveLength(3);
    expect(poolCampaign.levels[39]?.data.target).toEqual({ type: "clear", solids: 5, stripes: 1 });
    expect(poolCampaign.levels[90]?.data.spawn).toHaveLength(15);
    expect(poolCampaign.levels[99]?.id).toBe("pool-100");
    expect(poolCampaign.levels[99]?.data.name).toBe("L100 sides");
  });

  it("keeps every static level solvable", () => {
    for (const level of poolCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = poolCampaign.generate(index);
      const second = poolCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`pool-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("matches the legacy endless generator shape", () => {
    const level = generateEndless(101);
    expect(level.generator).toBe(true);
    expect(level.spawn).toHaveLength(15);
    expect(level.spawn.filter((ball) => ball.n === 8)).toHaveLength(1);
    expect(level.target).toEqual({ type: "clear", solids: 4, stripes: 3 });
    expect(level.limits).toEqual({ shots: 30, fouls: 2 });
  });
});
