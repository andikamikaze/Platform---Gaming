// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PetdokuSession } from "./session";

const KEY = "gamespace.v2.petdoku";

describe("PetdokuSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 7, bestTimeSec: 42 }));
    const session = new PetdokuSession({}, () => 0);
    expect(session.levelIndex).toBe(7);
    expect(session.bestTimeSec).toBe(42);
    session.markCheated();
    expect(session.cheated).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestTimeSec).toBe(0);
    expect(session.moves).toEqual([]);
    expect(session.over).toBe(false);
    expect(session.cheated).toBe(false);
    expect(session.hintCell).toBe(-1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestTimeSec?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestTimeSec).toBe(0);
  });
});
