// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { NumberLinkSession } from "./session";

const KEY = "gamespace.v2.number-link";

describe("NumberLinkSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 7,
        levels: { "3": { stars: 3, bestTimeSec: 20, bestMoves: 4 } },
      }),
    );
    const session = new NumberLinkSession({}, () => 0);
    expect(session.levelIndex).toBe(7);
    expect(session.totalStars).toBe(3);
    session.showSolution();
    expect(session.solutionShown).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.totalStars).toBe(0);
    expect(session.best).toBeNull();
    expect(session.solutionShown).toBe(false);
    expect(session.moves).toBe(0);
    expect(session.won).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      levels?: Record<string, unknown>;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.levels).toEqual({});
  });
});
