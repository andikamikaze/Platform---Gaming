import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import type { FlapLevelData } from "./logic";
import {
  CAMPAIGN_LEVELS,
  autopilotClear,
  flappyBirdCampaign,
  generateLevel,
  isLevelValid,
  levelConfig,
  levelProblems,
} from "./levels";

function problemsFor(level: FlapLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "flappy-bird/level",
    message,
  }));
}

const validator: LevelValidator<FlapLevelData> = {
  validate: (level) => problemsFor(level.data),
  // A conservative auto-pilot clears every fair level; no exact solution count.
  isSolvable: (level) => autopilotClear(level.data),
};

describe("flappy-bird campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(flappyBirdCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the first and last handcrafted level intact", () => {
    expect(flappyBirdCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = flappyBirdCampaign.levels[0];
    expect(first?.id).toBe("flappy-bird-001");
    expect(first?.data).toMatchObject({
      id: 1,
      name: "First Flap",
      target: 3,
      gap: 176,
      speed: 126,
      spacing: 250,
      shift: 40,
    });
    const last = flappyBirdCampaign.levels[99];
    expect(last?.id).toBe("flappy-bird-100");
    expect(last?.data).toMatchObject({
      id: 100,
      name: "Flap Quest",
      target: 18,
      gap: 144,
      speed: 218,
      spacing: 208,
      shift: 114,
    });
  });

  it("ramps difficulty from level 1 to 100", () => {
    const first = levelConfig(1);
    const last = levelConfig(100);
    expect(last.target).toBeGreaterThan(first.target);
    expect(last.speed).toBeGreaterThan(first.speed);
    expect(last.gap).toBeLessThan(first.gap);
    expect(last.spacing).toBeLessThan(first.spacing);
    expect(last.shift).toBeGreaterThan(first.shift);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = flappyBirdCampaign.generate(index);
      const second = flappyBirdCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`flappy-bird-${index}`);
      expect(isLevelValid(first.data), first.id).toBe(true);
      expect(autopilotClear(first.data), first.id).toBe(true);
    }
    expect(generateLevel(101)).toEqual(generateLevel(101));
    expect(generateLevel(101)).not.toEqual(generateLevel(102));
  });

  it("rejects levels outside the fairness envelope", () => {
    const base = levelConfig(1);
    expect(levelProblems({ ...base, gap: 40 })).not.toHaveLength(0);
    expect(levelProblems({ ...base, speed: 900 })).not.toHaveLength(0);
    expect(levelProblems({ ...base, spacing: 40 })).not.toHaveLength(0);
    expect(levelProblems({ ...base, shift: 400 })).not.toHaveLength(0);
    expect(levelProblems({ ...base, target: 0 })).not.toHaveLength(0);
    expect(levelProblems({ ...base, name: "" })).not.toHaveLength(0);
    expect(isLevelValid(base)).toBe(true);
  });
});
