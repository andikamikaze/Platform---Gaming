import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  CAMPAIGN_LEVELS,
  endlessLevel,
  levelConfig,
  parseWaveTokens,
  plantsVsZombiesCampaign,
  plantsVsZombiesValidator,
  validatePlantsVsZombiesLevel,
} from "./levels";

describe("plants-vs-zombies campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(plantsVsZombiesCampaign, plantsVsZombiesValidator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the legacy LEVELS table first, in its original order", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(plantsVsZombiesCampaign.levels).toHaveLength(100);
    expect(plantsVsZombiesCampaign.levels[0]?.data.name).toBe("First Sprout");
    expect(plantsVsZombiesCampaign.levels[99]?.data.name).toBe("Final Bloom");
    expect(plantsVsZombiesCampaign.levels.every((level) => level.data.waves.length > 0)).toBe(true);
    expect(plantsVsZombiesCampaign.levels.map((level) => level.data.level)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
  });

  it("generates endless levels deterministically from 101", () => {
    const first = plantsVsZombiesCampaign.generate(101);
    const second = plantsVsZombiesCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("plants-vs-zombies-endless-101");
    expect(first.data.endless).toBe(true);
    expect(endlessLevel(101)).toEqual(first.data);
  });

  it("expands legacy rows deterministically", () => {
    expect(levelConfig(1)).toEqual(levelConfig(1));
    expect(levelConfig(1).lanes).toBe(1);
    expect(levelConfig(1).first).toBe("plants");
    expect(levelConfig(6).lanes).toBe(5);
    expect(levelConfig(5).first).toBe("zombies");
  });

  it("parses wave tokens like the legacy script", () => {
    expect(parseWaveTokens("walker*3 runner")).toEqual(["walker", "walker", "walker", "runner"]);
    expect(parseWaveTokens("nope walker")).toEqual(["walker"]);
    expect(parseWaveTokens("runner*99")).toHaveLength(20);
  });

  it("flags a broken level", () => {
    const broken = { ...levelConfig(1), name: " ", lanes: 2, waves: [] };
    const problems = validatePlantsVsZombiesLevel(broken, 1);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });
});
