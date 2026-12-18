// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { BankingEmpireSession } from "./session";

const KEY = "gamespace.v2.banking-empire";

describe("BankingEmpireSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        cleared: 11,
        bestByLevel: { "4": 5000 },
      }),
    );
    const session = new BankingEmpireSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
    expect(session.over).toBe(false);
    expect(session.cheatedThisLevel).toBe(false);
    expect(session.state.day).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
