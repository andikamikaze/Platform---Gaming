import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type LevelDef, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, stickmanNinjaCampaign } from "./levels";

function problemsFor(level: LevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "stickman-ninja/level",
    message,
  }));
}

const validator: LevelValidator<LevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a realtime stealth stage has many ways to win.
};

describe("stickman-ninja campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(stickmanNinjaCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 300_000);

  it("keeps the legacy campaign table intact", () => {
    expect(stickmanNinjaCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = stickmanNinjaCampaign.levels[0];
    expect(first?.id).toBe("stickman-ninja-001");
    expect(first?.data.seed).toBe(2654435761);
    expect(first?.data.guards).toBe(2);
    expect(first?.data.target.time).toBe(120);

    const last = stickmanNinjaCampaign.levels[99];
    expect(last?.id).toBe("stickman-ninja-100");
    expect(last?.data.seed).toBe(3450571044);
    expect(last?.data.guards).toBe(8);
    expect(last?.data.gSpd).toEqual([66, 84]);
    expect(last?.data.target.coins).toBe(9);
  });

  it("keeps every static level valid and reachable", () => {
    for (const level of stickmanNinjaCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 300_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = stickmanNinjaCampaign.generate(index);
      const second = stickmanNinjaCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`stickman-ninja-${String(index).padStart(3, "0")}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  }, 300_000);

  it("rotates archetypes and weather across the campaign", () => {
    const levels = stickmanNinjaCampaign.levels;
    expect(levels[0]?.data.archetype).toBe("street");
    expect(levels[1]?.data.archetype).toBe("castle");
    expect(levels[2]?.data.archetype).toBe("forest");
    expect(levels[3]?.data.archetype).toBe("street");
    expect(levels[0]?.data.weather).toBe("clear");
    expect(levels[3]?.data.weather).toBe("mist");
    expect(levels[6]?.data.weather).toBe("rain");
    expect(stickmanNinjaCampaign.generate(102).data.archetype).toBe("forest");
  });
});
