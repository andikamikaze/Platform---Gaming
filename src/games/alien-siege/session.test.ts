// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { AlienSiegeSession } from "./session";

const KEY = "gamespace.v2.alien-siege";

describe("AlienSiegeSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        best: { "4": 300 },
        bestScore: 300,
        wins: 7,
        losses: 2,
      }),
    );
    const session = new AlienSiegeSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.bestFor(1)).toBe(0);
    expect(session.state?.levelNum).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
