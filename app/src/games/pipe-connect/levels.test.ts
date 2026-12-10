import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { SIZE, canOrient, cellAt, hasSolution, isSolutionReachable, isSolved } from "./logic";
import { type PipeLevel, pipeConnectCampaign } from "./levels";

function boardProblems(level: PipeLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const error = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  const { grid, sol, src, dst } = level;
  if (!Array.isArray(grid) || grid.length !== SIZE || grid.some((row) => row.length !== SIZE)) {
    error("pipe/grid-shape", `Grid must be ${SIZE}x${SIZE}.`);
  }
  if (!Array.isArray(sol) || sol.length !== SIZE || sol.some((row) => row.length !== SIZE)) {
    error("pipe/sol-shape", `Solution must be ${SIZE}x${SIZE}.`);
  }
  if (problems.length > 0) return problems;

  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const value = cellAt(grid, row, col);
      if (!Number.isInteger(value) || value < -1 || value > 15) {
        error("pipe/cell", `Grid cell ${row},${col} has invalid value ${value}.`);
      }
      const target = cellAt(sol, row, col);
      if (!Number.isInteger(target) || target < 0 || target > 15) {
        error("pipe/sol-cell", `Solution cell ${row},${col} has invalid value ${target}.`);
      }
    }
  }

  const inRange = (point: readonly [number, number]): boolean =>
    Number.isInteger(point[0]) && Number.isInteger(point[1]) && point[0] >= 0 && point[0] < SIZE && point[1] >= 0 && point[1] < SIZE;
  if (!inRange(src)) error("pipe/src", "START is outside the board.");
  if (!inRange(dst)) error("pipe/dst", "FINISH is outside the board.");
  if (inRange(src) && inRange(dst) && src[0] === dst[0] && src[1] === dst[1]) {
    error("pipe/ends", "START and FINISH must differ.");
  }
  if (!inRange(src) || !inRange(dst)) return problems;

  if (cellAt(grid, src[0], src[1]) <= 0) error("pipe/src-blocked", "START sits on an empty or waste cell.");
  if (cellAt(grid, dst[0], dst[1]) <= 0) error("pipe/dst-blocked", "FINISH sits on an empty or waste cell.");

  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const target = cellAt(sol, row, col);
      if (target <= 0) continue;
      const mask = cellAt(grid, row, col);
      if (mask <= 0) {
        error("pipe/path-blocked", `Solution path runs through blocked cell ${row},${col}.`);
        continue;
      }
      const isEnd = (row === src[0] && col === src[1]) || (row === dst[0] && col === dst[1]);
      if (isEnd ? mask !== target : !canOrient(mask, target)) {
        error("pipe/path-orientation", `Cell ${row},${col} cannot rotate to its solution mask.`);
      }
    }
  }

  if (!isSolutionReachable(level)) error("pipe/solution", "Stored solution does not connect START to FINISH.");
  return problems;
}

const validator: LevelValidator<PipeLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...boardProblems(level.data)],
  isSolvable: (level) => !isSolved(level.data) && hasSolution(level.data),
};

describe("pipe-connect campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(pipeConnectCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it(
    "keeps all 100 legacy levels solvable and unsolved",
    () => {
      expect(pipeConnectCampaign.levels).toHaveLength(100);
      for (const level of pipeConnectCampaign.levels) {
        expect(isSolved(level.data), level.id).toBe(false);
        expect(hasSolution(level.data), level.id).toBe(true);
        expect(isSolutionReachable(level.data), level.id).toBe(true);
      }
    },
    120_000,
  );

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 150, 240]) {
      const first = pipeConnectCampaign.generate(index);
      const second = pipeConnectCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(isSolved(first.data), first.id).toBe(false);
      expect(hasSolution(first.data), first.id).toBe(true);
      expect(isSolutionReachable(first.data), first.id).toBe(true);
    }
  });
});
