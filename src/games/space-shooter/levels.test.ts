import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type SpaceLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, spaceShooterCampaign } from "./levels";

function problemsFor(level: SpaceLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "space-shooter/level",
    message,
  }));
}

const validator: LevelValidator<SpaceLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: an action sector has many valid ways to win.
};

describe("space-shooter campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(spaceShooterCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 60_000);

  it("keeps the legacy campaign table intact", () => {
    expect(spaceShooterCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = spaceShooterCampaign.levels[0];
    expect(first?.id).toBe("space-shooter-001");
    expect(first?.data).toMatchObject({
      type: "wave",
      name: "First Contact",
      count: 6,
      interval: 1.35,
      evSpeed: 60,
      drift: 10,
    });

    const last = spaceShooterCampaign.levels[99];
    expect(last?.id).toBe("space-shooter-100");
    expect(last?.data).toMatchObject({
      type: "boss",
      name: "Flagship Omega",
      hp: 38,
      speed: 210,
      bombInt: 0.8,
      bombV: 230,
    });
    expect(spaceShooterCampaign.levels.filter((level) => level.data.type === "boss")).toHaveLength(10);
  });

  it("generates deterministic sectors past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = spaceShooterCampaign.generate(index);
      const second = spaceShooterCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`space-shooter-${index}`);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const base = spaceShooterCampaign.levels[0]?.data;
    if (!base) throw new Error("missing first level");
    const broken = {
      ...base,
      id: 0,
      name: " ",
      count: 1,
      interval: 0.1,
      evSpeed: 900,
      drift: 500,
    } as unknown as SpaceLevelData;
    expect(problemsFor(broken).length).toBeGreaterThan(0);
  });
});
