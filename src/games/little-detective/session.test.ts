// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { DetectiveSession } from "./session";

const KEY = "gamespace.v2.little-detective";

describe("DetectiveSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestScore: 250, bestLevel: 4 }),
    );
    const session = new DetectiveSession();
    expect(session.levelIndex).toBe(5);
    expect(session.bestScore).toBe(250);

    session.dispatch({ t: "begin" });
    session.dispatch({ t: "cheat-solve" });
    expect(session.state.result?.ok).toBe(true);
    expect(session.state.cheats.unlock).toBe(false);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.state.phase).toBe("brief");
    expect(session.state.score).toBe(0);
    expect(session.state.cheated).toBe(false);
    expect(session.state.cheats.unlock).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.bestLevel).toBe(0);
  });
});
