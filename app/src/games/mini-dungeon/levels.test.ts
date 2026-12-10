import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  H,
  W,
  type DungeonLevelDef,
  isSolvableLevel,
  parseLevel,
} from "./logic";
import {
  CAMPAIGN_LEVELS,
  LEGACY_LEVELS,
  levelConfig,
  miniDungeonCampaign,
} from "./levels";

function levelProblems(level: DungeonLevelDef): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  if (!level.name.trim()) push("mini-dungeon/name", "Level name is empty.");
  if (level.rows.length !== H) push("mini-dungeon/rows", `Expected ${H} rows, got ${level.rows.length}.`);
  level.rows.forEach((row, y) => {
    if (row.length !== W) push("mini-dungeon/cols", `Row ${y + 1} has ${row.length} columns, expected ${W}.`);
    if (/[^#.PKEibstcp]/.test(row)) push("mini-dungeon/chars", `Row ${y + 1} has unknown tiles.`);
  });
  try {
    if (!isSolvableLevel(parseLevel(level))) {
      push("mini-dungeon/unsolvable", "The key or the exit is unreachable.");
    }
  } catch (error) {
    push("mini-dungeon/parse", error instanceof Error ? error.message : String(error));
  }
  return problems;
}

const validator: LevelValidator<DungeonLevelDef> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => {
    try {
      return isSolvableLevel(parseLevel(level.data));
    } catch {
      return false;
    }
  },
  // No countSolutions: a crypt has many valid routes, not one solution.
};

describe("mini-dungeon campaign", () => {
  it(
    "validates 100 handcrafted crypts plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(miniDungeonCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps all 100 legacy crypts in order", () => {
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(miniDungeonCampaign.levels[0]?.id).toBe("mini-dungeon-001");
    expect(miniDungeonCampaign.levels[0]?.data.name).toBe("Vestibule 1");
    expect(miniDungeonCampaign.levels[99]?.id).toBe("mini-dungeon-100");
    expect(miniDungeonCampaign.levels[99]?.data.name).toBe("Throne 10");
    for (const level of miniDungeonCampaign.levels) {
      expect(level.data.rows, level.id).toHaveLength(H);
    }
  });

  it("generates deterministic, solvable crypts past 100", () => {
    for (const index of [101, 102, 105, 150]) {
      const first = miniDungeonCampaign.generate(index);
      const second = miniDungeonCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`mini-dungeon-${index}`);
      expect(first.data.name).toBe(`Endless ${index}`);
      expect(isSolvableLevel(parseLevel(first.data)), first.id).toBe(true);
    }
  });

  it("serves campaign levels by index", () => {
    expect(levelConfig(1).name).toBe("Vestibule 1");
    expect(levelConfig(100).name).toBe("Throne 10");
    expect(levelConfig(101).name).toBe("Endless 101");
  });
});
