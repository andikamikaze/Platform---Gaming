import { describe, expect, it } from "vitest";
import { COLS } from "./logic";
import { type TetrisResult, TetrisSession } from "./session";

function fillBottomRowExcept(session: TetrisSession, hole: number): void {
  const row = session.players[0].board[19];
  if (!row) throw new Error("missing bottom row");
  for (let x = 0; x < COLS; x += 1) if (x !== hole) row[x] = { t: "G" };
}

function forceSingleBlock(session: TetrisSession, x: number, y: number): void {
  session.players[0].piece = { t: "I", m: [[1]], x, y, id: 999 };
}

describe("tetris session", () => {
  it("does not emit HUD events from the constructor", () => {
    let hud = 0;
    new TetrisSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
  });

  it("slides the piece to a hovered column", () => {
    const session = new TetrisSession();
    forceSingleBlock(session, 4, 0);
    expect(session.slideTo(0, 0)).toBe(true);
    expect(session.players[0].piece?.x).toBe(0);
    expect(session.slideTo(0, 9)).toBe(true);
    expect(session.players[0].piece?.x).toBe(9);
    expect(session.slideTo(0, 9)).toBe(false);
  });

  it("clears a line, scores it and spawns the next piece", () => {
    const session = new TetrisSession();
    fillBottomRowExcept(session, 0);
    forceSingleBlock(session, 0, 18);
    session.hardDrop(0);
    expect(session.players[0].dropping).toBe(true);
    session.update(100);
    expect(session.players[0].clearing).toEqual([19]);
    session.update(250);
    expect(session.players[0].score).toBe(100 + 2);
    expect(session.players[0].lines).toBe(1);
    expect(session.players[0].clearing).toBeNull();
    expect(session.players[0].piece).not.toBeNull();
  });

  it("completes the level at the goal and unlocks the next one", () => {
    const results: TetrisResult[] = [];
    const session = new TetrisSession({ onResult: (result) => results.push(result) });
    session.players[0].linesLevel = session.goal - 1;
    fillBottomRowExcept(session, 0);
    forceSingleBlock(session, 0, 18);
    session.hardDrop(0);
    session.update(100);
    session.update(250);
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(0);
    expect(session.unlocked).toBe(2);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.levelComplete).toBe(true);
    expect(session.bestScore).toBeGreaterThan(0);
  });

  it("freezes gravity while paused", () => {
    const session = new TetrisSession();
    const piece = session.players[0].piece;
    const y = piece?.y;
    session.setFrozen(true);
    session.update(5000);
    expect(session.players[0].piece?.y).toBe(y);
    session.setFrozen(false);
  });

  it("tracks cheats and keeps the run flagged", () => {
    const session = new TetrisSession();
    expect(session.toggleCheat("slow")).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.cheats.slow).toBe(true);
    session.disableCheats();
    expect(session.cheats.slow).toBe(false);
    expect(session.cheated).toBe(true);
  });

  it("clears the bottom row through the cheat action", () => {
    const session = new TetrisSession();
    fillBottomRowExcept(session, 3);
    expect(session.cheatAction("clearRow")).toBe(true);
    expect(session.players[0].clearing).toEqual([19]);
    session.update(250);
    expect(session.players[0].lines).toBe(0);
    expect(session.cheated).toBe(true);
  });

  it("clears every occupied row through the clear-all cheat", () => {
    const session = new TetrisSession();
    const player = session.players[0];
    for (const row of player.board) row.fill(null);
    player.board[18] = Array.from({ length: COLS }, () => ({ t: "G" as const }));
    player.board[19] = Array.from({ length: COLS }, () => ({ t: "G" as const }));
    expect(session.cheatAction("clearAll")).toBe(true);
    expect(player.clearing).toEqual([18, 19]);
    session.update(250);
    expect(player.board.every((row) => row.every((cell) => !cell))).toBe(true);
    expect(player.lines).toBe(0);
    expect(session.cheated).toBe(true);
  });

  it("runs a VS Bot duel with two boards and a working bot", () => {
    const session = new TetrisSession({}, { random: () => 0.5 });
    session.setMode("duel");
    expect(session.twoBoards).toBe(true);
    expect(session.phase).toBe("count");
    session.update(2500);
    expect(session.phase).toBe("playing");
    for (let frame = 0; frame < 3000 && session.phase === "playing"; frame += 1) {
      session.update(16);
    }
    const bot = session.players[1];
    expect(bot.board.some((row) => row.some((cell) => cell))).toBe(true);
  });

  it("offers a hint for the current piece", () => {
    const session = new TetrisSession();
    const plan = session.hintPlan();
    expect(plan).not.toBeNull();
    expect(plan?.pieceId).toBe(session.players[0].piece?.id);
    expect(plan?.x).toBeGreaterThanOrEqual(-3);
    expect(plan?.x).toBeLessThan(COLS);
  });

  it("wipes progress and returns to level 1 on new game", () => {
    const session = new TetrisSession();
    session.players[0].linesLevel = session.goal - 1;
    fillBottomRowExcept(session, 0);
    forceSingleBlock(session, 0, 18);
    session.hardDrop(0);
    session.update(100);
    session.update(250);
    expect(session.unlocked).toBe(2);
    expect(session.bestScore).toBeGreaterThan(0);
    session.setMode("duel");
    expect(session.twoBoards).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.phase).toBe("playing");
    expect(session.twoBoards).toBe(false);
    expect(session.players[0].score).toBe(0);
  });

  it("returns to solo mode after a duel", () => {
    const session = new TetrisSession({}, { random: () => 0.5 });
    session.setMode("duel");
    session.setMode("solo");
    expect(session.twoBoards).toBe(false);
    expect(session.players[1].board.every((row) => row.every((cell) => !cell))).toBe(true);
  });
});
