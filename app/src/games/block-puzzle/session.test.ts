import { describe, expect, it } from "vitest";
import { blockPuzzleCampaign } from "./levels";
import { BlockPuzzleSession, HINTS_PER_LEVEL, type WinResult } from "./session";

describe("block-puzzle session", () => {
  it("starts on the unlocked level and places/undoes a tray piece", () => {
    const session = new BlockPuzzleSession({}, () => 0);
    expect(session.levelIndex).toBe(1);
    const entry = blockPuzzleCampaign.levels[0]?.data.solution[0];
    expect(entry).toBeDefined();
    if (!entry) return;
    expect(session.place(entry.id, entry.rot, entry.flip, entry.y, entry.x)).toBe(true);
    expect(session.moves).toBe(1);
    expect(session.state.tray[entry.id]).toBeUndefined();
    expect(session.undo()).toBe(true);
    expect(session.state.tray[entry.id]).toBeDefined();
    expect(session.moves).toBe(0);
  });

  it("refuses to place a piece off the board", () => {
    const session = new BlockPuzzleSession({}, () => 0);
    const id = blockPuzzleCampaign.levels[0]?.data.trayPieces[0];
    expect(id).toBeDefined();
    if (!id) return;
    expect(session.place(id, 0, 0, 7, 7)).toBe(false);
    expect(session.state.tray[id]).toBeDefined();
  });

  it("counts down the three hints and then stops", () => {
    const session = new BlockPuzzleSession({}, () => 0);
    for (let used = 0; used < HINTS_PER_LEVEL; used += 1) {
      expect(session.hint(), `hint ${used + 1}`).not.toBeNull();
    }
    expect(session.remainingHints).toBe(0);
    expect(session.hint()).toBeNull();
  });

  it("solves as a cheat without recording the win", () => {
    const wins: WinResult[] = [];
    const session = new BlockPuzzleSession({ onWin: (result) => wins.push(result) }, () => 0);
    session.solveCheat();
    expect(session.over).toBe(true);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.cheated).toBe(true);
  });

  it("moves to the next level", () => {
    const session = new BlockPuzzleSession({}, () => 0);
    session.next();
    expect(session.levelIndex).toBe(2);
  });
});
