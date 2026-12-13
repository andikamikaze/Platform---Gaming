import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type MobLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, mobControlCampaign } from "./levels";

function problemsFor(level: MobLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "mob-control/level",
    message,
  }));
}

const validator: LevelValidator<MobLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a real-time battle has infinitely many valid runs.
};

describe("mob-control campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(mobControlCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(mobControlCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = mobControlCampaign.levels[0];
    expect(first?.id).toBe("mob-control-001");
    expect(first?.data.name).toBe("First Push");
    expect(first?.data.hp).toBe(200);
    expect(first?.data.gates).toHaveLength(3);
    const last = mobControlCampaign.levels[99];
    expect(last?.id).toBe("mob-control-100");
    expect(last?.data.name).toBe("Last Stand");
    expect(last?.data.mods?.opening).toBe(4);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of mobControlCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 60_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 104, 120]) {
      const first = mobControlCampaign.generate(index);
      const second = mobControlCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`mob-control-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  }, 60_000);
});
