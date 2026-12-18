// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { TicTacToeSession, type RoundResult } from "./session";

const KEY = "gamespace.v2.tic-tac-toe";

describe("tic tac toe session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not emit HUD or round events while constructing", () => {
    let hud = 0;
    let rounds = 0;
    new TicTacToeSession(
      {
        onHud: () => {
          hud += 1;
        },
        onRoundEnd: () => {
          rounds += 1;
        },
      },
      () => 0,
    );
    expect(hud).toBe(0);
    expect(rounds).toBe(0);
  });

  it("wins the first campaign level with the immediate line", () => {
    const results: RoundResult[] = [];
    const session = new TicTacToeSession({ onRoundEnd: (result) => results.push(result) }, () => 0);
    expect(session.levelIndex).toBe(1);
    expect(session.place(2, 1)).toBe(true);
    expect(session.over).toBe(true);
    expect(session.winner).toBe(1);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(session.unlocked).toBe(2);
  });

  it("rejects moves from the wrong seat or an occupied cell", () => {
    const session = new TicTacToeSession({}, () => 0);
    session.start(7);
    expect(session.place(0, 2)).toBe(false);
    expect(session.place(0, 1)).toBe(true);
    expect(session.place(0, 2)).toBe(false);
    expect(session.place(2, 2)).toBe(true);
  });

  it("hints and plays the best move", () => {
    const session = new TicTacToeSession({}, () => 0);
    expect(session.hintCell()).toBe(2);
    expect(session.playBestCheat()).toBe(true);
    expect(session.over).toBe(true);
    expect(session.winner).toBe(1);
  });

  it("undoes back to before the last human move", () => {
    const session = new TicTacToeSession({}, () => 0);
    session.start(7);
    const before = session.board.slice();
    expect(session.place(0, 1)).toBe(true);
    expect(session.place(2, 2)).toBe(true);
    expect(session.canUndo).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.board).toEqual(before);
    expect(session.turn).toBe(1);
    expect(session.canUndo).toBe(false);
  });

  it("skips the AI turn once when armed", () => {
    const session = new TicTacToeSession({}, () => 0);
    session.start(7);
    session.toggleSkip();
    expect(session.skipAi).toBe(true);
    expect(session.place(0, 1)).toBe(true);
    expect(session.turn).toBe(1);
    expect(session.skipAi).toBe(false);
  });

  it("solves generated practice puzzles without touching campaign progress", () => {
    const session = new TicTacToeSession({}, () => 0);
    const unlocked = session.unlocked;
    session.newPuzzle(101);
    expect(session.practice).toBe(true);
    expect(session.levelIndex).toBe(101);
    let guard = 0;
    while (!session.over && guard < 20) {
      guard += 1;
      if (session.turn === session.humanMark) expect(session.playBestCheat()).toBe(true);
      else expect(session.aiMove()).toBe(true);
    }
    expect(session.over).toBe(true);
    expect(session.winner).toBe(session.humanMark);
    expect(session.puzzlesSolved).toBe(1);
    expect(session.unlocked).toBe(unlocked);
  });

  it("restarts and advances without emitting from start()", () => {
    const session = new TicTacToeSession({}, () => 0);
    session.start(7);
    session.place(0, 1);
    session.restart();
    expect(session.levelIndex).toBe(7);
    expect(session.canUndo).toBe(false);
    session.next();
    expect(session.levelIndex).toBe(8);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 4, bestStreak: 3 }),
    );
    const session = new TicTacToeSession({}, () => 0);
    expect(session.levelIndex).toBe(5);
    expect(session.unlocked).toBe(5);
    expect(session.bestLevel).toBe(4);
    expect(session.bestStreak).toBe(3);
    session.score = { wins: 2, losses: 1, draws: 1 };
    session.puzzlesSolved = 2;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestStreak).toBe(0);
    expect(session.score).toEqual({ wins: 0, losses: 0, draws: 0 });
    expect(session.puzzlesSolved).toBe(0);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestStreak?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestStreak).toBe(0);
  });
});
