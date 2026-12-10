import { describe, expect, it } from "vitest";
import type { LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  CAMPAIGN_LEVELS,
  type CountCubeLevel,
  answer,
  countSolutions,
  isValidLevel,
  levelProblems,
} from "./logic";
import { countTheCubeCampaign } from "./levels";

const validator: LevelValidator<CountCubeLevel> = {
  validate: (level) =>
    levelProblems(level.data).map((message) => ({
      severity: "error" as const,
      code: "count-the-cube/level",
      message,
    })),
  isSolvable: (level) => answer(level.data) > 0,
  countSolutions: (level, limit) => Math.min(limit, countSolutions(level.data)),
};

describe("count-the-cube campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(countTheCubeCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every legacy level first", () => {
    expect(countTheCubeCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(countTheCubeCampaign.levels[0]?.data).toEqual({
      n: 3,
      heights: [1, 1, 0, 1, 2, 1, 0, 1, 1],
      hint: "Warm up: scan each column.",
    });
    expect(countTheCubeCampaign.levels[30]?.data.n).toBe(4);
    expect(countTheCubeCampaign.levels[80]?.data.n).toBe(5);
    expect(countTheCubeCampaign.levels[99]?.data).toMatchObject({
      n: 5,
      hint: "Hard: master stack.",
    });
    expect(countTheCubeCampaign.levels[99]?.data.heights).toHaveLength(25);
  });

  it("extends past 100 with deterministic generated levels", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = countTheCubeCampaign.generate(index);
      const second = countTheCubeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`count-the-cube-${String(index).padStart(3, "0")}`);
      expect(isValidLevel(first.data), first.id).toBe(true);
    }
  });
});
