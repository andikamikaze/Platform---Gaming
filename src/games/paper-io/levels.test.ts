import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type PaperIoLevel, isLevelPlayable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, paperIoCampaign } from "./levels";

function problemsFor(level: PaperIoLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "paper-io/level",
    message,
  }));
}

const validator: LevelValidator<PaperIoLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelPlayable(level.data),
  // No countSolutions: a real-time arena has no single solution to count.
};

describe("paper-io campaign", () => {
  it("validates 100 curated arenas plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(paperIoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy campaign table intact", () => {
    expect(paperIoCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(paperIoCampaign.levels[0]?.id).toBe("paper-io-001");
    expect(paperIoCampaign.levels[0]?.data.name).toBe("First Claim");
    expect(paperIoCampaign.levels[0]?.data.target).toBe(6);
    expect(paperIoCampaign.levels[0]?.data.bots).toBe(1);
    expect(paperIoCampaign.levels[99]?.id).toBe("paper-io-100");
    expect(paperIoCampaign.levels[99]?.data.name).toBe("Paper King");
    expect(paperIoCampaign.levels[99]?.data.bots).toBe(3);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = paperIoCampaign.generate(index);
      const second = paperIoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`paper-io-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });
});
