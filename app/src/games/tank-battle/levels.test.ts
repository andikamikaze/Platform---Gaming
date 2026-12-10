import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import type { TankLevel } from "./logic";
import {
  CAMPAIGN_LEVELS,
  buildLevel,
  isLevelSolvable,
  levelProblems,
  tankBattleCampaign,
} from "./levels";

function problemsFor(level: TankLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "tank-battle/level",
    message,
  }));
}

const validator: LevelValidator<TankLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a battle has many winning lines.
};

describe("tank-battle campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(tankBattleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy campaign table intact", () => {
    expect(tankBattleCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = tankBattleCampaign.levels[0];
    expect(first?.id).toBe("tank-battle-001");
    expect(first?.data.name).toBe("First Contact");
    expect(first?.data.theme).toBe("Brickyard");
    expect(first?.data.map).toHaveLength(13);

    const last = tankBattleCampaign.levels[99];
    expect(last?.id).toBe("tank-battle-100");
    expect(last?.data.name).toBe("Final Command");
    expect(last?.data.theme).toBe("Bunker Line");
    expect(last?.data.map?.[0]).toBe("SSSSSSSS.SSSSSSSS");
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of tankBattleCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = tankBattleCampaign.generate(index);
      const second = tankBattleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`tank-battle-${index}`);
      expect(first.data.endless).toBe(true);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("builds endless arenas from the same seed as the campaign generator", () => {
    const generated = tankBattleCampaign.generate(137);
    const built = buildLevel(137);
    expect(built.seed).toBe(generated.data.seed);
    expect(built.theme).toBe(generated.data.theme);
    expect(built.endless).toBe(true);
    expect(built.cells).toHaveLength(17 * 13);
    expect(buildLevel(137).cells).toEqual(built.cells);
  });

  it("reports malformed level data", () => {
    const broken: TankLevel = { id: 0, name: " ", theme: "Nope", map: ["xx"] };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });
});
