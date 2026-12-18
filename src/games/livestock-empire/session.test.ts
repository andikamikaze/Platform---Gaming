// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { LivestockSession, type LivestockResultInfo } from "./session";

beforeEach(() => {
  localStorage.clear();
});

describe("livestock-empire session", () => {
  it("stays silent in the constructor (the scene is not attached yet)", () => {
    let hud = 0;
    const session = new LivestockSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.state.phase).toBe("play");
  });

  it("records the best money and unlocks the next level on a clean win", () => {
    const results: LivestockResultInfo[] = [];
    const session = new LivestockSession({ onResult: (info) => results.push(info) });
    session.state.targetMoney = session.state.money;
    session.act({ type: "nextDay" });

    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.newBest).toBe(true);
    expect(session.unlocked).toBe(2);
    expect(session.best).toBe(session.state.money);

    const reloaded = new LivestockSession();
    expect(reloaded.levelIndex).toBe(2);
  });

  it("does not record a best or unlock after a cheated win", () => {
    const results: LivestockResultInfo[] = [];
    const session = new LivestockSession({ onResult: (info) => results.push(info) });
    session.applyCheat("win");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
  });

  it("reports a lost run without unlocking", () => {
    const results: LivestockResultInfo[] = [];
    const session = new LivestockSession({ onResult: (info) => results.push(info) });
    session.act({ type: "nextDay" });
    session.act({ type: "nextDay" });
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(false);
    expect(session.unlocked).toBe(1);
  });

  it("settles only once and can restart or advance", () => {
    let results = 0;
    const session = new LivestockSession({ onResult: () => (results += 1) });
    session.applyCheat("win");
    session.act({ type: "nextDay" });
    expect(results).toBe(1);

    session.restart();
    expect(session.state.phase).toBe("play");
    expect(session.levelIndex).toBe(1);
    session.next();
    expect(session.levelIndex).toBe(2);
    session.prev();
    expect(session.levelIndex).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const KEY = "gamespace.v2.livestock-empire";
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 8, bestByLevel: { "2": 900 } }));
    const session = new LivestockSession();
    expect(session.levelIndex).toBe(8);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
    expect(session.cheated).toBe(false);
    expect(session.state.phase).toBe("play");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
