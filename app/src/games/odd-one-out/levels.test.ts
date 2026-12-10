import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { ATTRS, isSolvable, type OddRound } from "./logic";
import {
  generateLevel,
  oddOneOutCampaign,
  type OddOneOutLevel,
} from "./levels";

const SHAPES = new Set(["fish", "flower", "bug", "star", "rocket"]);

function roundOf(level: OddOneOutLevel): OddRound {
  return {
    base: level.items[0]?.shape ?? "fish",
    attr: level.attr,
    items: level.items,
    oddIdx: level.oddIndex,
  };
}

function levelProblems(level: OddOneOutLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(level.timerMs) || level.timerMs <= 0) {
    push("odd/timer", "Timer must be a positive integer.");
  }
  if (level.limits?.timeSeconds !== level.timerMs / 1000) {
    push("odd/limit", "Time limit must match the timer.");
  }
  if (!ATTRS.includes(level.attr)) {
    push("odd/attr", `Unknown attribute "${level.attr}".`);
  }
  if (level.items.length !== 4 && level.items.length !== 6) {
    push("odd/cells", "Rounds need 4 or 6 pictures.");
  }
  if (!Number.isInteger(level.oddIndex) || level.oddIndex < 0 || level.oddIndex >= level.items.length) {
    push("odd/odd-index", "Odd index is out of range.");
  }
  for (const [index, item] of level.items.entries()) {
    if (!SHAPES.has(item.shape)) push("odd/shape", `Picture ${index} has an unknown shape.`);
    if (!/^#[0-9a-f]{6}$/i.test(item.color)) push("odd/color", `Picture ${index} has an invalid color.`);
    if (!(item.size > 0 && item.size <= 1)) push("odd/size", `Picture ${index} has an invalid size.`);
    if (typeof item.flip !== "boolean") push("odd/flip", `Picture ${index} has an invalid flip.`);
    if (!Number.isFinite(item.rot)) push("odd/rot", `Picture ${index} has an invalid tilt.`);
    if (item.detail !== 0 && item.detail !== 1) push("odd/detail", `Picture ${index} has an invalid detail.`);
  }
  if (!isSolvable(roundOf(level))) {
    push("odd/unsolvable", "Round must have exactly one odd picture.");
  }
  return problems;
}

const shared = createPuzzleValidator<OddOneOutLevel>({
  solve: (level) => isSolvable(roundOf(level.data)),
  // Exactly one picture differs, so a solvable round has exactly one answer.
  countSolutions: (level) => (isSolvable(roundOf(level.data)) ? 1 : 0),
});

const validator: LevelValidator<OddOneOutLevel> = {
  validate: async (level) => [...(await shared.validate(level)), ...levelProblems(level.data)],
  isSolvable: (level) => isSolvable(roundOf(level.data)),
  countSolutions: (level) => (isSolvable(roundOf(level.data)) ? 1 : 0),
};

describe("odd-one-out campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(oddOneOutCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in order", () => {
    expect(oddOneOutCampaign.levels).toHaveLength(100);
    expect(oddOneOutCampaign.levels[0]?.id).toBe("odd-one-out-001");
    expect(oddOneOutCampaign.levels[0]?.data.timerMs).toBe(20000);
    expect(oddOneOutCampaign.levels[0]?.data.items).toHaveLength(4);
    expect(oddOneOutCampaign.levels[0]?.data.oddIndex).toBe(0);
    expect(oddOneOutCampaign.levels[99]?.id).toBe("odd-one-out-100");
    expect(oddOneOutCampaign.levels[99]?.data.timerMs).toBe(8000);
    expect(oddOneOutCampaign.levels[99]?.data.items).toHaveLength(6);
  });

  it("keeps the legacy difficulty curve and picture mix", () => {
    let previous = Number.POSITIVE_INFINITY;
    let four = 0;
    let six = 0;
    const attrs = new Set<string>();
    for (const level of oddOneOutCampaign.levels) {
      expect(level.data.timerMs).toBeLessThanOrEqual(previous);
      previous = level.data.timerMs;
      if (level.data.items.length === 4) four += 1;
      if (level.data.items.length === 6) six += 1;
      attrs.add(level.data.attr);
    }
    expect(four).toBe(30);
    expect(six).toBe(70);
    expect(attrs.size).toBe(ATTRS.length);
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 500, 1000]) {
      const first = oddOneOutCampaign.generate(index);
      const second = oddOneOutCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`odd-one-out-${index}`);
      expect(first.data.items).toHaveLength(6);
      expect(isSolvable(roundOf(first.data)), first.id).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });

  it("tightens the endless timer every 25 levels down to 7 seconds", () => {
    expect(generateLevel(101).timerMs).toBe(11000);
    expect(generateLevel(126).timerMs).toBe(10500);
    expect(generateLevel(201).timerMs).toBe(9000);
    expect(generateLevel(1001).timerMs).toBe(7000);
    expect(generateLevel(5000).timerMs).toBe(7000);
  });
});
