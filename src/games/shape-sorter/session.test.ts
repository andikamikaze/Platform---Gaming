// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ShapeSorterSession } from "./session";

const KEY = "gamespace.v2.shape-sorter";

describe("ShapeSorterSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 14, bestLevel: 13, bestStreak: 4 }),
    );
    const session = new ShapeSorterSession(() => 0.5);
    expect(session.levelIndex).toBe(14);
    expect(session.bestLevel).toBe(13);
    expect(session.best).toBe(4);
    session.toggleCheat("reveal");
    session.answer(session.level.answer);
    expect(session.match.scores[0]).toBe(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.best).toBe(0);
    expect(session.streak).toBe(0);
    expect(session.match.scores).toEqual([0, 0]);
    expect(session.match.hearts).toEqual([3, 3]);
    expect(session.cheats.reveal).toBe(false);
    expect(session.isHumanTurn()).toBe(true);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestStreak?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.bestStreak).toBe(0);
  });
});
