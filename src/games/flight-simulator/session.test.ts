// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { FlightSimulatorSession } from "./session";

const KEY = "gamespace.v2.flight-simulator";

describe("FlightSimulatorSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and starts over at mission 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, bestScore: 400, clears: 3 }),
    );
    const session = new FlightSimulatorSession();
    expect(session.levelIndex).toBe(7);
    expect(session.unlocked).toBe(7);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.storedBest).toBe(0);
    expect(session.clears).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
