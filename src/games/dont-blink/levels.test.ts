import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CHANGE_KINDS, FIND_MS, isSolvable, isValidCell, makeRound } from "./logic";
import { type DontBlinkLevel, dontBlinkCampaign, generateLevel } from "./levels";

function roundOf(level: DontBlinkLevel) {
  return makeRound(level);
}

function levelProblems(level: DontBlinkLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(level.n) || level.n < 2 || level.n > 8) {
    push("dont-blink/grid", "Grid size must be an integer between 2 and 8.");
  }
  if (!CHANGE_KINDS.includes(level.kind)) {
    push("dont-blink/kind", `Unknown change kind "${level.kind}".`);
  }
  if (!Number.isInteger(level.watchMs) || level.watchMs <= 0) {
    push("dont-blink/watch", "Watch time must be a positive integer.");
  }
  if (level.findMs !== FIND_MS) {
    push("dont-blink/find", "Find time must match the legacy 15 seconds.");
  }
  if (!Number.isInteger(level.seed) || level.seed < 0) {
    push("dont-blink/seed", "Seed must be a non-negative integer.");
  }
  if (level.limits?.timeSeconds !== level.findMs / 1000) {
    push("dont-blink/limit", "Time limit must match the find phase.");
  }

  const round = roundOf(level);
  if (round.cells.length !== level.n * level.n) {
    push("dont-blink/cells", "Round must fill the whole grid.");
  }
  for (const [index, cell] of round.cells.entries()) {
    if (!isValidCell(cell)) push("dont-blink/cell", `Cell ${index} has unknown art.`);
  }
  if (!isSolvable(round)) {
    push("dont-blink/unsolvable", "Round must have exactly one visible change at the target.");
  }
  return problems;
}

const shared = createPuzzleValidator<DontBlinkLevel>({
  solve: (level) => isSolvable(roundOf(level.data)),
  // Exactly one cell differs from the watched grid, so the answer is unique.
  countSolutions: (level) => (isSolvable(roundOf(level.data)) ? 1 : 0),
});

const validator: LevelValidator<DontBlinkLevel> = {
  validate: async (level) => [...(await shared.validate(level)), ...levelProblems(level.data)],
  isSolvable: (level) => isSolvable(roundOf(level.data)),
  countSolutions: (level) => (isSolvable(roundOf(level.data)) ? 1 : 0),
};

describe("dont-blink campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(dontBlinkCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in order", () => {
    expect(dontBlinkCampaign.levels).toHaveLength(100);
    expect(dontBlinkCampaign.levels[0]?.id).toBe("dont-blink-001");
    expect(dontBlinkCampaign.levels[0]?.data).toMatchObject({
      n: 2,
      kind: "color",
      watchMs: 4500,
      seed: 1001,
    });
    expect(dontBlinkCampaign.levels[99]?.id).toBe("dont-blink-100");
    expect(dontBlinkCampaign.levels[99]?.data).toMatchObject({
      n: 6,
      kind: "color",
      watchMs: 1500,
      seed: 1100,
    });
    for (const level of dontBlinkCampaign.levels) {
      expect(level.data.limits?.timeSeconds, level.id).toBe(15);
      expect(level.data.objective.type, level.id).toBe("clear");
      expect(level.data.findMs, level.id).toBe(FIND_MS);
    }
  });

  it("keeps the legacy difficulty curve and picture mix", () => {
    const sizes = new Map<number, number>();
    const kinds = new Set<string>();
    for (const level of dontBlinkCampaign.levels) {
      sizes.set(level.data.n, (sizes.get(level.data.n) ?? 0) + 1);
      kinds.add(level.data.kind);
    }
    expect(sizes.get(2)).toBe(5);
    expect(sizes.get(3)).toBe(15);
    expect(sizes.get(4)).toBe(25);
    expect(sizes.get(5)).toBe(30);
    expect(sizes.get(6)).toBe(25);
    expect(kinds).toEqual(new Set(CHANGE_KINDS));
    expect(dontBlinkCampaign.levels[0]?.data.watchMs).toBe(4500);
    expect(dontBlinkCampaign.levels[99]?.data.watchMs).toBe(1500);
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 500, 9999]) {
      const first = dontBlinkCampaign.generate(index);
      const second = dontBlinkCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`dont-blink-${index}`);
      expect(isSolvable(roundOf(first.data)), first.id).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });

  it("matches the legacy endless specs", () => {
    expect(generateLevel(101)).toMatchObject({ n: 5, kind: "color", watchMs: 1700, seed: 2654686706 });
    expect(generateLevel(102)).toMatchObject({ n: 6, kind: "size", watchMs: 1670, seed: 2654677635 });
    expect(generateLevel(150)).toMatchObject({ n: 6, kind: "shape", watchMs: 1430, seed: 2653247923 });
    expect(generateLevel(500)).toMatchObject({ n: 5, kind: "color", watchMs: 1220, seed: 2651526005 });
    expect(generateLevel(120).watchMs).toBe(1130);
    expect(generateLevel(121).watchMs).toBe(1700);
  });
});
