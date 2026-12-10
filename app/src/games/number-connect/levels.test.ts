import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { SIZE, hasAnyMove, isSolvable, maxOf, replayWitness } from "./logic";
import { type NumberConnectLevel, numberConnectCampaign } from "./levels";

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value >= 2 && (value & (value - 1)) === 0;
}

function levelProblems(level: NumberConnectLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const { grid, target, witness } = level;

  if (!Array.isArray(grid) || grid.length !== SIZE) {
    push("number-connect/rows", `Board must have ${SIZE} rows.`);
  } else {
    for (const [r, row] of grid.entries()) {
      if (!Array.isArray(row) || row.length !== SIZE) {
        push("number-connect/cols", `Row ${r} must have ${SIZE} cells.`);
        continue;
      }
      for (const [c, value] of row.entries()) {
        if (!isPowerOfTwo(value)) push("number-connect/value", `Cell ${r},${c} is not a power of two >= 2.`);
      }
    }
  }

  if (!isPowerOfTwo(target)) push("number-connect/target", `Target ${target} is not a power of two >= 2.`);
  if (level.objective.type !== "merge" || level.objective.target !== target) {
    push("number-connect/objective", "Objective must be merge with the level target.");
  }
  if (Array.isArray(grid) && grid.length === SIZE) {
    if (!hasAnyMove(grid)) push("number-connect/no-move", "Board has no adjacent equal pair.");
    if (maxOf(grid) >= target) push("number-connect/already-won", "Board already reaches the target.");
  }
  if (witness) {
    if (!replayWitness(grid, target, witness)) {
      push("number-connect/witness", "Witness contains an invalid chain or does not reach the target.");
    }
  }

  return problems;
}

const validator: LevelValidator<NumberConnectLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) =>
    replayWitness(level.data.grid, level.data.target, level.data.witness) ||
    isSolvable(level.data.grid, level.data.target, 1, { rollouts: 60, cap: 500 }),
};

describe("number-connect campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(numberConnectCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps all 100 legacy levels intact", () => {
    expect(numberConnectCampaign.levels).toHaveLength(100);
    expect(numberConnectCampaign.levels[0]?.id).toBe("number-connect-001");
    expect(numberConnectCampaign.levels[0]?.data.target).toBe(64);
    expect(numberConnectCampaign.levels[0]?.data.grid[0]?.[0]).toBe(2);
    expect(numberConnectCampaign.levels[99]?.id).toBe("number-connect-100");
    expect(numberConnectCampaign.levels[99]?.data.target).toBe(1024);
    for (const level of numberConnectCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("merge");
      expect(level.data.grid, level.id).toHaveLength(SIZE);
      for (const row of level.data.grid) expect(row, level.id).toHaveLength(SIZE);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 105, 150, 151, 221, 500]) {
      const first = numberConnectCampaign.generate(index);
      const second = numberConnectCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`number-connect-${index}`);
      expect(first.data.witness, first.id).toBeDefined();
      expect(replayWitness(first.data.grid, first.data.target, first.data.witness), first.id).toBe(true);
    }
  }, 120_000);
});
