import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type CaveLevel, GY, validateLevel } from "./logic";
import { CAMPAIGN_LEVELS, caveExplorerCampaign } from "./levels";

function caveProblems(level: CaveLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (message: string): void => {
    problems.push({ severity: "error", code: "cave-explorer/level", message });
  };
  if (!level.name.trim()) push("Level name is empty.");
  if (!(level.worldW > 0)) push(`Invalid world width ${level.worldW}.`);
  if (level.ground.length === 0) push("Level has no ground.");
  if (level.cps.length === 0) push("Level has no checkpoint.");
  const exit = level.exit;
  if (exit.w <= 0 || exit.h <= 0) push("Exit has no size.");
  if (exit.x < 0 || exit.x + exit.w > level.worldW) push("Exit is outside the cave.");
  if (!Number.isFinite(level.parTime) || level.parTime <= 0) push(`Invalid par time ${level.parTime}.`);
  const start = level.ground[0];
  if (start && start.x > 0) push("Cave does not start at x=0.");
  for (const gem of level.gems) {
    if (gem.x < 0 || gem.x > level.worldW || gem.y < 0 || gem.y > GY) {
      push(`Gem out of bounds at ${gem.x},${gem.y}.`);
    }
  }
  return problems;
}

const validator: LevelValidator<CaveLevel> = {
  validate: (level) => caveProblems(level.data),
  isSolvable: (level) => validateLevel(level.data),
  // No countSolutions: a platform race has many valid routes.
};

describe("cave-explorer campaign", () => {
  it(
    "validates 100 handcrafted caves plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(caveExplorerCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps all 100 legacy caves in order", () => {
    expect(caveExplorerCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(caveExplorerCampaign.levels[0]?.id).toBe("cave-explorer-001");
    expect(caveExplorerCampaign.levels[0]?.data.name).toBe("Cave Mouth");
    expect(caveExplorerCampaign.levels[99]?.id).toBe("cave-explorer-100");
    expect(caveExplorerCampaign.levels[99]?.data.name).toBe("The Summit");
    for (const level of caveExplorerCampaign.levels) {
      expect(level.data.exit.x, level.id).toBeGreaterThan(0);
      expect(level.data.gems.length, level.id).toBeGreaterThan(0);
    }
  });

  it("makes every static cave completable", () => {
    for (const level of caveExplorerCampaign.levels) {
      expect(caveProblems(level.data), level.id).toEqual([]);
      expect(validateLevel(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, completable caves past 100", () => {
    for (const index of [101, 102, 105, 150]) {
      const first = caveExplorerCampaign.generate(index);
      const second = caveExplorerCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`cave-explorer-${index}`);
      expect(first.data.name).toBe(`Endless Cave ${index}`);
      expect(caveProblems(first.data), first.id).toEqual([]);
      expect(validateLevel(first.data), first.id).toBe(true);
    }
  });
});
