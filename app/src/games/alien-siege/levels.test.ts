import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type AlienSiegeLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, alienSiegeCampaign } from "./levels";

function problemsFor(level: AlienSiegeLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "alien-siege/level",
    message,
  }));
}

const validator: LevelValidator<AlienSiegeLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: an RTS battle has many valid ways to win.
};

describe("alien-siege campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(alienSiegeCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(alienSiegeCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = alienSiegeCampaign.levels[0];
    expect(first?.id).toBe("alien-siege-001");
    expect(first?.data.name).toBe("Perimeter Drill");
    expect(first?.data.seed).toBe(108230);
    expect(first?.data.tot).toBe(4);
    expect(first?.data.waves).toEqual(["ground", "ground", "swarm", "ground"]);

    const last = alienSiegeCampaign.levels[99];
    expect(last?.id).toBe("alien-siege-100");
    expect(last?.data.name).toBe("Apex Hunt 2");
    expect(last?.data.seed).toBe(892243);
    expect(last?.data.tot).toBe(15);
    expect(last?.data.boss).toBe("ho");
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = alienSiegeCampaign.generate(index);
      const second = alienSiegeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`alien-siege-${index}`);
      expect(first.data.endless).toBe(true);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const base = alienSiegeCampaign.levels[0]!.data;
    const broken = {
      ...base,
      id: 0,
      name: " ",
      mission: "nope",
      diff: "insane",
      tot: 0,
      waves: [],
    } as unknown as AlienSiegeLevel;
    expect(problemsFor(broken).length).toBeGreaterThan(0);
  });
});
