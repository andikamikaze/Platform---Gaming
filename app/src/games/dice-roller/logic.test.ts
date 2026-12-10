import { describe, expect, it } from "vitest";
import {
  MAX_DICE,
  applyCheat,
  applyRoll,
  botCountFor,
  canWin,
  countOdds,
  createMatch,
  createSeededRandom,
  expectedTotal,
  firstSeatFor,
  rollDice,
  rollFor,
  scoreRoll,
  type DuelSetup,
} from "./logic";

const LEVEL: DuelSetup = { target: 120, rolls: 8, start: [0, 0], seed: 1234 };

describe("dice-roller scoring", () => {
  it("sums the pips of a plain roll", () => {
    expect(scoreRoll([2, 3, 4])).toEqual({ sum: 9, bonus: 0, total: 9, bonusName: "" });
    expect(scoreRoll([])).toEqual({ sum: 0, bonus: 0, total: 0, bonusName: "" });
  });

  it("awards 50 x N for N of a kind", () => {
    expect(scoreRoll([4, 4])).toMatchObject({ sum: 8, bonus: 100, total: 108, bonusName: "2 of a kind" });
    expect(scoreRoll([6, 6, 6])).toMatchObject({ sum: 18, bonus: 150, total: 168, bonusName: "3 of a kind" });
    expect(scoreRoll([2, 2, 2, 2, 2, 2])).toMatchObject({
      sum: 12,
      bonus: 300,
      total: 312,
      bonusName: "6 of a kind",
    });
  });

  it("awards 40 for a straight starting at 1", () => {
    expect(scoreRoll([1, 2, 3, 4, 5])).toMatchObject({ sum: 15, bonus: 40, total: 55, bonusName: "straight 1-5" });
    expect(scoreRoll([3, 1, 2])).toMatchObject({ bonus: 40, bonusName: "straight 1-3" });
  });

  it("awards 30 for three pairs", () => {
    expect(scoreRoll([1, 1, 2, 2, 3, 3])).toMatchObject({ sum: 12, bonus: 30, total: 42, bonusName: "three pairs" });
    expect(scoreRoll([5, 5, 5, 5, 2, 2])).toMatchObject({ bonus: 30, bonusName: "three pairs" });
  });

  it("only awards one bonus", () => {
    // A pair is not a bonus, and 1-2 alone is a straight, not a pair.
    expect(scoreRoll([1, 1, 2]).bonus).toBe(0);
    expect(scoreRoll([1, 2]).bonus).toBe(40);
  });
});

describe("dice-roller determinism", () => {
  it("reproduces a seeded sequence exactly", () => {
    const first = createSeededRandom(99);
    const second = createSeededRandom(99);
    const a = [first(), first(), first()];
    const b = [second(), second(), second()];
    expect(a).toEqual(b);
    expect(a).not.toEqual([createSeededRandom(100)(), 0, 0]);
  });

  it("keeps dice reproducible per level, roll, seat and count", () => {
    const dice = rollFor(1234, 3, 0, 5);
    expect(dice).toEqual(rollFor(1234, 3, 0, 5));
    expect(dice).toHaveLength(5);
    for (const value of dice) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
    }
    // A different count or seat draws different dice.
    expect(rollFor(1234, 3, 0, 5)).not.toEqual(rollFor(1234, 3, 0, 6));
    expect(rollFor(1234, 3, 0, 5)).not.toEqual(rollFor(1234, 3, 1, 5));
  });

  it("clamps the dice count and keeps faces in range", () => {
    expect(rollDice(0, createSeededRandom(1))).toEqual([]);
    expect(rollDice(99, createSeededRandom(1))).toHaveLength(MAX_DICE);
    for (const value of rollDice(6, createSeededRandom(7))) {
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
    }
  });

  it("derives the bot count and the opening seat from the seed", () => {
    for (let rollId = 0; rollId < 20; rollId += 1) {
      const count = botCountFor(1234, rollId);
      expect([5, 6]).toContain(count);
      expect(botCountFor(1234, rollId)).toBe(count);
    }
    const first = firstSeatFor(1234);
    expect([0, 1]).toContain(first);
    expect(firstSeatFor(1234)).toBe(first);
  });
});

