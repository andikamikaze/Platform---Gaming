import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type CoinLevel, levelProblem, simulatePerfectLevel } from "./logic";
import { CAMPAIGN_LEVELS, coinFlipCampaign, generateEndlessLevel } from "./levels";

function problemsFor(level: CoinLevel): LevelProblem[] {
  const problem = levelProblem(level);
  return problem ? [{ severity: "error", code: "coin-flip/level", message: problem }] : [];
}

const validator: LevelValidator<CoinLevel> = {
  validate: (entry) => problemsFor(entry.data),
  // A perfect reader calls the next outcome, so every fair budget is winnable.
  isSolvable: (entry) => simulatePerfectLevel(entry.data),
};

describe("coin-flip campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(coinFlipCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(coinFlipCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(coinFlipCampaign.levels[0]?.id).toBe("coin-flip-001");
    expect(coinFlipCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      modalAwal: 0,
      target: 2,
      batasRonde: 6,
      seed: 1037,
      scriptEvent: null,
    });
    expect(coinFlipCampaign.levels[49]?.data).toMatchObject({ id: 50, target: 8, batasRonde: 11, seed: 2850 });
    expect(coinFlipCampaign.levels[99]?.id).toBe("coin-flip-100");
    expect(coinFlipCampaign.levels[99]?.data).toMatchObject({
      id: 100,
      modalAwal: 1,
      target: 10,
      batasRonde: 12,
      seed: 4700,
      scriptEvent: "bonus-flip",
    });
    for (const entry of coinFlipCampaign.levels) {
      expect(levelProblem(entry.data), entry.id).toBeNull();
    }
  });

  it("keeps a rising difficulty curve across the static campaign", () => {
    expect(coinFlipCampaign.levels[0]?.difficulty).toBe(1);
    expect(coinFlipCampaign.levels[49]?.difficulty).toBe(5);
    expect(coinFlipCampaign.levels[99]?.difficulty).toBe(10);
  });

  it("generates deterministic, playable levels past 100", () => {
    expect(generateEndlessLevel(101)).toEqual({
      id: 101,
      modalAwal: 0,
      target: 10,
      batasRonde: 15,
      seed: 4080869690,
      scriptEvent: null,
    });
    expect(generateEndlessLevel(150)).toMatchObject({ id: 150, target: 14, batasRonde: 16, seed: 2318541847 });
    expect(generateEndlessLevel(500)).toMatchObject({ id: 500, modalAwal: 1, scriptEvent: "bonus-flip" });

    for (const index of [101, 102, 150, 500, 9999]) {
      const first = coinFlipCampaign.generate(index);
      const second = coinFlipCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`coin-flip-${index}`);
      expect(levelProblem(first.data)).toBeNull();
      expect(simulatePerfectLevel(first.data), first.id).toBe(true);
      expect(first.data.target).toBeGreaterThanOrEqual(10);
      expect(first.data.target).toBeLessThanOrEqual(14);
      expect(first.data.batasRonde).toBeGreaterThan(first.data.target);
      expect(first.data.batasRonde).toBeLessThanOrEqual(20);
    }
  });

  it("never generates levels below 101", () => {
    expect(generateEndlessLevel(1)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(100)).toEqual(generateEndlessLevel(101));
  });
});
