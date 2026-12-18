// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { BalloonPopSession } from "./session";

const KEY = "gamespace.v2.balloon-pop";

describe("BalloonPopSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 8, bestScore: 120, seenHelp: true }),
    );
    const session = new BalloonPopSession();
    expect(session.levelIndex).toBe(9);
    expect(session.bestLevel).toBe(8);
    expect(session.bestScore).toBe(120);
    expect(session.seenHelp).toBe(true);
    session.toggleAuto();
    session.toggleReveal();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.seenHelp).toBe(false);
    expect(session.auto).toBe(false);
    expect(session.reveal).toBe(false);
    expect(session.turn.score).toBe(0);
    expect(session.turn.status).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.bestScore).toBe(0);
  });
});
