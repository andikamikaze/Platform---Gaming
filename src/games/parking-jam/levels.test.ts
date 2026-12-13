import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isValidLevel, solveInfo } from "./logic";
import { CAMPAIGN_LEVELS, type ParkingJamLevel, parkingJamCampaign } from "./levels";

function levelProblems(level: ParkingJamLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (!isValidLevel(level.cars)) {
    problems.push({ severity: "error", code: "parking/layout", message: "Invalid car layout." });
  }
  const mainCount = level.cars.filter((car) => car.main).length;
  if (mainCount !== 1) {
    problems.push({
      severity: "error",
      code: "parking/main",
      message: `Expected exactly one main car, found ${mainCount}.`,
    });
  }
  const ids = new Set(level.cars.map((car) => car.id));
  if (ids.size !== level.cars.length) {
    problems.push({ severity: "error", code: "parking/car-ids", message: "Car ids are not unique." });
  }
  if (!Number.isInteger(level.par) || level.par <= 0) {
    problems.push({ severity: "error", code: "parking/par", message: "Par must be a positive integer." });
  }
  return problems;
}

const validator: LevelValidator<ParkingJamLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => solveInfo(level.data.cars, { maxNodes: 20_000, maxDepth: 40 }).par >= 1,
};

describe("parking-jam campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(parkingJamCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(parkingJamCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(parkingJamCampaign.levels[0]?.id).toBe("parking-jam-001");
    expect(parkingJamCampaign.levels[99]?.id).toBe("parking-jam-100");
    expect(parkingJamCampaign.levels[0]?.data.par).toBe(2);
    expect(parkingJamCampaign.levels[99]?.data.par).toBe(14);
    for (const [index, level] of parkingJamCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(index + 1);
      expect(level.data.objective.type, level.id).toBe("solve");
    }
  });

  it("keeps every static level solvable at its stated par", () => {
    for (const level of parkingJamCampaign.levels) {
      const info = solveInfo(level.data.cars, { maxNodes: 20_000, maxDepth: 40 });
      expect(info.par, level.id).toBe(level.data.par);
      expect(info.move, level.id).not.toBeNull();
    }
  }, 120_000);

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 110]) {
      const first = parkingJamCampaign.generate(index);
      const second = parkingJamCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(`parking-jam-${index}`);
      expect(first.index).toBe(index);
      expect(isValidLevel(first.data.cars), first.id).toBe(true);
      expect(first.data.par, first.id).toBeGreaterThanOrEqual(1);
      expect(solveInfo(first.data.cars, { maxNodes: 20_000, maxDepth: 40 }).par, first.id).toBeGreaterThanOrEqual(1);
    }
  }, 120_000);
});
