import { describe, expect, it } from "vitest";
import { SnakesIoSession } from "./session";
import type { SnakesIoResult } from "./session";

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
