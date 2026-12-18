// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { candidateMask } from "./logic";
import { SudokuSession, type WinResult } from "./session";

describe("sudoku session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("fills the board from correct digits and records a best time", () => {
    let clock = 0;
    const wins: WinResult[] = [];
    const session = new SudokuSession({ onWin: (result) => wins.push(result) }, () => clock);
    for (let index = 0; index < 81; index += 1) {
      if ((session.grid[index] ?? 0) !== 0) continue;
      session.selected = index;
      clock += 1000;
      session.placeDigit(session.level.solution[index] ?? 0);
    }
    expect(session.over).toBe(true);
    expect(session.solved).toBe(true);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.solved).toBe(true);
    expect(wins[0]?.best).toBe(true);
    expect(session.bestTimeSec).toBeGreaterThan(0);
  });

  it("counts wrong digits and ends the run at three mistakes", () => {
    const session = new SudokuSession({}, () => 0);
    const index = session.grid.findIndex((value) => value === 0);
    session.selected = index;
    const correct = session.level.solution[index] ?? 1;
    const wrong = (correct % 9) + 1;
    expect(session.placeDigit(wrong)).toBe("wrong");
    expect(session.placeDigit(wrong)).toBe("wrong");
    expect(session.placeDigit(wrong)).toBe("lost");
    expect(session.over).toBe(true);
    expect(session.solved).toBe(false);
    expect(session.mistakes).toBe(3);
  });

  it("never overwrites a given and rejects impossible notes", () => {
    const session = new SudokuSession({}, () => 0);
    const given = session.grid.findIndex((value) => value !== 0);
    session.selected = given;
    expect(session.placeDigit(1)).toBe("locked");

    const empty = session.grid.findIndex((value) => value === 0);
    session.selected = empty;
    const mask = candidateMask(session.grid, empty);
    const possible = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((digit) => (mask & (1 << digit)) !== 0) ?? 1;
    const impossible = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((digit) => (mask & (1 << digit)) === 0) ?? 2;
    expect(session.toggleNote(impossible)).toBe(false);
    expect(session.toggleNote(possible)).toBe(true);
    expect(session.notes[empty]).toBe(1 << possible);
  });

  it("spends hints and marks cheat runs as assisted", () => {
    const session = new SudokuSession({}, () => 0);
    expect(session.hints).toBe(3);
    const hinted = session.useHint();
    expect(hinted).toBeGreaterThanOrEqual(0);
    expect(session.hints).toBe(2);
    expect(session.grid[hinted]).toBe(session.level.solution[hinted]);

    session.solveAll();
    expect(session.over).toBe(true);
    expect(session.solved).toBe(true);
    expect(session.cheated).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const KEY = "gamespace.v2.sudoku";
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 7, best: { "2": 45 } }));
    const session = new SudokuSession({}, () => 0);
    expect(session.levelIndex).toBe(7);
    session.useHint();
    session.next();
    expect(session.levelIndex).toBe(8);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.mistakes).toBe(0);
    expect(session.hints).toBe(3);
    expect(session.over).toBe(false);
    expect(session.solved).toBe(false);
    expect(session.cheated).toBe(false);
    expect(session.bestTimeSec).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
