// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SlidingPuzzleSession } from "./session";

const KEY = "gamespace.v2.sliding-puzzle";

describe("SlidingPuzzleSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 6,
        best: { "2": { moves: 10, timeSec: 4, score: 90 } },
      }),
    );
    const session = new SlidingPuzzleSession();
    expect(session.levelIndex).toBe(6);

    session.next();
    expect(session.levelIndex).toBe(7);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.moves).toBe(0);
    expect(session.over).toBe(false);
    expect(session.best).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
