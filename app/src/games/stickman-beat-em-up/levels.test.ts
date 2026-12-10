import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type BeatEmUpLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, stickmanBeatEmUpCampaign } from "./levels";

function problemsFor(level: BeatEmUpLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "stickman-beat-em-up/level",
    message,
  }));
}

const validator: LevelValidator<BeatEmUpLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a realtime brawler has many ways to clear a block.
};

describe("stickman-beat-em-up campaign", () => {
  it(
    "validates 100 legacy levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(stickmanBeatEmUpCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the legacy campaign table intact", () => {
    expect(stickmanBeatEmUpCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = stickmanBeatEmUpCampaign.levels[0];
    expect(first?.id).toBe("stickman-beat-em-up-001");
    expect(first?.data.levelNum).toBe(1);
    expect(first?.data.name).toBe("First Block");
    expect(first?.data.areas).toHaveLength(2);
    expect(first?.data.target.par).toBe(45);

    const last = stickmanBeatEmUpCampaign.levels[99];
    expect(last?.id).toBe("stickman-beat-em-up-100");
    expect(last?.data.levelNum).toBe(100);
    expect(last?.data.name).toBe("Kingpin's Last Stand");
    expect(last?.data.areas).toHaveLength(4);
    expect(last?.data.mods).toEqual({ playerHp: 30, first: "foes" });
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of stickmanBeatEmUpCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = stickmanBeatEmUpCampaign.generate(index);
      const second = stickmanBeatEmUpCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`stickman-beat-em-up-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.levelNum).toBe(index);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
