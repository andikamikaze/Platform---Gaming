// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { TowerGuardOnline } from "./online";
import { PROGRESS_KEY, TowerGuardSession } from "./session";

describe("TowerGuardSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 9,
        last: 9,
        bestLevel: 8,
        bestScore: 900,
        best: { "8": 900 },
        wins: 6,
        losses: 3,
        helpSeen: true,
      }),
    );
    const session = new TowerGuardSession();
    expect(session.levelIndex).toBe(9);
    expect(session.bestScore).toBe(900);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);

    const stored = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });

  it("does nothing while an online room is active", () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ schema: 1, unlocked: 9, last: 9, best: { "8": 900 } }),
    );
    const session = new TowerGuardSession();
    session.online = {} as unknown as TowerGuardOnline;

    session.newGame();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);
  });
});
