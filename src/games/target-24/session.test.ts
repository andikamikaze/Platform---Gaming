// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { TIME_LIMIT_SECONDS, solveSteps } from "./logic";
import { Target24Session } from "./session";

describe("target-24 session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not emit HUD events from the constructor", () => {
    const events: string[] = [];
    new Target24Session({ onHud: () => events.push("hud"), onResult: () => events.push("result") });
    expect(events).toEqual([]);
  });

  it("clears a level by following the solver steps", () => {
    const session = new Target24Session();
    const steps = solveSteps(session.tiles.map((tile) => tile.v));
    expect(steps).not.toBeNull();
    for (const step of steps ?? []) session.merge(step.a, step.b, step.op);
    expect(session.status).toBe("cleared");
    expect(session.cleared).toBe(1);
    expect(session.tiles).toHaveLength(1);
    expect(session.feedbackTone).toBe("good");
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.tiles).toHaveLength(4);
    expect(session.status).toBe("playing");
  });

  it("undoes merges and restores the original numbers on reset", () => {
    const session = new Target24Session();
    const before = session.tiles.map((tile) => tile.v);
    expect(session.merge(0, 1, "+")).toBe(true);
    expect(session.tiles).toHaveLength(3);
    expect(session.undo()).toBe(true);
    expect(session.tiles.map((tile) => tile.v)).toEqual(before);
    expect(session.merge(0, 1, "+")).toBe(true);
    session.reset();
    expect(session.tiles.map((tile) => tile.v)).toEqual(before);
  });

  it("blocks division by zero", () => {
    const session = new Target24Session();
    session.tiles = [
      { v: 4, expr: "" },
      { v: 0, expr: "" },
    ];
    expect(session.merge(0, 1, "/")).toBe(false);
    expect(session.feedback).toBe("Cannot divide by zero.");
    expect(session.tiles).toHaveLength(2);
  });

  it("keeps a mercy window after a wrong final answer", () => {
    const session = new Target24Session();
    session.tapOp("+");
    session.merge(0, 1, "+");
    session.merge(0, 1, "+");
    session.remainingMs = 5000;
    session.merge(0, 1, "+");
    expect(session.tiles).toHaveLength(1);
    expect(session.status).toBe("playing");
    expect(session.feedbackTone).toBe("bad");
    expect(session.remainingMs).toBe(20_000);
  });

  it("counts down only after the first tap and fails at zero", () => {
    const results: string[] = [];
    const session = new Target24Session({ onResult: (result) => results.push(result.kind) });
    session.tick(1000);
    expect(session.remainingMs).toBe(100_000);
    session.tapOp("x");
    session.tick(1000);
    expect(session.remainingMs).toBe(99_000);
    session.remainingMs = 500;
    session.tick(1000);
    expect(session.status).toBe("failed");
    expect(results).toEqual(["failed"]);
    expect(session.undo()).toBe(false);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.target-24",
      JSON.stringify({ schema: 1, unlocked: 12, bestCleared: 8 }),
    );
    const session = new Target24Session();
    expect(session.levelIndex).toBe(12);
    session.cleared = 5;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.cleared).toBe(0);
    expect(session.bestCleared).toBe(0);
    expect(session.status).toBe("playing");
    expect(session.tiles).toHaveLength(4);
    expect(session.remainingMs).toBe(TIME_LIMIT_SECONDS * 1000);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.target-24") ?? "{}") as {
      unlocked?: number;
      bestCleared?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestCleared).toBe(0);
  });
});
