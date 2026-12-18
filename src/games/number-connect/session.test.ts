// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { NumberConnectSession } from "./session";

const KEY = "gamespace.v2.number-connect";

describe("NumberConnectSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 6, bestScore: 400 }));
    const session = new NumberConnectSession();
    expect(session.levelIndex).toBe(6);
    expect(session.bestScore).toBe(400);
    session.addScore(250);
    expect(session.score).toBe(250);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.moves).toBe(0);
    expect(session.status).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
