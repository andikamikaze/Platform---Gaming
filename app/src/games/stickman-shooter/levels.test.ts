import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type StickmanShooterLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, stickmanShooterCampaign } from "./levels";

function problemsFor(level: StickmanShooterLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "stickman-shooter/level",
    message,
  }));
}

const validator: LevelValidator<StickmanShooterLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a realtime duel has many ways to win a round.
};

describe("stickman-shooter campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(stickmanShooterCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy campaign table intact", () => {
    expect(stickmanShooterCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = stickmanShooterCampaign.levels[0];
    expect(first?.id).toBe("stickman-shooter-001");
    expect(first?.data.name).toBe("Duel Pembuka");
    expect(first?.data.target).toEqual({ wins: 1, time: 60 });
    expect(first?.data.enemy.err).toBe(0.3);
    expect(first?.data.playerHp).toBe(100);
    expect(first?.data.mods).toEqual([]);
    expect(first?.data.arena.crates).toHaveLength(1);

    const last = stickmanShooterCampaign.levels[99];
    expect(last?.id).toBe("stickman-shooter-100");
    expect(last?.data.name).toBe("Sang Juara 100");
    expect(last?.data.target).toEqual({ wins: 3, time: 40 });
    expect(last?.data.playerHp).toBe(80);
    expect(last?.data.mods).toEqual(["botFirst", "toughCrates", "noInitiative"]);
    expect(last?.data.arena.crates).toHaveLength(7);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of stickmanShooterCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 105, 110, 150, 500]) {
      const first = stickmanShooterCampaign.generate(index);
      const second = stickmanShooterCampaign.generate(index);
      expect(first, `level ${index}`).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`stickman-shooter-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const base = stickmanShooterCampaign.levels[0]?.data;
    if (!base) throw new Error("missing first level");
    const broken: StickmanShooterLevel = {
      ...base,
      id: 0,
      name: " ",
      arena: { seed: -1, crates: [{ x: 0, w: 5, h: 200, hp: 0, max: -1 }] },
      enemy: { err: 9, cd: 0, spd: 0, dodge: 9, react: 9 },
      target: { wins: 9, time: 1 },
      playerHp: 0,
      mods: ["nope"] as unknown as StickmanShooterLevel["mods"],
    };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });
});
