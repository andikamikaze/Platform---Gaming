import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { buildSession, sessionReport } from "./logic";
import {
  CAMPAIGN_LEVELS,
  charadesCampaign,
  charadesValidator,
  type CharadesLevelData,
} from "./levels";

function levelProblems(level: CharadesLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (!level.name.trim()) {
    problems.push({ severity: "error", code: "charades/name", message: "Missing level name." });
  }
  if (level.categoryPool.length === 0) {
    problems.push({ severity: "error", code: "charades/categories", message: "Missing categories." });
  }
  if (level.timerSec <= 0) {
    problems.push({ severity: "error", code: "charades/timer", message: "Timer must be positive." });
  }
  if (level.targetCorrect < 1) {
    problems.push({ severity: "error", code: "charades/target", message: "Target must be positive." });
  }
  return problems;
}

const validator: LevelValidator<CharadesLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) =>
    sessionReport(level.data, level.index).score >= level.data.targetCorrect,
};

describe("charades campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(charadesCampaign, charadesValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("passes the same campaign through an independent validator", async () => {
    const issues = await validateCampaign(charadesCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level order and data", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(charadesCampaign.levels).toHaveLength(100);
    expect(charadesCampaign.levels[0]?.data.name).toBe("Warm-Up 1");
    expect(charadesCampaign.levels[49]?.data.name).toBe("Fewer Hints 10");
    expect(charadesCampaign.levels[99]?.data.name).toBe("Grand Finale 10");
  });

  it("keeps every static level winnable by the reference solver", () => {
    for (const level of charadesCampaign.levels) {
      const report = sessionReport(level.data, level.index);
      expect(report.score, level.id).toBeGreaterThanOrEqual(level.data.targetCorrect);
    }
  });

  it("builds four distinct options for every round of every static level", () => {
    for (const level of charadesCampaign.levels) {
      const plan = buildSession(level.data, level.index);
      expect(plan.rounds.length, level.id).toBeGreaterThanOrEqual(level.data.targetCorrect);
      for (const round of plan.rounds) {
        expect(round.options).toHaveLength(4);
        expect(new Set(round.options.map((option) => option.w)).size).toBe(4);
        expect(round.options.map((option) => option.w)).toContain(round.word.w);
      }
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 201]) {
      const first = charadesCampaign.generate(index);
      const second = charadesCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`charades-${index}`);
      expect(first.data.endless).toBe(true);
    }
  });

  it("serves static data up to 100 and generated data after", () => {
    expect(charadesCampaign.levels[0]?.data.endless).toBeUndefined();
    expect(charadesCampaign.generate(250).data.endless).toBe(true);
  });
});
