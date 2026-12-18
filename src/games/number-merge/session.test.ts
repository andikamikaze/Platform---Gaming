// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { NumberMergeSession } from "./session";

const KEY = "gamespace.v2.number-merge";

describe("NumberMergeSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, bestScore: 300, bestLevel: 12 }));
    const session = new NumberMergeSession({}, () => 1);
    expect(session.level).toBe(12);
    expect(session.bestLevel).toBe(12);
    session.drop(0);
    expect(session.moves).toBe(1);

    session.newGame();
    expect(session.level).toBe(1);
    expect(session.mode).toBe("campaign");
    expect(session.score).toBe(0);
    expect(session.moves).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(1);
    expect(session.status).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      bestScore?: number;
      bestLevel?: number;
    };
    expect(stored.bestScore).toBe(0);
    expect(stored.bestLevel).toBe(1);
  });
});
