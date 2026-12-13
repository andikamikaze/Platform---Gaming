import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  CAMPAIGN_LEVELS,
  endlessLevel,
  levelConfig,
  parseWaveTokens,
  sproutDefenseCampaign,
  sproutDefenseValidator,
  validateSproutDefenseLevel,
} from "./levels";

describe("sprout-defense campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(sproutDefenseCampaign, sproutDefenseValidator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the legacy LEVELS table first, in its original order", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(sproutDefenseCampaign.levels).toHaveLength(100);
    expect(sproutDefenseCampaign.levels[0]?.data.name).toBe("First Sprout");
    expect(sproutDefenseCampaign.levels[99]?.data.name).toBe("Final Bloom");
    expect(sproutDefenseCampaign.levels.every((level) => level.data.waves.length > 0)).toBe(true);
    expect(sproutDefenseCampaign.levels.map((level) => level.data.level)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
  });

  it("generates endless levels deterministically from 101", () => {
    const first = sproutDefenseCampaign.generate(101);
    const second = sproutDefenseCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("sprout-defense-endless-101");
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
    const problems = validateSproutDefenseLevel(broken, 1);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });
});
