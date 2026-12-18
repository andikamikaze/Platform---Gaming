// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JigsawSession, type WinResult } from "./session";

beforeEach(() => {
  vi.stubGlobal("localStorage", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("jigsaw session", () => {
  it("starts on the first level in the reference phase", () => {
    const session = new JigsawSession({}, () => 0);
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("reference");
    expect(session.total).toBe(6);
    expect(session.placedCount).toBe(0);
  });

  it("only places correct pieces and counts misses", () => {
    const session = new JigsawSession({}, () => 0);
    session.begin();
    const first = session.pieces[0];
    const second = session.pieces[1];
    if (!first || !second) throw new Error("missing pieces");

    session.select(first.id);
    first.rot = 0;
    expect(session.placeSelectedAt(first.homeCol, first.homeRow)).toBe("placed");
    expect(session.placedCount).toBe(1);

    session.select(second.id);
    second.rot = 90;
    expect(session.placeSelectedAt(second.homeCol, second.homeRow)).toBe("miss");
    expect(session.misses).toBe(1);
  });

  it("rejects placements on an occupied cell", () => {
    const session = new JigsawSession({}, () => 0);
    session.begin();
    const first = session.pieces[0];
    const second = session.pieces[1];
    if (!first || !second) throw new Error("missing pieces");
    session.select(first.id);
    first.rot = 0;
    session.placeSelectedAt(first.homeCol, first.homeRow);
    session.select(second.id);
    second.rot = 0;
    expect(session.placeSelectedAt(first.homeCol, first.homeRow)).toBe("ignored");
  });

  it("solves a level cleanly and unlocks the next one", () => {
    const wins: WinResult[] = [];
    const session = new JigsawSession({ onWin: (result) => wins.push(result) }, () => 0);
    session.begin();
    for (const piece of [...session.pieces]) {
      session.select(piece.id);
      piece.rot = 0;
      expect(session.placeSelectedAt(piece.homeCol, piece.homeRow)).toBe("placed");
    }
    expect(session.phase).toBe("complete");
    expect(session.unlocked).toBe(2);
    expect(session.bestLevel).toBe(1);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.cheated).toBe(false);
  });

  it("saves no progress when a cheat finishes the level", () => {
    const wins: WinResult[] = [];
    const session = new JigsawSession({ onWin: (result) => wins.push(result) }, () => 0);
    session.begin();
    session.finishCheat();
    expect(session.phase).toBe("complete");
    expect(session.unlocked).toBe(1);
    expect(wins[0]?.cheated).toBe(true);
  });

  it("freezes the clock while paused", () => {
    let clock = 0;
    const session = new JigsawSession({}, () => clock);
    session.begin();
    clock = 5000;
    session.tick();
    expect(session.timeSec).toBe(5);
    session.pause(true);
    clock = 20000;
    session.tick();
    expect(session.timeSec).toBe(5);
    session.pause(false);
    clock = 21000;
    session.tick();
    expect(session.timeSec).toBe(6);
  });
});

describe("jigsaw new game", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      "gamespace.v2.jigsaw-puzzle",
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, bestScore: 900 }),
    );
    const session = new JigsawSession({}, () => 0);
    expect(session.levelIndex).toBe(7);
    expect(session.bestScore).toBe(900);
    session.begin();
    session.finishCheat();
    expect(session.phase).toBe("complete");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.phase).toBe("reference");
    expect(session.placedCount).toBe(0);
    expect(session.timeSec).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.jigsaw-puzzle") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
