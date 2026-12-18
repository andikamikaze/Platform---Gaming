// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MilitarySession, STORAGE_KEY } from "./session";

describe("MilitarySession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        bestByLevel: { "12": { money: 900, score: 120 } },
      }),
    );
    const session = new MilitarySession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);
    expect(session.best).not.toBeNull();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
