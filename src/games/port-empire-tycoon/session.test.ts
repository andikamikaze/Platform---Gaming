// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PortEmpireSession, STORAGE_KEY } from "./session";

describe("PortEmpireSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 9,
        cleared: 8,
        bestMoney: 7000,
        bestByLevel: { "3": 6500 },
      }),
    );
    const session = new PortEmpireSession();
    expect(session.levelIndex).toBe(9);
    expect(session.bestMoney).toBe(7000);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.cleared).toBe(0);
    expect(session.bestMoney).toBe(0);
    expect(session.best).toBeNull();
    expect(session.state.gameOver).toBe(false);
    expect(session.state.money).toBe(session.level.startMoney);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      cleared?: number;
      bestMoney?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.cleared).toBe(0);
    expect(stored.bestMoney).toBe(0);
    expect(stored.bestByLevel).toEqual({});
  });
});
