// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, TruckEmpireSession } from "./session";

describe("TruckEmpireSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        bestLevel: 11,
        bestMoney: 42000,
        bestByLevel: { "11": 42000 },
      }),
    );
    const session = new TruckEmpireSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);
    expect(session.bestMoney).toBe(42000);

    // Dirty the live run so the reset is observable.
    session.state.money = 999999;
    session.state.day = 5;
    session.cheated = true;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestMoney).toBe(0);
    expect(session.best).toBeNull();
    expect(session.over).toBe(false);
    expect(session.cheated).toBe(false);
    expect(session.state.money).toBe(session.level.startMoney);
    expect(session.state.day).toBe(1);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestMoney?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestMoney).toBe(0);
  });
});
