import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  type SnakeLevelDef,
  floodFree,
  generateArena,
  isLevelSolvable,
  levelProblems,
  spawnFor,
  spawnSides,
} from "./logic";
import { CAMPAIGN_LEVELS, snakeCampaign } from "./levels";

function problemsFor(level: SnakeLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "snake/level",
    message,
  }));
}

const validator: LevelValidator<SnakeLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a real-time arcade level has no single solution to count.
};

describe("snake campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(snakeCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps the legacy campaign table intact", () => {
    expect(snakeCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(snakeCampaign.levels[0]?.id).toBe("snake-001");
    expect(snakeCampaign.levels[0]?.data.name).toBe("First Bite");
    expect(snakeCampaign.levels[0]?.data.arena).toEqual({
      size: "compact",
      layout: "open",
      seed: 101,
    });
    expect(snakeCampaign.levels[99]?.id).toBe("snake-100");
    expect(snakeCampaign.levels[99]?.data.name).toBe("Century Snake");
    expect(snakeCampaign.levels[99]?.data.target.food).toBe(28);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of snakeCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("keeps duel arenas connected for both spawns", () => {
    for (const level of snakeCampaign.levels) {
      const sides = spawnSides(level.data, true);
      const arena = generateArena(level.data, sides);
      expect(arena.fallback, level.id).toBe(false);
      const spawn = spawnFor(arena.size, sides[0] ?? 0);
      const walls = new Set(arena.walls);
      const reach = floodFree(arena.size, walls, spawn.y * arena.size + spawn.x, arena.wrap);
      expect(reach.size, level.id).toBe(arena.size * arena.size - walls.size);
      const rival = spawnFor(arena.size, sides[1] ?? 0);
      expect(reach.has(rival.y * arena.size + rival.x), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = snakeCampaign.generate(index);
      const second = snakeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`snake-${index}`);
      expect(first.data.name).toBe(`Endless ${index - CAMPAIGN_LEVELS}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
