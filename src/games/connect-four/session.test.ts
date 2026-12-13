import { describe, expect, it } from "vitest";
import { ConnectFourSession, type RoundResult } from "./session";

describe("connect four session", () => {
  it("does not emit HUD or round events while constructing", () => {
    let hud = 0;
    let rounds = 0;
    new ConnectFourSession(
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

  it("takes the immediate win on the first campaign level", () => {
    const results: RoundResult[] = [];
    const session = new ConnectFourSession({ onRoundEnd: (result) => results.push(result) }, () => 0);
    expect(session.drop(3, 1)).toBe(true);
    expect(session.over).toBe(true);
    expect(session.winner).toBe(1);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(session.unlocked).toBe(2);
  });

  it("rejects drops from the wrong seat", () => {
    const session = new ConnectFourSession({}, () => 0);
    session.start(21); // empty board
    expect(session.drop(0, 2)).toBe(false);
    expect(session.drop(0, 1)).toBe(true);
    expect(session.turn).toBe(2);
  });

  it("undoes back to before the last human move", () => {
    const session = new ConnectFourSession({}, () => 0);
    session.start(21);
    expect(session.drop(3, 1)).toBe(true);
    expect(session.aiDrop()).toBe(true);
    expect(session.moves).toBe(2);
    expect(session.canUndo).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.moves).toBe(0);
    expect(session.turn).toBe(1);
    expect(session.canUndo).toBe(false);
  });

  it("skips the AI turn once when armed", () => {
    const session = new ConnectFourSession({}, () => 0);
    session.start(21);
    session.toggleSkip();
    expect(session.skipAi).toBe(true);
    expect(session.drop(3, 1)).toBe(true);
    expect(session.turn).toBe(1);
    expect(session.skipAi).toBe(false);
  });

  it("restarts and advances without emitting from start()", () => {
    const session = new ConnectFourSession({}, () => 0);
    session.start(21);
    session.drop(3, 1);
    session.restart();
    expect(session.levelIndex).toBe(21);
    expect(session.moves).toBe(0);
    expect(session.canUndo).toBe(false);
    session.next();
    expect(session.levelIndex).toBe(22);
  });
});
