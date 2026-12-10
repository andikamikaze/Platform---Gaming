import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CHARS, CAMPAIGN_LEVELS, isCharacterId } from "./logic";
import { type WhoIsItLevel, generateEndlessCase, levelConfig, whoIsItCampaign } from "./levels";

const validator: LevelValidator<WhoIsItLevel> = {
  validate(level) {
    const problems: LevelProblem[] = [];
    const { p0, p1, diff, miss } = level.data;
    if (!isCharacterId(p0)) {
      problems.push({ severity: "error", code: "who-is-it/p0", message: `Unknown player secret ${p0}.` });
    }
    if (!isCharacterId(p1)) {
      problems.push({ severity: "error", code: "who-is-it/p1", message: `Unknown opponent secret ${p1}.` });
    }
    if (p0 === p1) {
      problems.push({
        severity: "error",
        code: "who-is-it/duplicate-secret",
        message: "Both players must get different mystery characters.",
      });
    }
    if (diff !== "easy" && diff !== "normal") {
      problems.push({ severity: "error", code: "who-is-it/diff", message: `Unknown difficulty "${diff}".` });
    }
    if (typeof miss !== "boolean") {
      problems.push({ severity: "error", code: "who-is-it/miss", message: "The 3-miss flag must be a boolean." });
    }
    return problems;
  },
  isSolvable(level) {
    return isCharacterId(level.data.p0) && isCharacterId(level.data.p1) && level.data.p0 !== level.data.p1;
  },
};

describe("who-is-it campaign", () => {
  it("validates 100 handcrafted cases plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(whoIsItCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy case table intact", () => {
    expect(whoIsItCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(whoIsItCampaign.levels[0]?.id).toBe("who-is-it-001");
    expect(whoIsItCampaign.levels[0]?.data).toEqual({ p0: 4, p1: 0, diff: "easy", miss: true });
    expect(whoIsItCampaign.levels[99]?.id).toBe("who-is-it-100");
    expect(whoIsItCampaign.levels[99]?.data).toEqual({ p0: 2, p1: 23, diff: "normal", miss: true });
    for (const level of whoIsItCampaign.levels) {
      expect(isCharacterId(level.data.p0), level.id).toBe(true);
      expect(isCharacterId(level.data.p1), level.id).toBe(true);
      expect(level.data.p0, level.id).not.toBe(level.data.p1);
    }
  });

  it("generates deterministic, fair cases past 100", () => {
    for (const index of [101, 102, 150, 400]) {
      const first = whoIsItCampaign.generate(index);
      const second = whoIsItCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`who-is-it-${index}`);
      expect(first.data.p0).not.toBe(first.data.p1);
      expect(first.data).toEqual(generateEndlessCase(index));
      expect(isCharacterId(first.data.p0)).toBe(true);
      expect(isCharacterId(first.data.p1)).toBe(true);
    }
  });

  it("falls through to the generator after the legacy table", () => {
    expect(levelConfig(1)).toEqual({ p0: 4, p1: 0, diff: "easy", miss: true });
    expect(levelConfig(100)).toEqual({ p0: 2, p1: 23, diff: "normal", miss: true });
    expect(levelConfig(101)).toEqual(generateEndlessCase(101));
    expect(levelConfig(250)).toEqual(generateEndlessCase(250));
  });

  it("escalates difficulty without ever repeating a secret inside a case", () => {
    for (const index of [101, 130, 140, 500, 1000]) {
      const level = generateEndlessCase(index);
      expect(level.p0, `level ${index}`).not.toBe(level.p1);
      expect(level.p0).toBeGreaterThanOrEqual(0);
      expect(level.p0).toBeLessThan(CHARS.length);
      expect(level.p1).toBeGreaterThanOrEqual(0);
      expect(level.p1).toBeLessThan(CHARS.length);
    }
  });
});
