import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type PongLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, pongCampaign } from "./levels";

function problemsFor(level: PongLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "pong/level",
    message,
  }));
}

const validator: LevelValidator<PongLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a real-time duel has many valid ways to win.
};

describe("pong campaign", () => {
  it(
    "validates 100 legacy levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(pongCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps the legacy campaign table intact", () => {
    expect(pongCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = pongCampaign.levels[0];
    expect(first?.id).toBe("pong-001");
    expect(first?.data.name).toBe("First Serve");
    expect(first?.data.target).toBe(3);
    expect(first?.data.aiSpeed).toBe(145);
    expect(first?.data.obstacles).toEqual([]);

    const gate = pongCampaign.levels[2];
    expect(gate?.data.name).toBe("First Gate");
    expect(gate?.data.obstacles).toHaveLength(2);

    const noPickups = pongCampaign.levels[43];
    expect(noPickups?.data.name).toBe("No Pickups I");
    expect(noPickups?.data.pickups).toEqual([]);
    expect(noPickups?.data.pickupMax).toBe(0);

    const last = pongCampaign.levels[99];
    expect(last?.id).toBe("pong-100");
    expect(last?.data.name).toBe("Champion of Champions");
    expect(last?.data.target).toBe(9);
    expect(last?.data.aiSpeed).toBe(405);
  });

  it("keeps every static level valid, solvable and fair", () => {
    for (const level of pongCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = pongCampaign.generate(index);
      const second = pongCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`pong-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
