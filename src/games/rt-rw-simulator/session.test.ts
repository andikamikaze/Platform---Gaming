// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { RtRwSession } from "./session";

const KEY = "gamespace.v2.rt-rw-simulator";

describe("RtRwSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and restarts the week run", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, bestScore: 88, weeksDone: 4 }));
    const session = new RtRwSession();
    expect(session.bestScore).toBe(88);
    expect(session.weeksDone).toBe(4);

    // Dirty the live run so the reset is observable.
    session.week = 3;
    session.messageIndex = 5;
    session.score = 42;
    session.over = true;
    session.meters.trust = 1;

    session.newGame();
    expect(session.bestScore).toBe(0);
    expect(session.weeksDone).toBe(0);
    expect(session.week).toBe(1);
    expect(session.messageIndex).toBe(0);
    expect(session.score).toBe(0);
    expect(session.over).toBe(false);
    expect(session.meters.trust).toBeGreaterThan(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      bestScore?: number;
      weeksDone?: number;
    };
    expect(stored.bestScore).toBe(0);
    expect(stored.weeksDone).toBe(0);
  });
});
