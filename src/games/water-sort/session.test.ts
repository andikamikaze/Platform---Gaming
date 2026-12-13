import { describe, expect, it } from "vitest";
import { legalMoves, solve } from "./logic";
import { WaterSortSession } from "./session";

function playLevelOne(): WaterSortSession {
  const session = new WaterSortSession({}, () => 0);
  const path = solve(session.bottles);
  expect(path).not.toBeNull();
  for (const move of path ?? []) session.pour(move.s, move.d);
  return session;
}

describe("water sort session", () => {
  it("pours and undoes back to the exact board", () => {
    const session = new WaterSortSession({}, () => 0);
    const before = session.bottles.map((bottle) => [...bottle]);
    const move = legalMoves(session.bottles)[0];
    expect(move).toBeDefined();
    if (!move) return;
    expect(session.pour(move.s, move.d)).not.toBeNull();
    expect(session.moves).toBe(1);
    expect(session.canUndo).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.bottles).toEqual(before);
    expect(session.moves).toBe(0);
  });

  it("records progress on a clean win and unlocks the next level", () => {
    const session = playLevelOne();
    expect(session.phase).toBe("won");
    expect(session.best?.moves).toBeGreaterThan(0);
    expect(session.bestLevel).toBeGreaterThanOrEqual(1);
    session.next();
    expect(session.levelIndex).toBe(2);
  });

  it("flags cheated wins, skips the record but still unlocks", () => {
    const session = new WaterSortSession({}, () => 0);
    const previousBest = session.best;
    const previousLevel = session.bestLevel;
    session.markCheated();
    const path = solve(session.bottles);
    for (const move of path ?? []) session.pour(move.s, move.d);
    expect(session.phase).toBe("won");
    expect(session.best).toEqual(previousBest);
    expect(session.bestLevel).toBe(Math.max(previousLevel, 1));
  });

  it("marks a hint as a cheat and returns a legal move", () => {
    const session = new WaterSortSession({}, () => 0);
    const hint = session.hint();
    expect(hint).not.toBeNull();
    expect(session.cheated).toBe(true);
    if (hint) expect(legalMoves(session.bottles)).toContainEqual(hint);
  });

  it("caps extra empty bottles at two", () => {
    const session = new WaterSortSession({}, () => 0);
    expect(session.addEmptyBottle()).toBe(true);
    expect(session.addEmptyBottle()).toBe(true);
    expect(session.addEmptyBottle()).toBe(false);
  });
});
