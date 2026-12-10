import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { checkCaseData, solveCase } from "./case";
import { CAMPAIGN_LEVELS, littleDetectiveCampaign, type LittleDetectiveLevel } from "./levels";

function caseProblems(level: LittleDetectiveLevel): LevelProblem[] {
  return checkCaseData(level.caseFile).errors.map((message) => ({
    severity: "error" as const,
    code: "little-detective/case",
    message,
  }));
}

const validator: LevelValidator<LittleDetectiveLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...caseProblems(level.data)],
  isSolvable: (level) => checkCaseData(level.data.caseFile).ok,
  countSolutions: (level, _limit) => (solveCase(level.data.caseFile).ok ? 1 : 0),
};

describe("little-detective campaign", () => {
  it("validates 100 handcrafted cases plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(littleDetectiveCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy level table intact", () => {
    expect(littleDetectiveCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(littleDetectiveCampaign.levels[0]?.id).toBe("little-detective-001");
    expect(littleDetectiveCampaign.levels[0]?.data.caseFile.title).toBe("The Vanishing Cake");
    expect(littleDetectiveCampaign.levels[0]?.data.caseFile.culpritId).toBe("priya");
    expect(littleDetectiveCampaign.levels[0]?.data.caseFile.map.caseNo).toBe("CASE #001");
    expect(littleDetectiveCampaign.levels[99]?.id).toBe("little-detective-100");
    expect(littleDetectiveCampaign.levels[99]?.data.caseFile.title).toBe("The Vanishing Cake");
    expect(littleDetectiveCampaign.levels[99]?.data.caseFile.culpritId).toBe("mia");
    expect(littleDetectiveCampaign.levels[99]?.data.caseFile.map.caseNo).toBe("CASE #100");
  });

  it("keeps every static case solvable and uniquely solved", () => {
    for (const level of littleDetectiveCampaign.levels) {
      expect(checkCaseData(level.data.caseFile).ok, level.id).toBe(true);
      expect(solveCase(level.data.caseFile).ok, level.id).toBe(true);
    }
  }, 60_000);

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = littleDetectiveCampaign.generate(index);
      const second = littleDetectiveCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`little-detective-${index}`);
      expect(first.data.caseFile.endless).toBe(true);
      expect(checkCaseData(first.data.caseFile).ok, first.id).toBe(true);
    }
  }, 60_000);
});
