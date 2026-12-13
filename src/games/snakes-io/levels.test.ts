import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type SnakesIoLevelDef, arenaFor, isLevelPlayable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, snakesIoCampaign } from "./levels";

function problemsFor(level: SnakesIoLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "snakes-io/level",
    message,
  }));
}

const validator: LevelValidator<SnakesIoLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelPlayable(level.data),
  // No countSolutions: a real-time arena has no single solution to count.
};

describe("snakes-io campaign", () => {
  it("validates 100 curated arenas plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(snakesIoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy campaign table intact", () => {
    expect(snakesIoCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(snakesIoCampaign.levels[0]?.id).toBe("snakes-io-001");
    expect(snakesIoCampaign.levels[0]?.data.name).toBe("Halaman Rumput");
    expect(snakesIoCampaign.levels[0]?.data.target).toBe(24);
    expect(snakesIoCampaign.levels[0]?.data.walls).toBe(0);
    expect(snakesIoCampaign.levels[99]?.id).toBe("snakes-io-100");
    expect(snakesIoCampaign.levels[99]?.data.name).toBe("Raja Arena");
    expect(snakesIoCampaign.levels[99]?.data.target).toBe(86);
    expect(snakesIoCampaign.levels[99]?.data.mod).toBe("frenzy");
  });

  it("generates every static arena without the open fallback", () => {
    for (const level of snakesIoCampaign.levels) {
      const arena = arenaFor(level.data);
      expect(arena.fallback, level.id).toBe(false);
      expect(arena.spawns, level.id).toHaveLength(4);
      expect(arena.foods.length, level.id).toBe(level.data.food);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = snakesIoCampaign.generate(index);
      const second = snakesIoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`snakes-io-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });
});
