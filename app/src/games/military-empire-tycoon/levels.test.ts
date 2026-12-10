import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  rivalReachSecond,
  simulateReference,
  validateMilitaryLevel,
  type MilitaryLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, militaryCampaign } from "./levels";

function levelProblems(level: MilitaryLevel): LevelProblem[] {
  return validateMilitaryLevel(level).map((message) => ({
    severity: "error" as const,
    code: "military/level",
    message,
  }));
}

const validator: LevelValidator<MilitaryLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => {
    const ref = simulateReference(level.data);
    return (
      ref.reachAt !== null &&
      ref.reachAt <= level.data.timeLimitSec &&
      ref.reachAt < rivalReachSecond(level.data)
    );
  },
};

describe("military-empire-tycoon campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(militaryCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(militaryCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(militaryCampaign.levels[0]?.id).toBe("military-empire-tycoon-001");
    expect(militaryCampaign.levels[99]?.id).toBe("military-empire-tycoon-100");
    expect(militaryCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Pangkalan Pertama",
      targetMoney: 2670,
      timeLimitSec: 60,
    });
    expect(militaryCampaign.levels[99]?.data.name).toBe("Kaisar Perang");
    for (const [position, level] of militaryCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.id, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(0);
      expect(level.data.timeLimitSec, level.id).toBeGreaterThan(0);
    }
  });

  it("keeps every static level beatable by the reference bot before the rival", () => {
    for (const level of militaryCampaign.levels) {
      const ref = simulateReference(level.data);
      expect(ref.reachAt, level.id).not.toBeNull();
      expect(ref.reachAt ?? Infinity, level.id).toBeLessThan(rivalReachSecond(level.data));
      expect(ref.reachAt ?? Infinity, level.id).toBeLessThanOrEqual(level.data.timeLimitSec);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 250, 999]) {
      const first = militaryCampaign.generate(index);
      const second = militaryCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`military-empire-tycoon-${index}`);
      expect(levelProblems(first.data)).toEqual([]);
      expect(first.data.endless).toBe(true);
      const ref = simulateReference(first.data);
      expect(ref.reachAt, first.id).not.toBeNull();
      expect(ref.reachAt ?? Infinity, first.id).toBeLessThan(rivalReachSecond(first.data));
    }
  });
});
