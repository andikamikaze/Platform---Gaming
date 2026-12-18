// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ShooterSession } from "./session";

const KEY = "gamespace.v2.stickman-shooter";

describe("ShooterSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 11, bestScore: 300 }),
    );
    const session = new ShooterSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.state.phase).not.toBe("lobby");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });

  it("loads per-level bests and tolerates old saves", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 3, bestLevel: 2, bestScore: 90, bestByLevel: { "3": 42 } }),
    );
    const session = new ShooterSession();
    expect(session.levelIndex).toBe(3);
    expect(session.levelBest).toBe(42);

    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 2, bestLevel: 1, bestScore: 10 }));
    const legacy = new ShooterSession();
    expect(legacy.levelBest).toBe(0);
  });
});
