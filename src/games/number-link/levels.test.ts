import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  type Cell,
  type NumberLinkLevel,
  solvePuzzle,
  validateSolution,
} from "./logic";
import { numberLinkCampaign } from "./levels";

function inRange(cell: Cell, size: number): boolean {
  return (
    Number.isInteger(cell[0]) &&
    Number.isInteger(cell[1]) &&
    cell[0] >= 0 &&
    cell[1] >= 0 &&
    cell[0] < size &&
    cell[1] < size
  );
}

function levelProblems(level: NumberLinkLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const { size, blocked, pairs, solution } = level;

  if (!Number.isInteger(size) || size < 2 || size > 20) push("number-link/size", `Invalid board size ${size}.`);
  if (pairs.length === 0) push("number-link/no-pairs", "A level needs at least one pair.");

  const blockedCells = new Set<string>();
  for (const cell of blocked) {
    if (!inRange(cell, size)) push("number-link/blocked-out-of-bounds", `Blocked cell ${cell.join(",")} leaves the board.`);
    const key = cell.join(",");
    if (blockedCells.has(key)) push("number-link/blocked-duplicate", `Duplicate blocked cell ${key}.`);
    blockedCells.add(key);
  }

  const numbers = new Set<number>();
  const endpoints = new Set<string>();
  for (const pair of pairs) {
    if (!Number.isInteger(pair.number) || pair.number < 1) push("number-link/pair-number", `Invalid pair number ${pair.number}.`);
    if (numbers.has(pair.number)) push("number-link/pair-duplicate", `Duplicate pair number ${pair.number}.`);
    numbers.add(pair.number);
    if (pair.a[0] === pair.b[0] && pair.a[1] === pair.b[1]) push("number-link/pair-same", `Pair ${pair.number} shares one endpoint.`);
    for (const [label, cell] of [
      ["a", pair.a],
      ["b", pair.b],
    ] as const) {
      if (!inRange(cell, size)) push("number-link/endpoint-out-of-bounds", `Pair ${pair.number}.${label} leaves the board.`);
      else if (blockedCells.has(cell.join(","))) push("number-link/endpoint-blocked", `Pair ${pair.number}.${label} sits on a blocked cell.`);
      const key = cell.join(",");
      if (endpoints.has(key)) push("number-link/endpoint-duplicate", `Two pairs share endpoint ${key}.`);
      endpoints.add(key);
    }
  }

  for (const key of Object.keys(solution)) {
    if (!numbers.has(Number(key))) push("number-link/solution-unknown", `Solution for unknown pair ${key}.`);
  }
  const check = validateSolution(level);
  for (const error of check.errors) push("number-link/witness", error);

  return problems;
}

/*
 * Uniqueness is intentionally not counted: Number Link in this game is
 * free-form (paths only have to connect their pair, empty cells may stay
 * unused), so every level admits many valid solutions. The dedicated test
 * below documents an alternative solution for level 1.
 */
const validator: LevelValidator<NumberLinkLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => solvePuzzle(level.data) !== null,
};

describe("number-link campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(numberLinkCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the 100 legacy levels in order", () => {
    expect(numberLinkCampaign.levels).toHaveLength(100);
    expect(numberLinkCampaign.levels[0]?.id).toBe("number-link-001");
    expect(numberLinkCampaign.levels[0]?.data.size).toBe(5);
    expect(numberLinkCampaign.levels[0]?.data.pairs).toHaveLength(2);
    expect(numberLinkCampaign.levels[99]?.id).toBe("number-link-100");
    expect(numberLinkCampaign.levels[99]?.data.size).toBe(9);
    expect(numberLinkCampaign.levels[99]?.data.pairs).toHaveLength(13);
    for (const level of numberLinkCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("solve");
      expect(validateSolution(level.data).ok, level.id).toBe(true);
    }
  });

  it("documents that free-form levels admit more than one solution", () => {
    const level = numberLinkCampaign.levels[0];
    expect(level).toBeDefined();
    if (!level) return;
    const alternative: NumberLinkLevel = {
      ...level.data,
      solution: {
        "1": [
          [0, 0],
          [1, 0],
          [1, 1],
          [1, 2],
          [0, 2],
        ],
        "2": [
          [2, 0],
          [3, 0],
          [4, 0],
          [4, 1],
          [4, 2],
        ],
      },
    };
    expect(validateSolution(alternative).ok).toBe(true);
    expect(alternative.solution).not.toEqual(level.data.solution);
  });

  it(
    "generates deterministic, solvable levels past 100",
    () => {
      for (const index of [101, 102, 150, 240, 500]) {
        const first = numberLinkCampaign.generate(index);
        const second = numberLinkCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.id).toBe(`number-link-${index}`);
        expect(first.data.pairs.length).toBeGreaterThanOrEqual(2);
        expect(validateSolution(first.data).ok, first.id).toBe(true);
        expect(solvePuzzle(first.data), first.id).not.toBeNull();
      }
    },
    120_000,
  );
});
