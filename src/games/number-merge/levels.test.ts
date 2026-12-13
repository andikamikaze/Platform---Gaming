import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { COLS, ROWS, solveLevel } from "./logic";
import { type NumberMergeLevel, numberMergeCampaign } from "./levels";

const validator = createPuzzleValidator<NumberMergeLevel>({
  solve: (level) => solveLevel(level.data),
});

describe("number-merge campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(numberMergeCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps 100 static levels and the merge objective", () => {
    expect(numberMergeCampaign.levels).toHaveLength(100);
    for (const level of numberMergeCampaign.levels) {
      const objective = level.data.objective;
      expect(objective.type).toBe("merge");
      expect(objective.type === "merge" ? objective.target : null).toBe(level.data.target);
    }
  });

  it("keeps the legacy 5x8 boards and power-of-two queues", () => {
    for (const level of numberMergeCampaign.levels) {
      expect(level.data.columns, level.id).toHaveLength(COLS);
      for (const column of level.data.columns) expect(column, level.id).toHaveLength(ROWS);
      for (const value of level.data.queue) {
        expect(value, level.id).toBeGreaterThanOrEqual(2);
        expect(value & (value - 1), level.id).toBe(0);
      }
      expect(level.data.target, level.id).toBeGreaterThanOrEqual(128);
    }
  });

  it("generates 101+ levels with a witness solution", () => {
    const generated = numberMergeCampaign.generate(101);
    expect(generated.index).toBe(101);
    expect(generated.data.witness?.length ?? 0).toBeGreaterThan(0);
    expect(generated.data.target).toBeGreaterThanOrEqual(128);
    expect(solveLevel(generated.data)).toBe(true);
  });
});
