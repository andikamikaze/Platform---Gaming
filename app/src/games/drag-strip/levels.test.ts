import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type DragLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, dragStripCampaign } from "./levels";

function problemsFor(level: DragLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "drag-strip/level",
    message,
  }));
}

const validator: LevelValidator<DragLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a drag race has many valid shift lines, not one.
};

describe("drag-strip campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(dragStripCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(dragStripCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(dragStripCampaign.levels[0]?.id).toBe("drag-strip-001");
    expect(dragStripCampaign.levels[0]?.data.name).toBe("Pemanasan");
    expect(dragStripCampaign.levels[0]?.data.track).toBe("city");
    expect(dragStripCampaign.levels[0]?.data.opponent.vehicle).toBe("roadster");
    expect(dragStripCampaign.levels[0]?.data.targetEt).toBe(10.2);
    expect(dragStripCampaign.levels[99]?.id).toBe("drag-strip-100");
    expect(dragStripCampaign.levels[99]?.data.name).toBe("Grand Finale");
    expect(dragStripCampaign.levels[99]?.data.track).toBe("airport");
    expect(dragStripCampaign.levels[99]?.data.targetEt).toBe(9.4);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of dragStripCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = dragStripCampaign.generate(index);
      const second = dragStripCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`drag-strip-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
