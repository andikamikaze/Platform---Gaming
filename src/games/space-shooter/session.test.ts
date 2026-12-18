// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SpaceSession } from "./session";

const KEY = "gamespace.v2.space-shooter";

describe("space-shooter new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 6, bestScore: 900, wins: 3, losses: 2 }),
    );
    const session = new SpaceSession();
    expect(session.levelIndex).toBe(6);
    expect(session.bestScore).toBe(900);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.state.levelIndex).toBe(1);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      wins?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.wins).toBe(0);
  });
});
