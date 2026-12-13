import { describe, expect, it } from "vitest";
import type { LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type CatsWarsLevel, canPlayLevel, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, catsWarsCampaign, levelConfig } from "./levels";

const validator: LevelValidator<CatsWarsLevel> = {
  validate(level) {
    return levelProblems(level.data).map((message) => ({
      severity: "error" as const,
      code: "level/invalid",
      message,
    }));
  },
  isSolvable(level) {
    return canPlayLevel(level.data);
  },
};

describe("cats-wars campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(catsWarsCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level curve", () => {
    expect(catsWarsCampaign.levels).toHaveLength(100);
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(levelConfig(1).name).toBe("Lembah Pertama");
    expect(levelConfig(50).name).toBe("Bos Kota");
    expect(levelConfig(100).name).toBe("Kucing Terakhir");
    expect(levelConfig(101).endless).toBe(true);
  });

  it("generates endless levels deterministically from the level number", () => {
    expect(levelConfig(101)).toEqual(levelConfig(101));
    expect(levelConfig(160)).toEqual(levelConfig(160));
    expect(levelConfig(160).cats).toBeGreaterThanOrEqual(2);
    expect(levelConfig(101).enemyHp).toBe(160);
    expect(levelConfig(101).targetTurns).toBe(48);
  });

  it("scales the endless generator without leaving the weapon roster", () => {
    for (const index of [101, 120, 150, 200, 400]) {
      const level = levelConfig(index);
      expect(levelProblems(level), `level ${index}`).toEqual([]);
      expect(canPlayLevel(level), `level ${index}`).toBe(true);
    }
  });
});
