// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { BridgeSession } from "./session";

const STORAGE_KEY = "gamespace.v2.bridge-construction-sim";

describe("bridge-construction-sim session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 5, best: { "3": 250 } }),
    );
    const session = new BridgeSession({}, () => 0);
    expect(session.levelIndex).toBe(5);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.best).toBe(0);
    expect(session.state.phase).toBe("building");
    expect(session.timeSec).toBe(0);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
