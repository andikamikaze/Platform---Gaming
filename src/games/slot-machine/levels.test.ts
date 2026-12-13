import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { MAX_BET, MIN_BET, PAYTABLE, simulateLevelRate, type SlotLevelData } from "./logic";
import {
  CAMPAIGN_LEVELS,
  MARQUEES,
  SLOT_LEVELS,
  THEMES,
  generateEndlessLevel,
  levelConfig,
  seedForIndex,
  slotMachineCampaign,
} from "./levels";

function levelProblems(data: SlotLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(data.start) || data.start < MIN_BET) {
    push("slot-machine/start", `Start bankroll ${data.start} must be at least ${MIN_BET}.`);
  }
  if (!Number.isInteger(data.target) || data.target <= data.start) {
    push("slot-machine/target", `Target ${data.target} must be above the start bankroll ${data.start}.`);
  }
  if (!Number.isInteger(data.spins) || data.spins < 1) {
    push("slot-machine/spins", `Spin limit ${data.spins} must be a positive integer.`);
  }
  if (!Number.isInteger(data.seed) || data.seed <= 0 || data.seed > 0xffffffff) {
    push("slot-machine/seed", `Seed must be a positive uint32, got ${String(data.seed)}.`);
  }
  if (!Number.isInteger(data.themeIndex) || data.themeIndex < 0 || data.themeIndex >= THEMES.length) {
    push("slot-machine/theme", `Theme index ${data.themeIndex} is outside 0..${THEMES.length - 1}.`);
  }
  if (typeof data.marquee !== "string" || data.marquee.trim().length === 0) {
    push("slot-machine/marquee", "Marquee label is empty.");
  }
  if (!Number.isFinite(data.rate) || data.rate < 0 || data.rate > 100) {
    push("slot-machine/rate", `Clear estimate ${data.rate} must be within 0..100.`);
  }
  // Best possible luck: every spin bets the max and hits the top triple.
  const ceiling = data.start + data.spins * MAX_BET * PAYTABLE.seven3;
  if (data.target > ceiling) {
    push("slot-machine/unreachable", `Target ${data.target} exceeds the ${ceiling} ceiling for this level.`);
  }
  return problems;
}

const validator: LevelValidator<SlotLevelData> = {
  validate: (entry) => levelProblems(entry.data),
  // A seeded Monte-Carlo run must be able to clear the level at least once;
  // the legacy game used the same strategy simulation to curate its levels.
  isSolvable: (entry) => simulateLevelRate(entry.data, 60) > 0,
};

describe("slot-machine campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(slotMachineCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(slotMachineCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(slotMachineCampaign.levels[0]?.id).toBe("slot-machine-001");
    expect(slotMachineCampaign.levels[0]?.data).toEqual({
      start: 120,
      target: 150,
      spins: 18,
      seed: 11001,
      themeIndex: 0,
      marquee: "Lucky Sevens",
      rate: 82,
    });
    expect(slotMachineCampaign.levels[49]?.data).toEqual({
      start: 100,
      target: 205,
      spins: 11,
      seed: 15050,
      themeIndex: 2,
      marquee: "Neon Fortune",
      rate: 32,
    });
    expect(slotMachineCampaign.levels[99]?.id).toBe("slot-machine-100");
    expect(slotMachineCampaign.levels[99]?.data).toEqual({
      start: 80,
      target: 260,
      spins: 10,
      seed: 20100,
      themeIndex: 1,
      marquee: "Bintang Emas",
      rate: 18,
    });
    expect(SLOT_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(new Set(SLOT_LEVELS.map((level) => level.seed)).size).toBe(CAMPAIGN_LEVELS);
  });

  it("keeps the legacy table presentation-valid", () => {
    for (const level of SLOT_LEVELS) {
      expect(levelProblems(level), `seed ${level.seed}`).toEqual([]);
      expect(MARQUEES).toContain(level.marquee);
    }
  });

  it("keeps a rising difficulty curve across the static campaign", () => {
    expect(slotMachineCampaign.levels[0]?.difficulty).toBe(1);
    expect(slotMachineCampaign.levels[49]?.difficulty).toBe(5);
    expect(slotMachineCampaign.levels[99]?.difficulty).toBe(10);
  });

  it("generates deterministic levels past 100", () => {
    const first = generateEndlessLevel(101);
    expect(first).toEqual(generateEndlessLevel(101));
    expect(first.index).toBe(101);
    expect(first.id).toBe("slot-machine-101");
    expect(first.difficulty).toBe(10);
    expect(first.data.seed).toBe(seedForIndex(101));
    expect(levelConfig(101)).toEqual({ num: 101, ...first.data, endless: true });
    expect(levelProblems(first.data)).toEqual([]);

    const deep = generateEndlessLevel(500);
    expect(deep).toEqual(generateEndlessLevel(500));
    expect(deep.index).toBe(500);
    expect(deep.id).toBe("slot-machine-500");
    expect(levelProblems(deep.data)).toEqual([]);
  });

  it("never generates levels below 101", () => {
    expect(generateEndlessLevel(1)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(100)).toEqual(generateEndlessLevel(101));
  });

  it("keeps endless samples solvable", () => {
    for (let index = 101; index <= 110; index += 1) {
      const level = generateEndlessLevel(index).data;
      expect(simulateLevelRate(level, 60), `level ${index}`).toBeGreaterThan(0);
    }
  });
});
