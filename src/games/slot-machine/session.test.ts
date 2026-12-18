// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SlotMachineSession } from "./session";

const KEY = "gamespace.v2.slot-machine";

describe("SlotMachineSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 9, bestWin: 400, wins: 5 }),
    );
    const session = new SlotMachineSession({}, { randomSeed: () => 7 });
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestWin).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.state?.level.num).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestWin?: number;
      wins?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestWin).toBe(0);
    expect(stored.wins).toBe(0);
  });
});
