// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { AirportEmpireSession, STORAGE_KEY } from "./session";

describe("AirportEmpireSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestByLevel: { "4": 300 } }),
    );
    const session = new AirportEmpireSession();
    expect(session.levelIndex).toBe(12);
    session.state.money = 500;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
    expect(session.state.money).toBe(session.level.startMoney);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
