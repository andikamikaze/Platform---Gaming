import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type CampaignLevel, isLevelPlayable, levelProblems } from "./logic";
import { CAMPAIGN_TOTAL, miniBattleRoyaleCampaign } from "./levels";

const validator: LevelValidator<CampaignLevel> = {
  validate: (level) =>
    levelProblems(level.data).map((message): LevelProblem => ({
      severity: "error",
      code: "mini-battle-royale/level",
      message,
    })),
  isSolvable: (level) => isLevelPlayable(level.data),
  // No countSolutions: a real-time battle royale has many ways to win.
};

describe("mini-battle-royale campaign", () => {
  it("validates 100 curated match scenarios plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(miniBattleRoyaleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy campaign table intact", () => {
    expect(miniBattleRoyaleCampaign.levels).toHaveLength(CAMPAIGN_TOTAL);
    const first = miniBattleRoyaleCampaign.levels[0];
    expect(first?.id).toBe("mini-battle-royale-001");
    expect(first?.data.name).toBe("Drop Pertama");
    expect(first?.data.place).toBe(10);
    expect(first?.data.kills).toBe(0);
    expect(first?.data.survive).toBe(8);
    expect(first?.data.endless).toBe(false);

    const last = miniBattleRoyaleCampaign.levels[99];
    expect(last?.id).toBe("mini-battle-royale-100");
    expect(last?.data.name).toBe("Battle Royale!");
    expect(last?.data.place).toBe(1);
    expect(last?.data.kills).toBe(9);
    expect(last?.data.survive).toBe(90);
  });

  it("keeps every static level playable", () => {
    for (const level of miniBattleRoyaleCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelPlayable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = miniBattleRoyaleCampaign.generate(index);
      const second = miniBattleRoyaleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`mini-battle-royale-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });
});
