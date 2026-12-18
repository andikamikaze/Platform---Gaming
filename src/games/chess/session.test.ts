// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { pieceColor, pieceType, CAT_BOTS } from "./logic";
import { ChessSession } from "./session";

describe("chess session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts the campaign on the first level with the player to move", () => {
    const session = new ChessSession();
    expect(session.mode).toBe("campaign");
    expect(session.levelIndex).toBe(1);
    expect(session.humanTurn).toBe(true);
    expect(session.needsAi).toBe(false);
    expect(session.levelLabel).toBe("1/100");
    expect(session.objectiveLabel).toBe("Mate in 1");
  });

  it("plays a legal move and undoes it", () => {
    const session = new ChessSession({}, () => 0.5);
    const move = session.legalNow()[0];
    expect(move).toBeDefined();
    if (!move) return;
    expect(session.applyMove(move.f, move.t)).toBe(true);
    expect(session.state.moves).toHaveLength(1);
    expect(session.canUndo).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.state.moves).toHaveLength(0);
    expect(session.humanTurn).toBe(true);
  });

  it("rejects an illegal move", () => {
    const session = new ChessSession();
    expect(session.applyMove(0, 63)).toBe(false);
    expect(session.state.moves).toHaveLength(0);
  });

  it("reports a hint move", () => {
    const session = new ChessSession();
    const hint = session.showHint();
    expect(hint).not.toBeNull();
    expect(session.hint).toEqual(hint);
    session.clearHint();
    expect(session.hint).toBeNull();
  });

  it("cycles campaign, bot and 2-player modes", () => {
    const session = new ChessSession();
    expect(session.cycleMode()).toBe("bot");
    expect(session.modeLabel).toBe(`vs Bot ${CAT_BOTS[2]?.elo}`);
    expect(session.cycleMode()).toBe("local");
    expect(session.humanColor).toBeNull();
    expect(session.cycleMode()).toBe("campaign");
  });

  it("cycles the cat-bot strength", () => {
    const session = new ChessSession();
    session.startMode("bot");
    const before = session.aiConfig;
    const elo = session.cycleElo();
    expect(elo).not.toBe(before.elo);
  });

  it("skips a turn and removes an enemy piece", () => {
    const session = new ChessSession();
    const turn = session.state.turn;
    expect(session.cheatSkip()).toBe(true);
    expect(session.state.turn).not.toBe(turn);

    session.armCheat("remove");
    const index = session.state.b.findIndex(
      (piece) => piece !== null && pieceColor(piece) !== session.state.turn && pieceType(piece) !== "k",
    );
    expect(index).toBeGreaterThanOrEqual(0);
    expect(session.cheatTarget(index)).toBe(true);
    expect(session.state.b[index]).toBeNull();
  });

  it("promotes a pawn through the cheat", () => {
    const session = new ChessSession();
    session.startMode("bot");
    session.armCheat("promote");
    const index = session.state.b.findIndex(
      (piece) => piece !== null && pieceColor(piece) === session.state.turn && pieceType(piece) === "p",
    );
    expect(index).toBeGreaterThanOrEqual(0);
    expect(session.cheatTarget(index)).toBe(true);
    expect(session.state.b[index]).toBe("wq");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.chess",
      JSON.stringify({ schema: 1, unlocked: 9, lastLevel: 9, best: { 9: { moves: 4 } } }),
    );
    const session = new ChessSession();
    expect(session.levelIndex).toBe(9);
    session.startMode("bot");
    expect(session.mode).toBe("bot");

    session.newGame();
    expect(session.mode).toBe("campaign");
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestMoves).toBeNull();
    expect(session.over).toBe(false);

    const saved = JSON.parse(localStorage.getItem("gamespace.v2.chess") ?? "{}") as {
      unlocked?: number;
      lastLevel?: number;
      best?: object;
    };
    expect(saved.unlocked).toBe(1);
    expect(saved.lastLevel).toBe(1);
    expect(saved.best).toEqual({});
  });
});
