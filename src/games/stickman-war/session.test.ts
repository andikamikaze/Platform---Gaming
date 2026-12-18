// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { StickmanOnline } from "./online";
import { StickmanSession } from "./session";

const KEY = "gamespace.v2.stickman-war";

describe("StickmanSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, level: 12, bestLevel: 11, wins: 5, losses: 2 }),
    );
    const session = new StickmanSession();
    expect(session.levelIndex).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      bestLevel?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });

  it("does nothing while an online room is active", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, level: 12, bestLevel: 11, wins: 5, losses: 2 }),
    );
    const session = new StickmanSession();
    session.online = { seat: 0 } as unknown as StickmanOnline;

    session.newGame();
    expect(session.levelIndex).toBe(12);
    expect(JSON.parse(localStorage.getItem(KEY) ?? "{}")).toMatchObject({
      level: 12,
      bestLevel: 11,
      wins: 5,
    });
  });
});
