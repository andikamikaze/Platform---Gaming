import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { canWin } from "./logic";
import {
  CAMPAIGN_LEVELS,
  type DiceRollerLevel,
  FAIRNESS_FIXES,
  LEGACY_LEVELS,
  diceRollerCampaign,
  generateEndlessLevel,
} from "./levels";

function levelProblems(level: DiceRollerLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(level.target) || level.target < 1) {
    push("dice-roller/target", `Target must be a positive integer, got ${level.target}.`);
  }
  if (!Number.isInteger(level.rolls) || level.rolls < 1 || level.rolls > 40) {
    push("dice-roller/rolls", `Roll limit must be an integer 1-40, got ${level.rolls}.`);
  }
  if (!Array.isArray(level.start) || level.start.length !== 2) {
    push("dice-roller/start", "Start must hold one bankroll per seat.");
  } else {
    level.start.forEach((value, seat) => {
      if (!Number.isInteger(value) || value < 0) {
        push("dice-roller/start-value", `Seat ${seat} start ${value} is not a non-negative integer.`);
      }
    });
  }
  if (!Number.isInteger(level.seed) || level.seed < 1) {
    push("dice-roller/seed", `Seed must be a positive integer, got ${level.seed}.`);
  }
  return problems;
}

const validator: LevelValidator<DiceRollerLevel> = {
  validate: (level) => levelProblems(level.data),
  // A scenario is solvable when the best possible count choices win the duel
  // (reach the target first, or finish ahead when both roll limits run out).
  isSolvable: (level) => canWin(level.data),
};

describe("dice-roller campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(diceRollerCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every legacy scenario, with only solver-proven fairness fixes", () => {
    expect(diceRollerCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);

    for (const [position, legacy] of LEGACY_LEVELS.entries()) {
      const level = diceRollerCampaign.levels[position];
      expect(level?.id).toBe(`dice-roller-${String(legacy.id).padStart(3, "0")}`);
      expect(level?.index).toBe(legacy.id);

      const fix = FAIRNESS_FIXES[legacy.id];
      const expectedTarget = fix?.target ?? legacy.target;
      const expectedRolls = fix?.rolls ?? legacy.rolls;
      const expectedStart = fix?.start ?? legacy.start;
      expect(level?.data.target, `level ${legacy.id} target`).toBe(expectedTarget);
      expect(level?.data.rolls, `level ${legacy.id} rolls`).toBe(expectedRolls);
      expect(level?.data.start, `level ${legacy.id} start`).toEqual([expectedStart[0], expectedStart[1]]);
      expect(level?.data.seed, `level ${legacy.id} seed`).toBe(legacy.seed);
      expect(Boolean(level?.data.adjusted), `level ${legacy.id} adjusted`).toBe(Boolean(fix));
    }
  });

  it("makes every static level winnable", () => {
    for (const level of diceRollerCampaign.levels) {
      expect(canWin(level.data), level.id).toBe(true);
    }
  });

  it("keeps a rising difficulty curve across the static campaign", () => {
    expect(diceRollerCampaign.levels[0]?.difficulty).toBe(1);
    expect(diceRollerCampaign.levels[49]?.difficulty).toBe(5);
    expect(diceRollerCampaign.levels[99]?.difficulty).toBe(10);
  });

  it("generates deterministic, winnable levels past 100", () => {
    const indexes = [
      ...Array.from({ length: 200 }, (_, offset) => 101 + offset),
      150,
      500,
      9999,
    ];
    for (const index of indexes) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first, String(index)).toEqual(second);
      expect(canWin(first), String(index)).toBe(true);
      expect(first.target).toBeGreaterThan(0);
      expect(first.rolls).toBeGreaterThanOrEqual(6);
      expect(first.start[0]).toBe(first.start[1]);
    }
    // The campaign generator wraps the same data with a stable envelope.
    const envelope = diceRollerCampaign.generate(101);
    expect(envelope.index).toBe(101);
    expect(envelope.id).toBe("dice-roller-101");
    expect(envelope.data).toEqual(generateEndlessLevel(101));
  });
});
