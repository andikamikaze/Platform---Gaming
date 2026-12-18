// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { HillClimbSession, type HillResult } from "./session";

/** Skips the countdown and crosses the finish line with the player car. */
function winCurrentLevel(session: HillClimbSession): void {
  for (let i = 0; i < 200 && session.phase === "countdown"; i += 1) {
    session.advance(1 / 60, { gas: false, brake: false });
  }
  expect(session.phase).toBe("race");
  session.playerCar.x = session.track.len - 1;
  session.playerCar.s = 240;
  for (let i = 0; i < 120 && session.phase === "race"; i += 1) {
    session.advance(1 / 60, { gas: true, brake: false });
  }
  expect(session.phase).toBe("result");
}

describe("hill-climb session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not emit HUD updates from the constructor", () => {
    let calls = 0;
    const session = new HillClimbSession({ onHud: () => (calls += 1) }, { random: () => 0 });
    expect(calls).toBe(0);
    expect(session.phase).toBe("garage");
    expect(session.levelIndex).toBe(1);
  });

  it("runs the countdown, releases the first car and saves a clean win", () => {
    const results: HillResult[] = [];
    const session = new HillClimbSession(
      { onResult: (result) => results.push(result) },
      { random: () => 0 },
    );
    session.startRace();
    expect(session.first).toBe(0);
    winCurrentLevel(session);

    expect(results).toHaveLength(1);
    const result = results[0];
    expect(result?.won).toBe(true);
    expect(result?.reason).toBe("flag");
    expect(result?.best).toBe(true);
    expect(session.bank).toBe(15);
    expect(session.unlocked).toBe(2);
    expect(session.bestForLevel(1)).toBeGreaterThan(0);
    expect(localStorage.getItem("gamespace.v2.hill-climb")).toContain("bestTimes");
  });

  it("reloads progress from the gamespace.v2 key", () => {
    const first = new HillClimbSession({}, { random: () => 0 });
    first.startRace();
    winCurrentLevel(first);
    expect(first.unlocked).toBe(2);

    const second = new HillClimbSession({}, { random: () => 0 });
    expect(second.levelIndex).toBe(2);
    expect(second.bank).toBe(15);
    expect(second.bestForLevel(1)).toBeGreaterThan(0);
  });

  it("does not save a best time on a cheated win but still unlocks", () => {
    const session = new HillClimbSession({}, { random: () => 0 });
    session.goTo(1);
    session.toggleCheat("turbo");
    session.startRace();
    winCurrentLevel(session);
    expect(session.cheated).toBe(true);
    expect(session.bestForLevel(1)).toBeNull();
    expect(session.unlocked).toBe(2);
  });

  it("buys upgrades from the bank", () => {
    const session = new HillClimbSession({}, { random: () => 0 });
    expect(session.buyUpgrade("engine")).toBe(false);

    session.startRace();
    winCurrentLevel(session);
    session.next();
    winCurrentLevel(session);
    expect(session.bank).toBe(30);

    expect(session.buyUpgrade("engine")).toBe(true);
    expect(session.bank).toBe(12);
    expect(session.upgradeLevel("engine")).toBe(1);
    expect(session.buyUpgrade("engine")).toBe(false);
  });

  it("wipes saved progress, coins and upgrades on new game", () => {
    localStorage.setItem(
      "gamespace.v2.hill-climb",
      JSON.stringify({
        schema: 1,
        unlocked: 6,
        bank: 99,
        upgrades: { engine: 2, tank: 1, armor: 1 },
        bestTimes: { "3": 18.5 },
        bestOverall: 17.2,
      }),
    );
    const session = new HillClimbSession({}, { random: () => 0 });
    expect(session.levelIndex).toBe(6);
    expect(session.bank).toBe(99);
    expect(session.bestForLevel(3)).toBe(18.5);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bank).toBe(0);
    expect(session.upgrades.engine).toBe(0);
    expect(session.bestForLevel(3)).toBeNull();
    expect(session.bestOverall).toBeNull();

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.hill-climb") ?? "{}") as {
      unlocked?: number;
      bank?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bank).toBe(0);
  });
});
