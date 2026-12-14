// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { TicTacToeSession } from "./session";

describe("tic-tac-toe checkpoint", () => {
  it("round-trips the board, marks and level", () => {
    const session = new TicTacToeSession();
    session.start(3);
    const mark = session.humanMark;
    session.board[0] = mark;
    session.moves = 1;

    const saved = session.saveState();
    session.board[0] = 0;
    session.moves = 0;
    session.loadState(saved);

    expect(session.levelIndex).toBe(3);
    expect(session.board[0]).toBe(mark);
    expect(session.moves).toBe(1);
    expect(session.humanMark).toBe(mark);
  });
});
