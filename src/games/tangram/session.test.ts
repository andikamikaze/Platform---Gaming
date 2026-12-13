import { describe, expect, it } from "vitest";
import { TangramSession } from "./session";

describe("tangram session", () => {
  it("starts on level 1 with unique tray slots", () => {
    const session = new TangramSession({}, () => 0);
    expect(session.levelIndex).toBe(1);
    expect(session.pieces.length).toBeGreaterThan(0);
    const slots = session.pieces.map((piece) => piece.traySlot);
    expect(new Set(slots).size).toBe(slots.length);
    expect(session.pieces.every((piece) => piece.inTray)).toBe(true);
    expect(session.hintsLeft).toBe(3);
  });

  it("rotates a selected piece and undoes it", () => {
    const session = new TangramSession({}, () => 0);
    const piece = session.pieces[0];
    expect(piece).toBeDefined();
    if (!piece) return;
    session.select(piece.id);
    const before = piece.rot;
    session.rotateSelected(1);
    expect(piece.rot).not.toBe(before);
    expect(session.undo()).toBe(true);
    expect(piece.rot).toBe(before);
    expect(session.undo()).toBe(false);
  });

  it("spends hints and flags a cheat solve", () => {
    const wins: number[] = [];
    const session = new TangramSession({ onWin: (result) => wins.push(result.level) }, () => 0);
    expect(session.hint()).not.toBeNull();
    expect(session.hintsLeft).toBe(2);
    session.solveCheat();
    expect(session.solved).toBe(true);
    expect(session.cheated).toBe(true);
    expect(wins).toEqual([1]);
  });

  it("jumps into the endless generator past level 100", () => {
    const session = new TangramSession({}, () => 0);
    session.jumpToLevel(101);
    expect(session.levelIndex).toBe(101);
    expect(session.level.pack).toBe("endless");
    expect(session.pieces.length).toBeGreaterThanOrEqual(4);
  });
});
