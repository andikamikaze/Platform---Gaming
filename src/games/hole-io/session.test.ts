// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { HoleIoSession } from "./session";

const KEY = "gamespace.v2.hole-io";

describe("HoleIoSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestScore: 1200, current: 9 }),
    );
    const session = new HoleIoSession();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);
    expect(session.bestScore).toBe(1200);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.phase).toBe("playing");
    expect(session.score).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      current?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.current).toBe(1);
  });
});
