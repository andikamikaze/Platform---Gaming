// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PublicEmpireSession, STORAGE_KEY } from "./session";

describe("PublicEmpireSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 14, cleared: 13, bestByLevel: { "13": 5000 } }),
    );
    const session = new PublicEmpireSession();
    expect(session.levelIndex).toBe(14);
    expect(session.unlocked).toBe(14);

    // Dirty the live run so the reset is observable.
    session.state.money = 123456;
    session.state.reputation = 0;
    session.ticksLeft = 1;
    session.over = true;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.cleared).toBe(0);
    expect(session.best).toBeNull();
    expect(session.over).toBe(false);
    expect(session.state.money).toBe(session.level.startMoney);
    expect(session.ticksLeft).toBe(session.level.timeLimitSec * 10);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      cleared?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.cleared).toBe(0);
  });
});
