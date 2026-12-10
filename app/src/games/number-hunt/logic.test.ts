import { describe, expect, it } from "vitest";
import {
  type HuntLevelData,
  applyQuickNarrow,
  generateEndlessLevel,
  guess,
  hintOf,
  isLevelSolvable,
  minGuesses,
  narrow,
  newGame,
  rng,
  suggestGuess,
} from "./logic";
import { numberHuntCampaign } from "./levels";

const LEVEL: HuntLevelData = { min: 1, max: 15, attempts: 6, secret: 9 };

describe("number-hunt rules", () => {
  it("keeps the legacy hint and range narrowing", () => {
    expect(hintOf(50, 40)).toBe("higher");
    expect(hintOf(50, 60)).toBe("lower");
    expect(hintOf(50, 50)).toBe("correct");
    expect(narrow([1, 100], 40, "higher")).toEqual([41, 100]);
    expect(narrow([1, 100], 60, "lower")).toEqual([1, 59]);
    expect(narrow([1, 100], 60, "correct")).toEqual([1, 100]);
  });

  it("starts a level with the full range and no history", () => {
    const state = newGame(LEVEL);
    expect(state.range).toEqual([1, 15]);
    expect(state.tries).toBe(0);
    expect(state.history).toEqual([]);
    expect(state.secret).toBe(9);
  });

  it("rejects out-of-range and non-integer guesses without spending a try", () => {
    const state = newGame(LEVEL);
    for (const bad of [0, 16, 3.5, Number.NaN]) {
      const result = guess(state, bad);
      expect(result.ev).toBe("bad");
      expect(result.state).toBe(state);
      expect(state.tries).toBe(0);
    }
  });

  it("records higher/lower history and narrows the range", () => {
    const level: HuntLevelData = { min: 1, max: 100, attempts: 7, secret: 42 };
    const state = newGame(level);
    let result = guess(state, 50);
    expect(result.ev).toBe("lower");
    expect(result.state.range).toEqual([1, 49]);
    expect(result.state.history).toEqual([{ n: 50, hint: "lower" }]);
    expect(result.state.tries).toBe(1);

    result = guess(result.state, 25);
    expect(result.ev).toBe("higher");
    expect(result.state.range).toEqual([26, 49]);
    expect(result.state.history).toEqual([
      { n: 50, hint: "lower" },
      { n: 25, hint: "higher" },
    ]);
  });

  it("wins on the secret and reports the last try as out", () => {
    const level: HuntLevelData = { min: 1, max: 10, attempts: 2, secret: 7 };
    const first = guess(newGame(level), 3);
    expect(first.ev).toBe("higher");
    const second = guess(first.state, 5);
    expect(second.ev).toBe("out");
    expect(second.state.tries).toBe(2);
    expect(second.state.history[second.state.history.length - 1]).toEqual({ n: 5, hint: "higher" });

    const win = guess(newGame(level), 7);
    expect(win.ev).toBe("correct");
    expect(win.state.history[0]).toEqual({ n: 7, hint: "correct" });
  });

  it("refuses extra guesses once the attempt budget is spent", () => {
    const level: HuntLevelData = { min: 1, max: 100, attempts: 1, secret: 70 };
    const result = guess(newGame(level), 50);
    expect(result.ev).toBe("out");
    const extra = guess(result.state, 70);
    expect(extra.ev).toBe("out");
    expect(extra.state.tries).toBe(1);
  });

  it("clamps the visible range with the auto-narrow cheat", () => {
    const level: HuntLevelData = { min: 1, max: 100, attempts: 7, secret: 42 };
    const state = guess(newGame(level), 50).state;
    expect(state.range).toEqual([1, 49]);
    expect(applyQuickNarrow(state).range).toEqual([39, 45]);

    const solvedRange: typeof state = { ...state, range: [42, 42] };
    expect(applyQuickNarrow(solvedRange)).toBe(solvedRange);
  });

  it("keeps the seeded rng and the legacy endless generator deterministic", () => {
    expect(rng(7)()).toBe(rng(7)());
    expect(rng(7)()).not.toBe(rng(8)());

    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.secret).toBeGreaterThanOrEqual(first.min);
    expect(first.secret).toBeLessThanOrEqual(first.max);
    expect(isLevelSolvable(first)).toBe(true);

    expect(generateEndlessLevel(101)).not.toEqual(generateEndlessLevel(102));
  });

  it("matches the legacy endless generator", () => {
    // Expected values produced by Gaming/number-hunt.js generateEndlessLevel().
    expect(generateEndlessLevel(101)).toMatchObject({ min: 1, max: 216, attempts: 10, secret: 215 });
    expect(generateEndlessLevel(102)).toMatchObject({ min: 7, max: 223, attempts: 10, secret: 138 });
    expect(generateEndlessLevel(150)).toMatchObject({ min: 38, max: 537, attempts: 10, secret: 121 });
    expect(generateEndlessLevel(500)).toMatchObject({ min: 15, max: 514, attempts: 10, secret: 474 });
  });

  it("computes the minimal guaranteed guess count", () => {
    expect(minGuesses(1)).toBe(1);
    expect(minGuesses(3)).toBe(2);
    expect(minGuesses(4)).toBe(3);
    expect(minGuesses(15)).toBe(4);
    expect(minGuesses(100)).toBe(7);
    expect(minGuesses(200)).toBe(8);
  });

  it("suggests the midpoint of the remaining range", () => {
    expect(suggestGuess([1, 100])).toBe(50);
    expect(suggestGuess([26, 49])).toBe(37);
    expect(suggestGuess([7, 7])).toBe(7);
  });

  it("marks every static campaign level solvable", () => {
    for (const level of numberHuntCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });
});
