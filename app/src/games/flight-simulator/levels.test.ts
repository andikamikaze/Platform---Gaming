import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CAMPAIGN_TOTAL, type FlightLevelDef, levelProblems, validateLevel } from "./logic";
import {
  CAMPAIGN_LEVELS,
  LEVELS,
  flightSimulatorCampaign,
  generateEndlessLevel,
  getLevelDef,
  levelConfig,
} from "./levels";

function problemsFor(def: FlightLevelDef): LevelProblem[] {
  return levelProblems(def).map((message) => ({
    severity: "error",
    code: "flight-simulator/level",
    message,
  }));
}

const validator: LevelValidator<FlightLevelDef> = {
  validate: (level) => problemsFor(level.data),
  /*
   * Static levels keep the legacy bar: all 8 seeded bot runs clear, well
   * inside the time limit. Endless keeps the legacy 5/6 tolerance because the
   * reference bot is not an oracle at high speed.
   */
  isSolvable: (level) => {
    const campaign = level.index <= CAMPAIGN_TOTAL;
    const report = validateLevel(level.data, { seeds: campaign ? 8 : 6 });
    return campaign ? report.ok : report.cleared >= 5;
  },
  // No countSolutions: an action mission has many valid ways to fly it.
};

describe("flight-simulator campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(flightSimulatorCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(LEVELS).toHaveLength(100);
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(LEVELS[0]).toMatchObject({
      id: 1,
      name: "Lepas Landas",
      target: { distance: 5000 },
      timeLimitSec: 22,
      traffic: 0.7,
      speedMul: 0.95,
      mods: { bird: 0.3, gap: 240, wind: 0, gust: 0 },
    });
    expect(LEVELS[99]).toMatchObject({ id: 100, name: "Raja Langit", target: { distance: 23000 } });
    expect(LEVELS.every((def, index) => def.id === index + 1)).toBe(true);
    expect(flightSimulatorCampaign.levels[0]?.id).toBe("flight-simulator-001");
    expect(flightSimulatorCampaign.levels[99]?.id).toBe("flight-simulator-100");
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 110, 125, 150, 200]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first, `level ${index}`).toEqual(second);
      expect(problemsFor(first), `level ${index}`).toEqual([]);
      expect(first.endless).toBe(true);
      expect(first.target.distance).toBeGreaterThanOrEqual(1000);
    }
    expect(flightSimulatorCampaign.generate(101).id).toBe("flight-simulator-101");
    expect(flightSimulatorCampaign.generate(101)).toEqual(flightSimulatorCampaign.generate(101));
  });

  it("reads static and generated levels through getLevelDef", () => {
    expect(getLevelDef(1).name).toBe("Lepas Landas");
    expect(getLevelDef(101)).toEqual(generateEndlessLevel(101));
    expect(getLevelDef(0).name).toBe("Lepas Landas");
    expect(getLevelDef(99999).id).toBe(9999);
    expect(levelConfig(100).name).toBe("Raja Langit");
  });

  it("reports malformed level data", () => {
    const base = LEVELS[0];
    if (!base) throw new Error("missing level 1");
    const broken: FlightLevelDef = {
      ...base,
      target: { distance: 10 },
      timeLimitSec: 1,
      traffic: 9,
      speedMul: 9,
      mods: { bird: 3, gap: 10, wind: 5, gust: 2 },
    };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
  });
});
