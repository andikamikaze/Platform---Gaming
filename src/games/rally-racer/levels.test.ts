import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { RALLY_STYLES, RALLY_THEMES, type RallyLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, rallyRacerCampaign } from "./levels";

function problemsFor(level: RallyLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "rally-racer/level",
    message,
  }));
}

const validator: LevelValidator<RallyLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a driving stage has many valid lines.
};

describe("rally-racer campaign", () => {
  it("validates 100 legacy stages plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(rallyRacerCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy stage table intact", () => {
    expect(rallyRacerCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = rallyRacerCampaign.levels[0];
    expect(first?.id).toBe("rally-racer-001");
    expect(first?.data.name).toBe("Debut Aspal");
    expect(first?.data.seed).toBe("RR-001");
    expect(first?.data.surface).toBe("asphalt");
    expect(first?.data.pace).toBe(1.55);

    const last = rallyRacerCampaign.levels[99];
    expect(last?.id).toBe("rally-racer-100");
    expect(last?.data.name).toBe("Rally King");
    expect(last?.data.seed).toBe("RR-100");
    expect(last?.data.notes).toBe(true);
    expect(last?.data.damage).toBe(true);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of rallyRacerCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 180_000);

  it("spreads layouts and scenery across the campaign", () => {
    const styles = new Set(rallyRacerCampaign.levels.map((level) => level.data.style));
    const themes = new Set(rallyRacerCampaign.levels.map((level) => level.data.theme));
    expect(styles).toEqual(new Set(RALLY_STYLES));
    expect(themes).toEqual(new Set(RALLY_THEMES));
    // Endless stages keep rotating through the same variety.
    const endless = [101, 102, 103, 104].map((index) => rallyRacerCampaign.generate(index).data);
    expect(new Set(endless.map((level) => level.style)).size).toBeGreaterThan(1);
    expect(new Set(endless.map((level) => level.theme)).size).toBeGreaterThan(1);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = rallyRacerCampaign.generate(index);
      const second = rallyRacerCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`rally-racer-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 180_000);
});
