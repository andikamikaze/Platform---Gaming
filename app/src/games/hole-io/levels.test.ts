import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  type HoleIoLevel,
  type Tier,
  canSwallow,
  cityForLevel,
  citySolvable,
  ensureSolvable,
  isLevelPlayable,
  levelProblems,
  radiusFor,
  seedForLevel,
  waveCounts,
} from "./logic";
import { CAMPAIGN_LEVELS, holeIoCampaign } from "./levels";

function problemsFor(level: HoleIoLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "hole-io/level",
    message,
  }));
}

const validator: LevelValidator<HoleIoLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelPlayable(level.data),
  // No countSolutions: a real-time arena has no single solution to count.
};

function smallest(tiers: readonly Tier[]): Tier | undefined {
  return [...tiers].sort((a, b) => a.r - b.r)[0];
}

describe("hole-io campaign", () => {
  it("validates 100 handcrafted arenas plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(holeIoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy campaign table intact", () => {
    expect(holeIoCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(holeIoCampaign.levels[0]?.id).toBe("hole-io-001");
    expect(holeIoCampaign.levels[0]?.data.name).toBe("Lubang Pemula");
    expect(holeIoCampaign.levels[0]?.data.target).toBe(200);
    expect(holeIoCampaign.levels[0]?.data.arena).toEqual([1400, 880]);
    expect(holeIoCampaign.levels[99]?.id).toBe("hole-io-100");
    expect(holeIoCampaign.levels[99]?.data.name).toBe("Legenda 100");
    expect(holeIoCampaign.levels[99]?.data.target).toBe(4200);
    expect(holeIoCampaign.levels[99]?.data.mods).toContain("double");
  });

  it("assigns the legacy per-level seed to every static level", () => {
    for (const level of holeIoCampaign.levels) {
      expect(level.data.seed, level.id).toBe(seedForLevel(level.index));
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = holeIoCampaign.generate(index);
      const second = holeIoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`hole-io-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });

  it("builds a complete, in-bounds city for every static level", () => {
    for (const level of holeIoCampaign.levels) {
      const city = cityForLevel(level.data, 1);
      expect(city.length, level.id).toBeGreaterThan(0);
      for (const obj of city) {
        expect(obj.x, level.id).toBeGreaterThanOrEqual(0);
        expect(obj.x, level.id).toBeLessThanOrEqual(level.data.arena[0]);
        expect(obj.y, level.id).toBeGreaterThanOrEqual(0);
        expect(obj.y, level.id).toBeLessThanOrEqual(level.data.arena[1]);
      }
    }
  });

  it("keeps every level solvable in its first wave", () => {
    for (const level of holeIoCampaign.levels) {
      const tiers = ensureSolvable(
        waveCounts(1, level.data.density, level.data.theme, level.data.mods.includes("rush")),
      );
      expect(citySolvable(tiers), level.id).toBe(true);
      const first = smallest(tiers);
      expect(first, level.id).toBeDefined();
      if (first) expect(canSwallow(radiusFor(0), first.r), level.id).toBe(true);
    }
  });

  it("grows the city with every wave", () => {
    const level = holeIoCampaign.levels[0];
    if (!level) throw new Error("missing level 1");
    const wave1 = cityForLevel(level.data, 1).length;
    const wave3 = cityForLevel(level.data, 3).length;
    expect(wave3).toBeGreaterThan(wave1);
  });
});
