import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { greedySolvable, validateAirportLevel, type AirportLevel } from "./logic";
import { CAMPAIGN_LEVELS, airportCampaign } from "./levels";

function levelProblems(level: AirportLevel): LevelProblem[] {
  return validateAirportLevel(level).map((message) => ({
    severity: "error" as const,
    code: "airport/level",
    message,
  }));
}

const validator: LevelValidator<AirportLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => greedySolvable(level.data),
};

describe("airport-manager campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(airportCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(airportCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(airportCampaign.levels[0]?.id).toBe("airport-manager-001");
    expect(airportCampaign.levels[99]?.id).toBe("airport-manager-100");
    expect(airportCampaign.levels[0]?.data.name).toBe("First Day");
    expect(airportCampaign.levels[99]?.data.name).toBe("Airspace Master");
    for (const [index, level] of airportCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(index + 1);
      expect(level.data.flights.length, level.id).toBeGreaterThan(0);
      expect(level.data.targetHandled, level.id).toBeLessThanOrEqual(level.data.flights.length);
    }
  });

  it("every static level is winnable with the greedy autopilot", () => {
    for (const level of airportCampaign.levels) {
      expect(greedySolvable(level.data), level.id).toBe(true);
    }
  }, 120_000);

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 110]) {
      const first = airportCampaign.generate(index);
      const second = airportCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(`airport-manager-${index}`);
      expect(first.index).toBe(index);
      expect(validateAirportLevel(first.data), first.id).toEqual([]);
      expect(greedySolvable(first.data), first.id).toBe(true);
    }
  }, 120_000);
});
