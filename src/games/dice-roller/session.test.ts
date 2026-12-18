// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { DiceRollerSession } from "./session";

const KEY = "gamespace.v2.dice-roller";

describe("DiceRollerSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 9, wins: 5, losses: 2, best: { "9": 50 } }),
    );
    const session = new DiceRollerSession();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.match.level).toBe(1);
    expect(session.match.scores).toEqual([0, 0]);
    expect(session.match.phase).toBe("play");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      wins?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.wins).toBe(0);
    expect(stored.best).toEqual({});
  });
});
