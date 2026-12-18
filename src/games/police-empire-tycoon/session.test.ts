// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PoliceSession } from "./session";

const KEY = "gamespace.v2.police-empire-tycoon";

describe("PoliceSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 9,
        bestByLevel: { "8": 120 },
        bestValue: 4200,
      }),
    );
    const session = new PoliceSession();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);
    expect(session.bestValue).toBe(4200);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestValue).toBe(0);
    expect(session.bestTick).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
      bestValue?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
    expect(stored.bestValue).toBe(0);
  });
});
