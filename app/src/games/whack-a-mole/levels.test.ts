import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  HIT_POINTS,
  MAX_WAVE_LEVEL,
  generateWave,
  goalPoints,
  simulatePerfect,
  waveDuration,
} from "./logic";
import { CAMPAIGN_LEVELS, type WhackAMoleLevel, whackAMoleCampaign } from "./levels";

/** Structural checks for one whack-a-mole wave definition. */
function validateLevelData(data: WhackAMoleLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const fail = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  if (!data.name.trim()) fail("whack/name", "Level name is empty.");
  if (!Number.isInteger(data.diff) || data.diff < 1 || data.diff > MAX_WAVE_LEVEL) {
    fail("whack/diff", `Wave difficulty must be an integer 1-${MAX_WAVE_LEVEL}.`);
  }
  if (!Number.isInteger(data.missLimit) || data.missLimit < 1) {
    fail("whack/miss-limit", "Miss limit must be a positive integer.");
  }
  if (!Number.isFinite(data.goalPct) || data.goalPct <= 0 || data.goalPct > 100) {
    fail("whack/goal", "Goal share must be between 0 and 100.");
  }
  if (!Number.isInteger(data.seed) || data.seed < 0) {
    fail("whack/seed", "Seed must be an unsigned 32-bit integer.");
  }
  const wave = generateWave(data, 0);
  if (wave.events.length === 0) fail("whack/empty", "Wave has no events.");
  if (wave.events[0]?.kind !== "m") fail("whack/first", "The first critter must be a mole.");
  if (wave.events.some((event) => event.hole < 0 || event.hole > 8)) {
    fail("whack/hole", "Events must target one of the nine holes.");
  }
  return problems;
}

const validator: LevelValidator<WhackAMoleLevel> = {
  validate: (level) => validateLevelData(level.data),
  isSolvable: (level) => {
    const wave = generateWave(level.data, 0);
    return simulatePerfect(wave.events) * HIT_POINTS >= goalPoints(wave, level.data.goalPct);
  },
};

describe("whack-a-mole campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(whackAMoleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy band order and fields", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(whackAMoleCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = whackAMoleCampaign.levels[0];
    expect(first?.id).toBe("whack-a-mole-001");
    expect(first?.data.name).toBe("Pemanasan 1");
    expect(first?.data.diff).toBe(1);
    expect(first?.data.missLimit).toBe(6);
    expect(first?.data.goalPct).toBe(40);
    const eleventh = whackAMoleCampaign.levels[10];
    expect(eleventh?.data.name).toBe("Lubang Ganda 1");
    expect(eleventh?.data.diff).toBe(2);
    expect(eleventh?.data.goalPct).toBe(50);
    const last = whackAMoleCampaign.levels[99];
    expect(last?.id).toBe("whack-a-mole-100");
    expect(last?.data.name).toBe("Palu Baja 20");
    expect(last?.data.diff).toBe(6);
    expect(last?.data.missLimit).toBe(3);
    expect(last?.data.goalPct).toBe(69.8);
  });

  it("keeps every static level serialisable and fair", () => {
    for (const level of whackAMoleCampaign.levels) {
      expect(JSON.parse(JSON.stringify(level.data)), level.id).toEqual(level.data);
      const wave = generateWave(level.data, 0);
      expect(simulatePerfect(wave.events) * HIT_POINTS, level.id).toBeGreaterThanOrEqual(
        goalPoints(wave, level.data.goalPct),
      );
      expect(waveDuration(wave), level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 500, 999]) {
      const first = whackAMoleCampaign.generate(index);
      const second = whackAMoleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`whack-a-mole-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.diff).toBeGreaterThanOrEqual(1);
      expect(first.data.diff).toBeLessThanOrEqual(MAX_WAVE_LEVEL);
      expect(first.data.goalPct).toBeLessThanOrEqual(80);
    }
  });
});
