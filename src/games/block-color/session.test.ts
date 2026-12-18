// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ColorBlockSession } from "./session";

const STORAGE_KEY = "gamespace.v2.block-color";

describe("block-color session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 7, bestScore: 340 }),
    );
    const session = new ColorBlockSession();
    expect(session.levelIndex).toBe(7);
    expect(session.unlocked).toBe(7);
    expect(session.bestScore).toBe(340);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.lines).toBe(0);
    expect(session.moves).toBe(0);
    expect(session.phase).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
