// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { legalMoves, solve } from "./logic";
import { NutsSortSession } from "./session";

function playLevelOne(): NutsSortSession {
  let clock = 0;
  const session = new NutsSortSession({}, () => clock);
  const path = solve(session.bolts, { nutsPerColor: session.level.nutsPerColor });
  expect(path).not.toBeNull();
  for (const [source, target] of path ?? []) {
    clock += 1000;
    session.place(source, target);
  }
  return session;
}

describe("nuts sort session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("places and undoes back to the exact board", () => {
    const session = new NutsSortSession({}, () => 0);
    const before = session.bolts.map((bolt) => [...bolt]);
    const move = legalMoves(session.bolts)[0];
    expect(move).toBeDefined();
    if (!move) return;
    expect(session.place(move[0], move[1])).not.toBeNull();
    expect(session.moves).toBe(1);
    expect(session.canUndo).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.bolts).toEqual(before);
    expect(session.moves).toBe(0);
  });

  it("records stars and progress on a clean win", () => {
    const session = playLevelOne();
    expect(session.phase).toBe("won");
    expect(session.earnedStars).toBeGreaterThanOrEqual(1);
    expect(session.bestMoves).not.toBeNull();
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("playing");
  });

  it("spends hints and extra bolts per level", () => {
    const session = new NutsSortSession({}, () => 0);
    expect(session.hintsLeft).toBe(3);
    expect(session.hint()).not.toBeNull();
    expect(session.hintsLeft).toBe(2);

    expect(session.addBoltLeft).toBe(2);
    const boltsBefore = session.bolts.length;
    expect(session.addBolt()).toBe(true);
    expect(session.addBolt()).toBe(true);
    expect(session.addBolt()).toBe(false);
    expect(session.bolts.length).toBe(boltsBefore + 2);
  });

  it("loses when a time-limited level runs out of time", () => {
    let clock = 0;
    const session = new NutsSortSession({}, () => clock);
    session.start(41);
    expect(session.level.timeLimitSec).toBeGreaterThan(0);
    clock = session.level.timeLimitSec * 1000 + 1;
    session.tick();
    expect(session.phase).toBe("lost");
    expect(session.lossReason).toBe("time");
  });

  it("freezes the clock while paused or a dialog is open", () => {
    let clock = 0;
    const session = new NutsSortSession({}, () => clock);
    session.start(41);
    clock = 1_000;
    session.setClockPaused(true);
    clock = 30_000;
    session.tick(true);
    expect(session.timeSec).toBe(1);
    expect(session.phase).toBe("playing");
    session.setClockPaused(false);
    clock = 31_000;
    expect(session.timeSec).toBe(2);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.nuts-sort",
      JSON.stringify({ schema: 1, unlocked: 9, stars: { 3: 3 }, bestMoves: { 3: 12 } }),
    );
    const session = new NutsSortSession({}, () => 0);
    expect(session.levelIndex).toBe(9);
    expect(session.hintsLeft).toBe(3);
    session.hint();
    expect(session.hintsLeft).toBe(2);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.moves).toBe(0);
    expect(session.phase).toBe("playing");
    expect(session.history).toEqual([]);
    expect(session.bestMoves).toBeNull();

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.nuts-sort") ?? "{}") as {
      unlocked?: number;
      stars?: object;
      bestMoves?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.stars).toEqual({});
    expect(stored.bestMoves).toEqual({});
  });
});
