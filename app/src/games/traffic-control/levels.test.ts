import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { mapFromDef, validateMap, validateTrafficLevel, type TrafficLevelDef } from "./logic";
import { CAMPAIGN_LEVELS, trafficCampaign } from "./levels";

function levelProblems(level: TrafficLevelDef): LevelProblem[] {
  return validateTrafficLevel(level).map((message) => ({
    severity: "error" as const,
    code: "traffic-control/level",
    message,
  }));
}

const validator: LevelValidator<TrafficLevelDef> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => validateMap(mapFromDef(level.data, level.index)),
};

describe("traffic-control campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(trafficCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(trafficCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(trafficCampaign.levels[0]?.id).toBe("traffic-control-001");
    expect(trafficCampaign.levels[99]?.id).toBe("traffic-control-100");
    expect(trafficCampaign.levels[0]?.data.name).toBe("Maple Junction");
    expect(trafficCampaign.levels[99]?.data.name).toBe("Zinc Plaza");
    for (const [index, level] of trafficCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(index + 1);
      expect(level.data.id, level.id).toBe(index + 1);
      expect(validateTrafficLevel(level.data), level.id).toEqual([]);
    }
  });

  it("every static level is winnable by the headless controller", () => {
    for (const level of trafficCampaign.levels) {
      expect(validateMap(mapFromDef(level.data, level.index)), level.id).toBe(true);
    }
  }, 120_000);

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 110]) {
      const first = trafficCampaign.generate(index);
      const second = trafficCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(`traffic-control-${index}`);
      expect(first.index).toBe(index);
      expect(validateTrafficLevel(first.data), first.id).toEqual([]);
      expect(validateMap(mapFromDef(first.data, index)), first.id).toBe(true);
    }
  }, 120_000);
});