describe("dice-roller match", () => {
  it("starts from the level setup", () => {
    const state = createMatch({ ...LEVEL, start: [10, 20] }, 3, 0);
    expect(state.scores).toEqual([10, 20]);
    expect(state.left).toEqual([8, 8]);
    expect(state.counts).toEqual([5, 5]);
    expect(state.turn).toBe(0);
    expect(state.phase).toBe("play");
    expect(state.winner).toBeNull();
    expect(state.last).toBeNull();
  });

  it("applies a roll, spends it and alternates the turn", () => {
    const state = createMatch(LEVEL, 1, 0);
    const next = applyRoll(state, 0);
    expect(next).not.toBeNull();
    if (!next) return;
    expect(next.scores[0]).toBe(next.last?.total);
    expect(next.left).toEqual([7, 8]);
    expect(next.rollId).toBe(1);
    expect(next.turn).toBe(1);
    // Original state is untouched.
    expect(state.scores[0]).toBe(0);
    expect(state.rollId).toBe(0);
  });

  it("rejects rolls from the wrong seat", () => {
    expect(applyRoll(createMatch(LEVEL, 1, 0), 1)).toBeNull();
  });

  it("ends the match when the target is reached", () => {
    const state = createMatch({ ...LEVEL, target: 1 }, 1, 0);
    const next = applyRoll(state, 0);
    expect(next?.phase).toBe("over");
    expect(next?.winner).toBe(0);
  });

  it("ends after both roll limits and compares scores", () => {
    const state = createMatch({ ...LEVEL, rolls: 1, target: 9999 }, 1, 0);
    const afterPlayer = applyRoll(state, 0);
    expect(afterPlayer?.phase).toBe("play");
    if (!afterPlayer) return;
    const afterBot = applyRoll(afterPlayer, 1);
    expect(afterBot?.phase).toBe("over");
    expect(afterBot?.winner).not.toBeNull();
  });

  it("applies the cheats", () => {
    const base = createMatch({ ...LEVEL, target: 9999 }, 1, 0);
    const points = applyCheat(base, "points");
    expect(points?.scores[0]).toBe(25);
    const rolls = applyCheat(base, "rolls");
    expect(rolls?.left[0]).toBe(11);
    const skip = applyCheat(base, "skip");
    expect(skip?.skipBot).toBe(true);
    if (!skip) return;
    const afterRoll = applyRoll(skip, 0);
    // The bot turn was skipped, so the player rolls again.
    expect(afterRoll?.turn).toBe(0);
    expect(afterRoll?.skipBot).toBe(false);
  });

  it("makes the lucky cheat roll one face and consume it", () => {
    const base = createMatch({ ...LEVEL, target: 9999 }, 1, 0);
    const lucky = applyCheat(base, "lucky");
    expect(lucky?.lucky).toBe(true);
    if (!lucky) return;
    const rolled = applyRoll(lucky, 0);
    const dice = rolled?.last?.dice ?? [];
    expect(dice.length).toBeGreaterThan(1);
    expect(new Set(dice).size).toBe(1);
    expect(rolled?.lucky).toBe(false);
  });

  it("cannot cheat after the match is over", () => {
    const over = { ...createMatch(LEVEL, 1, 0), phase: "over" as const, winner: 0 as const };
    expect(applyCheat(over, "points")).toBeNull();
  });
});

describe("dice-roller campaign solver", () => {
  it("wins a trivial scenario and loses an impossible one", () => {
    expect(canWin({ target: 20, rolls: 10, start: [0, 0], seed: 5 }, 0)).toBe(true);
    expect(canWin({ target: 1000, rolls: 1, start: [0, 400], seed: 5 }, 0)).toBe(false);
  });

  it("scores the dice-count odds", () => {
    expect(expectedTotal(1)).toBeCloseTo(3.5, 6);
    const odds = countOdds();
    expect(odds).toHaveLength(6);
    // Legacy scoring pays 100 for any pair, so two dice beat six on average.
    expect(odds[0]?.count).toBe(2);
    for (let index = 1; index < odds.length; index += 1) {
      expect(odds[index - 1]?.expected ?? 0).toBeGreaterThanOrEqual(odds[index]?.expected ?? 0);
    }
  });
});
