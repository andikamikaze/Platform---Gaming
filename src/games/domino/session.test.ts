import { describe, expect, it } from "vitest";
import { mulberry32 } from "./logic";
import { type DominoEvents, DominoSession } from "./session";

function createSession(events: DominoEvents = {}): DominoSession {
  return new DominoSession(events, mulberry32(9));
}

describe("domino session", () => {
  it("does not emit HUD or round events while constructing", () => {
    let hud = 0;
    let rounds = 0;
    new DominoSession(
      {
        onHud: () => {
          hud += 1;
        },
        onRoundEnd: () => {
          rounds += 1;
        },
      },
      mulberry32(1),
    );
    expect(hud).toBe(0);
    expect(rounds).toBe(0);
  });

  it("deals campaign level 1 deterministically from its seed", () => {
    const first = createSession();
    const second = createSession();
    expect(first.levelIndex).toBe(1);
    expect(first.state.mode).toBe("draw");
    expect(first.state.hands[0]).toHaveLength(7);
    expect(first.state.hands[1]).toHaveLength(7);
    expect(first.state.boneyard).toHaveLength(14);
    expect(second.state.hands).toEqual(first.state.hands);
    expect(second.state.boneyard).toEqual(first.state.boneyard);
  });

  it("plays a legal tile and hands the turn to the bot", () => {
    const session = createSession();
    const move = session.legalMoves()[0];
    if (!move) throw new Error("expected a legal opening move");
    expect(session.playTile(move.tileIdx, move.side)).toBe(true);
    expect(session.state.turn).toBe(1);
    expect(session.needsAi).toBe(true);
    expect(session.canUndo).toBe(true);
  });

  it("lets the bot answer and gives the turn back", () => {
    const session = createSession();
    const move = session.legalMoves()[0];
    if (!move) throw new Error("expected a legal opening move");
    session.playTile(move.tileIdx, move.side);
    let guard = 0;
    while (session.needsAi && guard < 50) {
      expect(session.botStep()).toBe(true);
      guard += 1;
    }
    expect(guard).toBeGreaterThan(0);
    expect(session.over || session.state.turn === 0).toBe(true);
  });

  it("undoes the last move", () => {
    const session = createSession();
    const move = session.legalMoves()[0];
    if (!move) throw new Error("expected a legal opening move");
    session.playTile(move.tileIdx, move.side);
    expect(session.undo()).toBe(true);
    expect(session.state.turn).toBe(0);
    expect(session.state.chain).toHaveLength(0);
    expect(session.canUndo).toBe(false);
  });

  it("hides hands in 2P until the handoff is confirmed", () => {
    const session = createSession();
    session.startFreePlay("block", true);
    expect(session.twoPlayer).toBe(true);
    expect(session.handoffPending).toBe(true);
    expect(session.turnIsHuman).toBe(false);
    session.confirmHandoff();
    expect(session.turnIsHuman).toBe(true);
    const move = session.legalMoves()[0];
    if (!move) throw new Error("expected a legal opening move");
    session.playTile(move.tileIdx, move.side);
    expect(session.handoffPending).toBe(true);
    expect(session.viewer).toBe(session.state.turn);
  });

  it("skips the bot turn once", () => {
    const session = createSession();
    const move = session.legalMoves()[0];
    if (!move) throw new Error("expected a legal opening move");
    session.playTile(move.tileIdx, move.side);
    expect(session.skipBot()).toBe(true);
    expect(session.state.turn).toBe(0);
  });

  it("adds All Fives points through the cheat", () => {
    const session = createSession();
    session.startFreePlay("fives");
    expect(session.addPoints()).toBe(true);
    expect(session.state.score[0]).toBe(25);
  });

  it("clears a campaign level through the win cheat without saving a best", () => {
    const session = createSession();
    expect(session.winRound()).toBe(true);
    expect(session.over).toBe(true);
    expect(session.unlocked).toBe(2);
    expect(session.lastResult?.met).toBe(true);
    expect(session.lastResult?.best).toBe(false);
    expect(session.bestValue).toBeNull();
  });
});
