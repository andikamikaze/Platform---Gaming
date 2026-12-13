import { describe, expect, it } from "vitest";
import { BLACK, bestMove, legalMoves, mulberry32 } from "./logic";
import { ReversiSession, type ReversiResult } from "./session";

describe("reversi session", () => {
  it("does not emit HUD or win events while constructing", () => {
    let hud = 0;
    let wins = 0;
    const session = new ReversiSession({
      onHud: () => {
        hud += 1;
      },
      onWin: () => {
        wins += 1;
      },
    });
    expect(hud).toBe(0);
    expect(wins).toBe(0);
    expect(session.board).toHaveLength(8);
    expect(session.awaiting).toBe("player");
    expect(session.over).toBe(false);
    expect(session.black).toBe(2);
    expect(session.white).toBe(2);
  });

  it("starts legacy turn-2 positions with the AI to move", () => {
    const session = new ReversiSession({}, mulberry32(3));
    session.load(41);
    expect(session.levelIndex).toBe(41);
    expect(session.turn).toBe(2);
    expect(session.awaiting).toBe("ai");
    const move = session.playAi();
    expect(move).not.toBeNull();
    expect(session.moves).toBe(1);
  });

  it("plays a whole game to a result", () => {
    const results: ReversiResult[] = [];
    const session = new ReversiSession({ onWin: (result) => results.push(result) }, mulberry32(7));
    let guard = 0;
    while (!session.over && guard < 200) {
      guard += 1;
      if (session.awaiting === "player") {
        const move = bestMove(legalMoves(session.board, BLACK));
        expect(move).not.toBeNull();
        if (!move) break;
        expect(session.place(move.row, move.col)).not.toBeNull();
      } else if (session.awaiting === "ai") {
        session.playAi();
      }
    }
    expect(session.over).toBe(true);
    expect(session.awaiting).toBe("over");
    expect(results).toHaveLength(1);
    expect(session.lastResult).toBe(results[0]);
    const result = results[0];
    if (!result) return;
    expect(result.black + result.white).toBeLessThanOrEqual(64);
    expect(result.margin).toBe(result.black - result.white);
  });

  it("marks cheats and keeps a cheat win from saving a best margin", () => {
    const session = new ReversiSession({}, mulberry32(11));
    expect(session.bestMargin).toBeNull();
    expect(session.bestLabel).toBe("\u2014");
    const unlocked = session.unlocked;
    expect(session.toggleHint()).toBe(true);
    expect(session.cheatWin()).toBe(true);
    expect(session.over).toBe(true);
    expect(session.lastResult?.met).toBe(true);
    expect(session.lastResult?.cheated).toBe(true);
    expect(session.lastResult?.best).toBe(false);
    expect(session.bestMargin).toBeNull();
    expect(session.unlocked).toBeGreaterThanOrEqual(unlocked);
  });

  it("auto-plays the weighted best human move", () => {
    const session = new ReversiSession({}, mulberry32(5));
    session.load(1);
    const expected = bestMove(legalMoves(session.board, BLACK));
    expect(session.playAuto()).toBeNull();
    expect(session.toggleAuto()).toBe(true);
    const played = session.playAuto();
    expect(played).toEqual(expected);
  });

  it("hints the weighted best human move", () => {
    const session = new ReversiSession({}, mulberry32(5));
    session.load(1);
    expect(session.hintMove).toEqual(bestMove(legalMoves(session.board, BLACK)));
    session.toggleHint();
    expect(session.cheats.hint).toBe(true);
  });

  it("restarts the same level with a fresh board", () => {
    const session = new ReversiSession({}, mulberry32(5));
    session.load(20);
    const move = bestMove(legalMoves(session.board, BLACK));
    if (move) session.place(move.row, move.col);
    expect(session.moves).toBeGreaterThan(0);
    session.restart();
    expect(session.levelIndex).toBe(20);
    expect(session.moves).toBe(0);
    expect(session.over).toBe(false);
    expect(session.awaiting).toBe("player");
  });
});
