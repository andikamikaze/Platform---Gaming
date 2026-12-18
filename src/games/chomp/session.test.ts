// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ChompSession } from "./session";

const KEY = "gamespace.v2.chomp";

describe("chomp session new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 7, wins: 12, losses: 3, bestStreak: 4 }),
    );
    const session = new ChompSession();
    expect(session.levelIndex).toBe(7);
    expect(session.score.wins).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.score).toEqual({ wins: 0, losses: 0 });
    expect(session.bestStreak).toBe(0);
    expect(session.over).toBe(false);
    expect(session.moves).toBe(0);

    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      wins?: number;
      bestStreak?: number;
    };
    expect(saved.unlocked).toBe(1);
    expect(saved.wins).toBe(0);
    expect(saved.bestStreak).toBe(0);
  });
});
