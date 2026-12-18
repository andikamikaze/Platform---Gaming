// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, WarSession } from "./session";

describe("WarSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 8, bestLevel: 7, bestScore: 500 }),
    );
    const session = new WarSession();
    expect(session.levelIndex).toBe(8);
    expect(session.unlocked).toBe(8);
    expect(session.bestScore).toBe(500);

    // Dirty the live run so the reset is observable.
    session.state.day = 4;
    session.state.phase = "won";

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.state.day).toBe(1);
    expect(session.state.phase).toBe("play");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
