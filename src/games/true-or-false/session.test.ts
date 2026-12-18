// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { LIVES } from "./logic";
import { TfSession } from "./session";

const KEY = "gamespace.v2.true-or-false";

describe("TfSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 9 }));
    const session = new TfSession();
    expect(session.levelIndex).toBe(9);
    session.correct = 3;
    session.lives = 1;
    session.toggleCheat("lives");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.correct).toBe(0);
    expect(session.lives).toBe(LIVES);
    expect(session.phase).toBe("ask");
    expect(session.cheats.lives).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });
});
