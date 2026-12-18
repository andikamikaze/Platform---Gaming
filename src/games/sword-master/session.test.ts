// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SwordSession } from "./session";

const KEY = "gamespace.v2.sword-master";

describe("SwordSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and starts a new run at level 1", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 8, bestLevel: 7 }));
    const session = new SwordSession();
    expect(session.unlocked).toBe(8);
    expect(session.bestLevel).toBe(7);

    session.start(0, 5);
    expect(session.run?.level).toBe(5);

    session.newGame();
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.run?.level).toBe(1);
    expect(session.run?.screen).toBe("map");
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });
});
