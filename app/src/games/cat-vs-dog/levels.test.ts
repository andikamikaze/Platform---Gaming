import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type DuelLevel, canReachOpponent, levelProblems } from "./logic";
import {
  CAMPAIGN_LEVELS,
  catVsDogCampaign,
  levelConfig,
  makeEndlessLevel,
} from "./levels";

function problemsFor(level: DuelLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "cat-vs-dog/level",
    message,
  }));
}

const validator: LevelValidator<DuelLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => canReachOpponent(level.data),
  // No countSolutions: a ball duel has many winning lines.
};

describe("cat-vs-dog campaign", () => {
  it("validates 100 legacy duel scenarios plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(catVsDogCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy campaign table intact", () => {
    expect(catVsDogCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = catVsDogCampaign.levels[0];
    expect(first?.id).toBe("cat-vs-dog-001");
    expect(first?.data.name).toBe("Halaman Latihan");
    expect(first?.data.target).toEqual({ kind: "win" });
    expect(first?.data.setup.hp).toEqual({ player: 100, bot: 50 });

    const last = catVsDogCampaign.levels[99];
    expect(last?.id).toBe("cat-vs-dog-100");
    expect(last?.data.name).toBe("Raja Arena");
    expect(last?.data.target).toEqual({ kind: "hp", hp: 20 });
    expect(last?.data.arena.wallH).toBe(200);
  });

  it("keeps every static level valid and winnable", () => {
    for (const level of catVsDogCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(canReachOpponent(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = catVsDogCampaign.generate(index);
      const second = catVsDogCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`cat-vs-dog-${index}`);
      expect(first.data.endless).toBe(true);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(canReachOpponent(first.data), first.id).toBe(true);
    }
  });

  it("builds endless scenarios from the same data as the campaign generator", () => {
    expect(makeEndlessLevel(137)).toEqual(levelConfig(137));
    expect(levelConfig(137)).toEqual(catVsDogCampaign.generate(137).data);
    expect(makeEndlessLevel(101)).not.toEqual(makeEndlessLevel(102));
  });

  it("reports malformed level data", () => {
    const broken: DuelLevel = {
      id: 0,
      name: " ",
      arena: { wallH: -5, wallW: 99 },
      wind: { mode: "range", max: 50 },
      setup: { hp: { player: 0, bot: -1 }, first: "player" },
      ai: { errA: -1, errP: -1, thinkMin: 200, thinkMax: 100, ability: true },
      loadout: { char: "cat", ability: true, autoAim: true },
      target: { kind: "turns", turns: 0 },
    };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
    expect(canReachOpponent(broken)).toBe(false);
  });
});
