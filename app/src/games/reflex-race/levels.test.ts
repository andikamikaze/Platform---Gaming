import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type ReflexLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, reflexRaceCampaign } from "./levels";

function problemsFor(level: ReflexLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "reflex-race/level",
    message,
  }));
}

const validator: LevelValidator<ReflexLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a reaction duel has many valid tap lines, not one.
};

describe("reflex-race campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(reflexRaceCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(reflexRaceCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(reflexRaceCampaign.levels[0]?.id).toBe("reflex-race-001");
    expect(reflexRaceCampaign.levels[0]?.data.name).toBe("First Tap 1");
    expect(reflexRaceCampaign.levels[0]?.data.bot.reactionMs).toBe(2600);
    expect(reflexRaceCampaign.levels[0]?.data.targetPoints).toBe(3);
    expect(reflexRaceCampaign.levels[0]?.data.boardSize).toBe(6);
    expect(reflexRaceCampaign.levels[99]?.id).toBe("reflex-race-100");
    expect(reflexRaceCampaign.levels[99]?.data.name).toBe("Reflex Master 15");
    expect(reflexRaceCampaign.levels[99]?.data.bot.reactionMs).toBe(500);
    expect(reflexRaceCampaign.levels[99]?.data.targetPoints).toBe(7);
    expect(reflexRaceCampaign.levels[99]?.data.boardSize).toBe(9);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of reflexRaceCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = reflexRaceCampaign.generate(index);
      const second = reflexRaceCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`reflex-race-${String(index).padStart(3, "0")}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
