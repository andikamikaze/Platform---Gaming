// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MinesweeperSession } from "./session";

const KEY = "gamespace.v2.minesweeper";

describe("minesweeper new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 8, completed: { "2": 10, "8": 42 } }),
    );
    const session = new MinesweeperSession({}, () => 0);
    expect(session.levelIndex).toBe(8);
    expect(session.unlocked).toBe(8);
    expect(session.best).toBe(42);
    session.toggleXray();
    expect(session.cheatXray).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
    expect(session.phase).toBe("ready");
    expect(session.cheatXray).toBe(false);
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      completed?: Record<string, number>;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.completed).toEqual({});
  });
});
