import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { solveLevel, validateLevelPanels } from "./logic";
import { type ScrewOutLevel, screwOutCampaign } from "./levels";

function levelProblems(level: ScrewOutLevel): LevelProblem[] {
  const problems: LevelProblem[] = validateLevelPanels(level.panels).map((problem) => ({
    severity: "error",
    code: problem.code,
    message: problem.message,
  }));
  if (!level.limits?.timeSeconds) {
    problems.push({ severity: "error", code: "screw-out/time", message: "Level needs a time limit." });
  }
  return problems;
}

const validator: LevelValidator<ScrewOutLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => {
    const info = solveLevel(level.data.panels);
    if (info.exhausted) throw new Error("Solver node budget exhausted.");
    return info.solvable;
  },
};

describe("screw-out campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(screwOutCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps all 100 legacy levels intact", () => {
    expect(screwOutCampaign.levels).toHaveLength(100);
    expect(screwOutCampaign.levels[0]?.id).toBe("screw-out-001");
    expect(screwOutCampaign.levels[0]?.data.panels).toHaveLength(3);
    expect(screwOutCampaign.levels[99]?.id).toBe("screw-out-100");
    for (const level of screwOutCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
      expect(level.data.limits?.timeSeconds, level.id).toBeGreaterThan(0);
    }
  });

  it(
    "keeps every static level solvable",
    () => {
      for (const level of screwOutCampaign.levels) {
        const info = solveLevel(level.data.panels);
        expect(info.solvable, level.id).toBe(true);
      }
    },
    120_000,
  );

  it(
    "generates deterministic, solvable levels past 100",
    () => {
      for (const index of [101, 102, 105, 150, 500, 1000]) {
        const first = screwOutCampaign.generate(index);
        const second = screwOutCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.id).toBe(`screw-out-${index}`);
        expect(validateLevelPanels(first.data.panels), first.id).toEqual([]);
        const info = solveLevel(first.data.panels);
        expect(info.solvable, first.id).toBe(true);
      }
    },
    120_000,
  );
});
