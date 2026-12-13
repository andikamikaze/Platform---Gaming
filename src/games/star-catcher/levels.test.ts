import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type StarCatcherLevelData, isLevelSolvable, levelProblems, makeLevel } from "./logic";
import { CAMPAIGN_LEVELS, endlessSeed, levelConfig, starCatcherCampaign } from "./levels";

function problemsFor(level: StarCatcherLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "star-catcher/level",
    message,
  }));
}

const validator: LevelValidator<StarCatcherLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a mission has many valid flight paths to the target.
};

describe("star-catcher campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(starCatcherCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 60_000);

  it("keeps the legacy campaign table intact", () => {
    expect(starCatcherCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = starCatcherCampaign.levels[0];
    expect(first?.id).toBe("star-catcher-001");
    expect(first?.data).toMatchObject({
      id: 1,
      name: "First Flight",
      target: 6,
      timeMs: 48000,
      spawnStart: 1800,
      spawnFloor: 1050,
      ramp: 5,
      speedMul: 0.72,
      maxAsts: 4,
      mix: [70, 15, 10, 5],
    });

    const last = starCatcherCampaign.levels[99];
    expect(last?.id).toBe("star-catcher-100");
    expect(last?.data).toMatchObject({
      id: 100,
      name: "Star Catcher",
      target: 20,
      timeMs: 72000,
      spawnStart: 500,
      spawnFloor: 500,
      ramp: 104,
      speedMul: 1.11,
      maxAsts: 14,
      mix: [10, 28, 36, 26],
    });
  });

  it("generates deterministic missions past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = starCatcherCampaign.generate(index);
      const second = starCatcherCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`star-catcher-${index}`);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }

    const generated = starCatcherCampaign.generate(101).data;
    const legacy = makeLevel(101, endlessSeed(101));
    expect(generated.target).toBe(legacy.target);
    expect(generated.timeMs).toBe(legacy.timeMs);
    expect(generated.spawnStart).toBe(legacy.spawnStart);
    expect(generated.spawnFloor).toBe(legacy.spawnFloor);
    expect(generated.speedMul).toBe(legacy.speedMul);
    expect(generated.maxAsts).toBe(legacy.maxAsts);
  });

  it("reports malformed level data", () => {
    const base = levelConfig(1);
    expect(problemsFor({ ...base, id: 0 }).length).toBeGreaterThan(0);
    expect(problemsFor({ ...base, name: " " }).length).toBeGreaterThan(0);
    expect(problemsFor({ ...base, target: 21 }).length).toBeGreaterThan(0);
    expect(problemsFor({ ...base, spawnFloor: 100 }).length).toBeGreaterThan(0);
    expect(problemsFor({ ...base, mix: [0, 0, 0, 0] }).length).toBeGreaterThan(0);
  });
});
