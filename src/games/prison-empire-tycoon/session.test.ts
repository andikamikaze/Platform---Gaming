// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PrisonSession, STORAGE_KEY } from "./session";

describe("PrisonSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 5,
        current: 5,
        cleared: 4,
        best: 900,
        bestByLevel: { "2": 700 },
      }),
    );
    const session = new PrisonSession();
    expect(session.levelIndex).toBe(5);
    expect(session.best).toBe(900);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.bestForLevel).toBe(0);
    expect(session.state.result).toBeNull();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      current?: number;
      cleared?: number;
      best?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.current).toBe(1);
    expect(stored.cleared).toBe(0);
    expect(stored.best).toBe(0);
    expect(stored.bestByLevel).toEqual({});
  });
});
