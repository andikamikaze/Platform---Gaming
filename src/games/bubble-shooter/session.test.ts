// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { BubbleShooterSession } from "./session";

const KEY = "gamespace.v2.bubble-shooter";

describe("BubbleShooterSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestScore: 900, seenHelp: true }),
    );
    const session = new BubbleShooterSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(900);
    expect(session.seenHelp).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.seenHelp).toBe(false);
    expect(session.state.score).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      seenHelp?: boolean;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.seenHelp).toBe(false);
  });
});
