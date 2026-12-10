import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { EVENTS, levelProblems, referenceWinnable } from "./logic";
import {
  CAMPAIGN_LEVELS,
  EVENT_COUNT,
  LEGACY_LEVELS,
  generateLevel,
  levelConfig,
  swordMasterCampaign,
  type SwordLevelData,
} from "./levels";

function problems(level: SwordLevelData): LevelProblem[] {
  return levelProblems(level).map((problem) => ({
    severity: "error",
    code: problem.code,
    message: problem.message,
  }));
}

const validator: LevelValidator<SwordLevelData> = {
  validate: (level) => {
    const issues = problems(level.data);
    if (level.data.id !== level.index) {
      issues.push({
        severity: "error",
        code: "sword-master/index",
        message: `Level data id ${level.data.id} does not match envelope index ${level.index}.`,
      });
    }
    return issues;
  },
  isSolvable: (level) => referenceWinnable(level.index, level.data),
  // No countSolutions: a deckbuilder run has many valid routes to a clear.
};

describe("sword-master campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(swordMasterCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps the legacy 100-level table intact", () => {
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(swordMasterCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(swordMasterCampaign.levels[0]?.id).toBe("sword-master-001");
    expect(swordMasterCampaign.levels[0]?.data.enemies?.[0]?.name).toBe("Rat");
    expect(swordMasterCampaign.levels[32]?.data.type).toBe("boss");
    expect(swordMasterCampaign.levels[32]?.data.enemies?.[0]?.name).toBe("The Warden");
    expect(swordMasterCampaign.levels[99]?.id).toBe("sword-master-100");
    expect(swordMasterCampaign.levels[99]?.data.type).toBe("boss");
    expect(swordMasterCampaign.levels[99]?.data.enemies?.[0]?.name).toBe("The Corrupt Heart");
  });

  it("has an event for every legacy event index", () => {
    expect(EVENTS).toHaveLength(EVENT_COUNT);
    for (const level of LEGACY_LEVELS) {
      if (level.type === "event") {
        expect(level.eventIdx ?? -1).toBeGreaterThanOrEqual(0);
        expect(level.eventIdx ?? -1).toBeLessThan(EVENT_COUNT);
      }
    }
  });

  it("matches the legacy endless generator output", () => {
    expect(generateLevel(101)).toEqual({
      id: 101,
      act: 3,
      type: "fight",
      enemies: [
        { name: "Bone Mage", hp: 39, dmg: 10, pat: [["buff", 1], ["atk", 1], ["atk", 2]] },
        { name: "Bone Mage", hp: 33, dmg: 10, pat: [["buff", 1], ["atk", 1], ["atk", 2]] },
      ],
      gold: 24,
      relic: false,
    });
    expect(generateLevel(102)).toEqual({
      id: 102,
      act: 3,
      type: "elite",
      enemies: [{ name: "Iron Sentinel", hp: 85, dmg: 11, pat: [["block", 12], ["atk", 2], ["atk", 1]] }],
      gold: 40,
      relic: true,
    });
    expect(generateLevel(110)).toEqual({
      id: 110,
      act: 3,
      type: "elite",
      enemies: [{ name: "Crypt Knight", hp: 96, dmg: 13, pat: [["atk", 1], ["block", 10], ["atk", 2]] }],
      gold: 35,
      relic: true,
    });
    expect(generateLevel(150)).toEqual({
      id: 150,
      act: 4,
      type: "boss",
      enemies: [{ name: "Endless Heart", hp: 413, dmg: 20, pat: [["atk", 2], ["atk", 1], ["block", 12], ["buff", 3]] }],
      gold: 80,
      relic: true,
    });
  });

  it("generates deterministic, structurally valid levels past 100", () => {
    for (const index of [101, 102, 105, 110, 150, 500]) {
      const first = generateLevel(index);
      const second = generateLevel(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(index);
      expect(problems(first), `level ${index}`).toEqual([]);
    }
    expect(levelConfig(101).act).toBe(3);
    expect(levelConfig(150).id).toBe(150);
  });
});
