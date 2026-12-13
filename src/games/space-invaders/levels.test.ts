import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type InvaderLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, spaceInvadersCampaign } from "./levels";

function problemsFor(level: InvaderLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "space-invaders/level",
    message,
  }));
}

const validator: LevelValidator<InvaderLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a formation battle has many valid ways to win.
};

describe("space-invaders campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(spaceInvadersCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 60_000);

  it("keeps the legacy campaign table intact", () => {
    expect(spaceInvadersCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = spaceInvadersCampaign.levels[0];
    expect(first?.id).toBe("space-invaders-001");
    expect(first?.data).toMatchObject({
      id: 1,
      name: "Formasi Pertama",
      rows: 3,
      cols: 6,
      pat: "FULL",
      speed: 24,
      descent: 10,
    });

    const last = spaceInvadersCampaign.levels[99];
    expect(last?.id).toBe("space-invaders-100");
    expect(last?.data).toMatchObject({
      id: 100,
      name: "Invader Agung",
      rows: 6,
      cols: 10,
      pat: "INVADER",
      mods: ["chaos", "rush"],
    });
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = spaceInvadersCampaign.generate(index);
      const second = spaceInvadersCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`space-invaders-${index}`);
      expect(first.data.endless).toBe(true);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const base = spaceInvadersCampaign.levels[0]?.data;
    if (!base) throw new Error("missing first level");
    const broken = {
      ...base,
      id: 0,
      name: " ",
      rows: 99,
      cols: 1,
      pat: "NOPE",
      speed: Number.NaN,
      mods: ["nope"],
    } as unknown as InvaderLevelData;
    expect(problemsFor(broken).length).toBeGreaterThan(0);
  });
});
