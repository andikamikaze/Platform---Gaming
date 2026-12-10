import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type HackLevelDef, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, stickmanHackSlashCampaign } from "./levels";

function problemsFor(level: HackLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "stickman-hack-slash/level",
    message,
  }));
}

const validator: LevelValidator<HackLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a realtime race has many ways to win.
};

describe("stickman-hack-slash campaign", () => {
  it(
    "validates 100 legacy levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(stickmanHackSlashCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    600_000,
  );

  it("keeps the legacy campaign table intact", () => {
    expect(stickmanHackSlashCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = stickmanHackSlashCampaign.levels[0];
    expect(first?.id).toBe("stickman-hack-slash-001");
    expect(first?.data.name).toBe("First Slash");
    expect(first?.data.seed).toBe(11021);
    expect(first?.data.target).toBe(1700);
    expect(first?.data.hearts).toBe(3);

    const last = stickmanHackSlashCampaign.levels[99];
    expect(last?.id).toBe("stickman-hack-slash-100");
    expect(last?.data.name).toBe("Grand Champion");
    expect(last?.data.hpMul).toBe(4.64);
    expect(last?.data.botSpd).toBe(1.2);
  });

  it(
    "keeps every static level valid and solvable",
    () => {
      for (const level of stickmanHackSlashCampaign.levels) {
        expect(levelProblems(level.data), level.id).toEqual([]);
        expect(isLevelSolvable(level.data), level.id).toBe(true);
      }
    },
    600_000,
  );

  it(
    "generates deterministic levels past 100",
    () => {
      for (const index of [101, 102, 110, 150, 500]) {
        const first = stickmanHackSlashCampaign.generate(index);
        const second = stickmanHackSlashCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.id).toBe(`stickman-hack-slash-${String(index).padStart(3, "0")}`);
        expect(first.data.endless).toBe(true);
        expect(levelProblems(first.data), first.id).toEqual([]);
        expect(isLevelSolvable(first.data), first.id).toBe(true);
      }
    },
    600_000,
  );
});
