// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SnakesIoSession } from "./session";
import type { SnakesIoResult } from "./session";

const KEY = "gamespace.v2.snakes-io";

describe("snakes-io session", () => {
  it("constructs without emitting shell events", () => {
    let calls = 0;
    new SnakesIoSession({
      onHud: () => (calls += 1),
      onResult: () => (calls += 1),
      onToast: () => (calls += 1),
    });
    expect(calls).toBe(0);
  });

  it("finishes with a win result and unlocks the next level", () => {
    const results: SnakesIoResult[] = [];
    const session = new SnakesIoSession({ onResult: (result) => results.push(result) });
    const state = session.state;
    const me = state?.snakes[0];
    if (!state || !me) throw new Error("missing match state");

    me.len = state.target * 4;
    state.status = "over";
    state.winner = 0;
    state.reason = "reached target";
    session.update(1 / 60);

    expect(session.phase).toBe("over");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);

    session.next();
    expect(session.phase).toBe("playing");
    expect(session.levelIndex).toBe(2);
  });

  it("marks cheat runs and skips best-score saving", () => {
    const results: SnakesIoResult[] = [];
    const session = new SnakesIoSession({ onResult: (result) => results.push(result) });
    expect(session.toggleCheat("god")).toBe(true);
    const state = session.state;
    const me = state?.snakes[0];
    if (!state || !me) throw new Error("missing match state");

    me.score = 999;
    state.status = "over";
    state.winner = 0;
    state.reason = "reached target";
    session.update(1 / 60);

    expect(results[0]?.cheated).toBe(true);
    expect(session.bestScore).toBe(0);
  });
});

describe("SnakesIoSession endless survival", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts from the saved tier without touching campaign progress", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 4, bestScore: 120, current: 5, endlessTier: 7 }),
    );
    const session = new SnakesIoSession();
    expect(session.levelIndex).toBe(5);

    session.startEndless();
    expect(session.survival).toBe(true);
    expect(session.tier).toBe(7);
    expect(session.levelIndex).toBe(107);
    expect(session.canNavigate(2)).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      current?: number;
      unlocked?: number;
    };
    expect(stored.current).toBe(5);
    expect(stored.unlocked).toBe(5);
  });

  it("raises the tier on the survival timer", () => {
    const session = new SnakesIoSession();
    session.toggleCheat("god");
    session.startEndless();
    expect(session.tier).toBe(1);
    for (let i = 0; i < 440; i += 1) session.update(0.05);
    expect(session.tier).toBe(2);
    expect(session.survival).toBe(true);
  });

  it("saves the best score and ends the run when the player dies", () => {
    const results: SnakesIoResult[] = [];
    const session = new SnakesIoSession({ onResult: (result) => results.push(result) });
    session.startEndless();
    const me = session.state?.snakes[0];
    if (!me) throw new Error("missing player");
    me.score = 777;
    me.alive = false;
    session.update(1 / 60);

    expect(results).toHaveLength(1);
    expect(results[0]?.survival).toBe(true);
    expect(results[0]?.won).toBe(false);
    expect(session.bestScore).toBe(777);
  });
});

describe("SnakesIoSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 11, bestScore: 300, current: 12 }),
    );
    const session = new SnakesIoSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      current?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.current).toBe(1);
  });
});
