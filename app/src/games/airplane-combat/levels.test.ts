import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type LevelPlan, isPlanSolvable, planProblems } from "./logic";
import { CAMPAIGN_LEVELS, MISSIONS, airplaneCombatCampaign, levelConfig, planForLevel } from "./levels";

function problemsFor(plan: LevelPlan): LevelProblem[] {
  return planProblems(plan).map((message) => ({
    severity: "error",
    code: "airplane-combat/level",
    message,
  }));
}

const validator: LevelValidator<LevelPlan> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isPlanSolvable(level.data),
  // No countSolutions: an action mission has many valid ways to win.
};

describe("airplane-combat campaign", () => {
  it("validates 100 legacy missions plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(airplaneCombatCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 60_000);

  it("keeps the legacy mission table intact", () => {
    expect(MISSIONS).toHaveLength(100);
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(MISSIONS[0]).toMatchObject({
      name: "First Sortie",
      theme: 0,
      pace: 1.15,
      speed: 88,
      hp: 100,
      dmg: 100,
      air: "dart*3",
      ground: "",
      boss: "",
    });
    expect(MISSIONS[99]).toMatchObject({ name: "Sky Fortress", theme: 2, speed: 219, boss: "ace+dread" });
    expect(MISSIONS.filter((mission) => mission.boss.includes("ace"))).toHaveLength(11);
    expect(MISSIONS.filter((mission) => mission.boss.includes("dread"))).toHaveLength(10);
    expect(MISSIONS.filter((_, index) => (index + 1) % 5 === 0).every((mission) => mission.boss.length > 0)).toBe(true);
    expect(airplaneCombatCampaign.levels[0]?.id).toBe("airplane-combat-001");
    expect(airplaneCombatCampaign.levels[99]?.id).toBe("airplane-combat-100");
  });

  it("expands mission 1 into the legacy three-dart plan", () => {
    const plan = levelConfig(1);
    expect(plan.mission).toBe("First Sortie");
    expect(plan.air.map((spawn) => spawn.kind)).toEqual(["dart", "dart", "dart"]);
    expect(plan.air[0]?.t).toBe(0.8);
    expect(plan.ground).toEqual([]);
    expect(plan.boss).toBe(false);
    expect(plan.target).toBe(3);
  });

  it("keeps mission 100 with both bosses", () => {
    const plan = levelConfig(100);
    expect(plan.boss).toBe(true);
    expect(plan.bossKind).toBe("dread");
    expect(plan.air.some((spawn) => spawn.kind === "ace")).toBe(true);
    expect(plan.ground.some((spawn) => spawn.kind === "dread")).toBe(true);
  });

  it("generates deterministic missions past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = airplaneCombatCampaign.generate(index);
      const second = airplaneCombatCampaign.generate(index);
      expect(first, `level ${index}`).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`airplane-combat-${index}`);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isPlanSolvable(first.data), first.id).toBe(true);
    }
  });

  it("keeps the every-5th boss and every-10th dread cadence in endless", () => {
    expect(airplaneCombatCampaign.generate(105).data.boss).toBe(true);
    expect(airplaneCombatCampaign.generate(105).data.bossKind).toBe("ace");
    expect(airplaneCombatCampaign.generate(110).data.bossKind).toBe("dread");
    expect(airplaneCombatCampaign.generate(111).data.boss).toBe(false);
  });

  it("reads static and generated missions through planForLevel", () => {
    expect(planForLevel(1).mission).toBe("First Sortie");
    expect(planForLevel(101)).toEqual(airplaneCombatCampaign.generate(101).data);
    expect(planForLevel(0).mission).toBe("First Sortie");
  });

  it("reports malformed mission data", () => {
    const base = levelConfig(1);
    const broken: LevelPlan = {
      ...base,
      theme: 99,
      speed: 900,
      target: 0,
      air: [{ t: 1, kind: "dart" }, { t: 0.5, kind: "dart" }],
    };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
    expect(isPlanSolvable(broken)).toBe(false);
  });
});
