// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, WordSearchSession, formatTime, type WinResult } from "./session";

function cellOf(value: readonly [number, number]): [number, number] {
  return [value[0], value[1]];
}

describe("word-search session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("never emits HUD or win events while constructing", () => {
    let hud = 0;
    let win = 0;
    new WordSearchSession({ onHud: () => (hud += 1), onWin: () => (win += 1) });
    expect(hud).toBe(0);
    expect(win).toBe(0);
  });

  it("marks a correct selection as found and resets misses", () => {
    const session = new WordSearchSession();
    const placement = session.level.placements[0];
    expect(placement).toBeDefined();
    const first = placement?.cells[0];
    const last = placement?.cells[placement.cells.length - 1];
    if (!first || !last) return;

    session.pointerDown(cellOf(first));
    const result = session.pointerUp(cellOf(last));
    expect(result.kind).toBe("found");
    expect(result.word).toBe(placement.word);
    expect(session.found[0]).toBe(true);
    expect(session.foundCount).toBe(1);
    expect(session.misses).toBe(0);
    expect(session.isFound(placement.word)).toBe(true);
  });

  it("counts two misses in a row and then unlocks a hint", () => {
    const session = new WordSearchSession();
    /* Two-cell lines can never match a word of 3+ letters. */
    session.pointerDown([0, 0]);
    expect(session.pointerUp([1, 1]).kind).toBe("miss");
    expect(session.misses).toBe(1);
    session.pointerDown([0, 1]);
    expect(session.pointerUp([1, 2]).kind).toBe("miss");
    expect(session.misses).toBe(0);
    expect(session.hints).toHaveLength(1);
    expect(session.hints[0]?.word).toBeTruthy();
  });

  it("rejects non-straight lines without counting a miss", () => {
    const session = new WordSearchSession();
    session.pointerDown([0, 0]);
    const result = session.pointerUp([2, 1]);
    expect(result.kind).toBe("invalid");
    expect(session.misses).toBe(0);
    expect(session.lastMove.kind).toBe("invalid");
  });

  it("supports keyboard anchor/confirm and cancel", () => {
    const session = new WordSearchSession();
    session.moveCursor(2, 3);
    expect(session.cursor).toEqual([2, 3]);
    expect(session.confirm().kind).toBe("none");
    expect(session.anchor).toEqual([2, 3]);
    session.moveCursor(0, 2);
    expect(session.cur).toEqual([2, 5]);
    const result = session.confirm();
    expect(["miss", "found"]).toContain(result.kind);
    expect(session.anchor).toBeNull();

    session.moveCursor(-2, -5);
    session.confirm();
    session.cancelSelection();
    expect(session.anchor).toBeNull();
  });

  it("auto-finds one word and solves everything as cheats", () => {
    const wins: WinResult[] = [];
    const session = new WordSearchSession({ onWin: (result) => wins.push(result) });
    const auto = session.autoFind();
    expect(auto.kind).toBe("found");
    expect(session.foundCount).toBe(1);

    session.solveAll();
    expect(session.over).toBe(true);
    expect(session.foundCount).toBe(session.total);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.level).toBe(1);
    expect(wins[0]?.campaignComplete).toBe(false);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
  });

  it("freezes the clock while paused or a dialog is open", () => {
    let clock = 0;
    const session = new WordSearchSession({}, () => clock);
    clock = 5000;
    session.tick();
    expect(session.timeSec).toBe(5);

    session.setFrozen(true);
    clock = 15000;
    session.tick();
    expect(session.timeSec).toBe(5);

    session.setFrozen(false);
    session.tick();
    expect(session.timeSec).toBe(5);

    clock = 16000;
    session.tick();
    expect(session.timeSec).toBe(6);
  });

  it("advances to the next level and keeps the best time", () => {
    const session = new WordSearchSession();
    session.solveAll();
    expect(session.bestTime).not.toBeNull();
    const best = session.bestTime;
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.foundCount).toBe(0);
    expect(session.over).toBe(false);
    session.solveAll();
    expect(session.bestTime).not.toBeNull();
    expect(best).not.toBeNull();
  });

  it("formats times as m:ss", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(75)).toBe("1:15");
    expect(formatTime(-3)).toBe("0:00");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 6, bestByLevel: { "6": 30 }, seenHelp: true }),
    );
    const session = new WordSearchSession();
    expect(session.levelIndex).toBe(6);
    expect(session.bestTime).toBe(30);
    session.solveAll();
    expect(session.over).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestTime).toBeNull();
    expect(session.foundCount).toBe(0);
    expect(session.over).toBe(false);
    expect(session.moves).toBe(0);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
