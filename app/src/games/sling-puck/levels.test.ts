import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, levelProblems, type SlingPuckLevelData } from "./logic";
import { CAMPAIGN_LEVELS, slingPuckCampaign } from "./levels";

function problemsFor(level: SlingPuckLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "sling-puck/level",
    message,
  }));
}

const validator: LevelValidator<SlingPuckLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("sling-puck campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(slingPuckCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(slingPuckCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(slingPuckCampaign.levels[0]?.id).toBe("sling-puck-001");
    expect(slingPuckCampaign.levels[0]?.data.name).toBe("Opening");
    expect(slingPuckCampaign.levels[99]?.id).toBe("sling-puck-100");
    expect(slingPuckCampaign.levels[99]?.data.name).toBe("Champion");
  });

  it("keeps every static level solvable", () => {
    for (const level of slingPuckCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = slingPuckCampaign.generate(index);
      const second = slingPuckCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`sling-puck-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
