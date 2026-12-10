import { describe, expect, it } from "vitest";
import { solveSteps } from "./logic";
import { Target24Session } from "./session";

describe("target-24 session", () => {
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
});
