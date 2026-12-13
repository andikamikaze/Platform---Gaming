import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { clueInRect, countSolutions, solvePuzzle } from "./logic";
import { type ShikakuLevel, shikakuCampaign } from "./levels";

function levelProblems(level: ShikakuLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const { w, h, clues, solution } = level;

  if (!Number.isInteger(w) || w < 2) push("shikaku/width", `Invalid width ${w}.`);
  if (!Number.isInteger(h) || h < 2) push("shikaku/height", `Invalid height ${h}.`);
  if (clues.length === 0) push("shikaku/no-clues", "A level needs at least one clue.");

  const cells = new Set<string>();
  let clueArea = 0;
  for (const clue of clues) {
    if (clue.r < 0 || clue.r >= h || clue.c < 0 || clue.c >= w) {
      push("shikaku/clue-out-of-bounds", `Clue at ${clue.r},${clue.c} leaves the board.`);
    }
    if (!Number.isInteger(clue.n) || clue.n < 1) push("shikaku/clue-number", `Invalid clue ${clue.n}.`);
    const key = `${clue.r},${clue.c}`;
    if (cells.has(key)) push("shikaku/clue-duplicate", `Two clues share cell ${key}.`);
    cells.add(key);
    clueArea += clue.n;
  }
  if (clueArea !== w * h) push("shikaku/clue-area", `Clue areas sum to ${clueArea}, expected ${w * h}.`);

  const grid = Array.from({ length: h }, () => Array<number>(w).fill(0));
  for (const rect of solution) {
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > w || rect.y + rect.h > h) {
      push("shikaku/solution-out-of-bounds", `Solution box ${rect.x},${rect.y} leaves the board.`);
      continue;
    }
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        const row = grid[y];
        if (row && row[x] !== 0) push("shikaku/solution-overlap", `Solution overlaps at ${y},${x}.`);
        if (row) row[x] = 1;
      }
    }
    const inside = clues.filter((clue) => clueInRect(clue, rect));
    if (inside.length !== 1) {
      push("shikaku/solution-clues", `Solution box holds ${inside.length} clues, expected 1.`);
    } else if (inside[0]?.n !== rect.w * rect.h) {
      push("shikaku/solution-area", `Solution box area ${rect.w * rect.h} does not match clue ${inside[0]?.n}.`);
    }
  }
  if (grid.some((row) => row.some((value) => value === 0))) {
    push("shikaku/solution-coverage", "Solution does not cover the whole board.");
  }

  return problems;
}

const validator: LevelValidator<ShikakuLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => solvePuzzle(level.data.w, level.data.h, level.data.clues) !== null,
  countSolutions: (level, limit) => countSolutions(level.data.w, level.data.h, level.data.clues, limit),
};

describe("shikaku campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(shikakuCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps all 100 legacy levels intact", () => {
    expect(shikakuCampaign.levels).toHaveLength(100);
    expect(shikakuCampaign.levels[0]?.id).toBe("shikaku-001");
    expect(shikakuCampaign.levels[0]?.data.w).toBe(5);
    expect(shikakuCampaign.levels[0]?.data.h).toBe(5);
    expect(shikakuCampaign.levels[0]?.data.clues).toHaveLength(9);
    expect(shikakuCampaign.levels[99]?.id).toBe("shikaku-100");
    expect(shikakuCampaign.levels[99]?.data.w).toBe(10);
    expect(shikakuCampaign.levels[99]?.data.h).toBe(10);
    for (const level of shikakuCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("solve");
    }
  });

  it("has exactly one solution for every static level", () => {
    for (const level of shikakuCampaign.levels) {
      expect(
        countSolutions(level.data.w, level.data.h, level.data.clues, 2),
        level.id,
      ).toBe(1);
    }
  });

  it(
    "generates deterministic, solvable and unique levels past 100",
    () => {
      for (const index of [101, 102, 105, 150, 500]) {
        const first = shikakuCampaign.generate(index);
        const second = shikakuCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.id).toBe(`shikaku-${index}`);
        expect(solvePuzzle(first.data.w, first.data.h, first.data.clues), first.id).not.toBeNull();
        expect(countSolutions(first.data.w, first.data.h, first.data.clues, 2), first.id).toBe(1);
      }
    },
    120_000,
  );
});
