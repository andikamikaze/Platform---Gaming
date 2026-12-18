// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CELL_COUNT } from "./logic";
import { CrosswordMiniSession, PEEK_MS, type WinResult } from "./session";

const KEY = "gamespace.v2.crossword";

describe("crossword session", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  it("never emits HUD or win events while constructing", () => {
    let hud = 0;
    let win = 0;
    new CrosswordMiniSession({ onHud: () => (hud += 1), onWin: () => (win += 1) });
    expect(hud).toBe(0);
    expect(win).toBe(0);
  });

  it("locks correct letters, scores them, and counts wrong ones as misses", () => {
    const session = new CrosswordMiniSession();
    const first = session.emptyCells()[0];
    expect(first).toBeDefined();
    if (first === undefined) return;
    session.selectCell(first);
    const answer = session.puzzle.solution[first] ?? "";
    const placed = session.place(answer);
    expect(placed.kind).toBe("correct");
    expect(session.filled[first]).toBe(answer);
    expect(session.score).toBe(1);

    const other = session.emptyCells()[0];
    expect(other).toBeDefined();
    if (other === undefined) return;
    session.selectCell(other);
    const wrong = session.puzzle.solution[other] === "A" ? "B" : "A";
    const missed = session.place(wrong);
    expect(missed.kind).toBe("wrong");
    expect(session.filled[other]).toBe("");
    expect(session.misses).toBe(1);
  });

  it("wins when every white cell is filled, unlocking the next level", () => {
    const wins: WinResult[] = [];
    const session = new CrosswordMiniSession({ onWin: (result) => wins.push(result) });
    for (let index = 0; index < CELL_COUNT; index += 1) {
      const letter = session.puzzle.solution[index];
      if (!letter) continue;
      session.selectCell(index);
      session.place(letter);
    }
    expect(session.over).toBe(true);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.level).toBe(1);
    expect(wins[0]?.cheated).toBe(false);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
  });

  it("reveals letters and words and solves the grid as cheats", () => {
    const session = new CrosswordMiniSession();
    const revealed = session.revealLetter();
    expect(revealed).not.toBeNull();
    expect(session.cheated).toBe(true);
    expect(session.score).toBe(0);

    const targets = session.revealWord();
    expect(targets.length).toBeGreaterThan(0);

    session.solveGrid();
    expect(session.over).toBe(true);
  });

  it("expires a peek on the clock and freezes it while paused", () => {
    const clock = { now: 1000 };
    const session = new CrosswordMiniSession({}, () => clock.now);
    expect(session.peek()).toBe(PEEK_MS);
    expect(session.isPeeking()).toBe(true);

    clock.now = 2500;
    session.pause(true);
    clock.now = 9000;
    expect(session.isPeeking()).toBe(true);

    session.pause(false);
    clock.now = 9400;
    expect(session.isPeeking()).toBe(true);
    clock.now = 9600;
    expect(session.isPeeking()).toBe(false);
  });

  it("moves selection from the pad directions and toggles the direction", () => {
    const session = new CrosswordMiniSession();
    const start = session.sel;
    session.moveSelection(0, 1);
    expect(session.sel).not.toBe(start);
    session.toggleDir();
    session.nextWord();
    expect(session.sel).toBeGreaterThanOrEqual(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 7,
        completed: 6,
        best: { "3": { score: 20, misses: 1 } },
      }),
    );
    const session = new CrosswordMiniSession();
    expect(session.levelIndex).toBe(7);
    expect(session.unlocked).toBe(7);
    session.revealLetter();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.completed).toBe(0);
    expect(session.best).toBeNull();
    expect(session.score).toBe(0);
    expect(session.misses).toBe(0);
    expect(session.over).toBe(false);
    expect(session.filled.every((value) => value === "")).toBe(true);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      completed?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.completed).toBe(0);
    expect(stored.best).toEqual({});
  });
});
