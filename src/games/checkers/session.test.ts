// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { movesFor } from "./logic";
import { CheckersSession } from "./session";

describe("checkers session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts the campaign on the first level with Red to move", () => {
    const session = new CheckersSession();
    expect(session.mode).toBe("campaign");
    expect(session.levelIndex).toBe(1);
    expect(session.turn).toBe("r");
    expect(session.humanTurn).toBe(true);
    expect(session.needsAi).toBe(false);
    expect(session.levelLabel).toBe("1/100");
  });

  it("plays a human move, answers with the AI and can undo", () => {
    const session = new CheckersSession({}, () => 0.5);
    session.startMode("bot");
    const humanMove = movesFor(session.state).list[0];
    expect(humanMove).toBeDefined();
    if (!humanMove) return;
    expect(session.applyMove(humanMove.f, humanMove.t)).toBe(true);
    expect(session.needsAi).toBe(true);

    const aiTurn = session.chooseAiTurn();
    expect(aiTurn).not.toBeNull();
    if (aiTurn) {
      for (const step of aiTurn.steps) session.applyMove(step.f, step.t, true);
    }
    expect(session.humanTurn).toBe(true);

    expect(session.undo()).toBe(true);
    expect(session.humanTurn).toBe(true);
  });

  it("cycles campaign, bot and 2-player modes", () => {
    const session = new CheckersSession();
    expect(session.cycleMode()).toBe("bot");
    expect(session.modeLabel).toBe("vs Bot 1200");
    expect(session.cycleMode()).toBe("local");
    expect(session.isHumanColor("b")).toBe(true);
    expect(session.cycleMode()).toBe("campaign");
    expect(session.isHumanColor("b")).toBe(false);
  });

  it("cycles the Elo preset", () => {
    const session = new CheckersSession();
    session.startMode("bot");
    expect(session.elo).toBe(1200);
    expect(session.cycleElo()).toBe(1600);
    expect(session.aiConfig.depth).toBe(4);
  });

  it("applies the crown and instant-win cheats", () => {
    const results: string[] = [];
    const session = new CheckersSession({ onResult: (result) => results.push(result.title) });
    expect(session.cheatCrown()).toBe(true);
    expect(session.state.board.some((cell) => cell === "R")).toBe(true);
    expect(session.cheatWin()).toBe(true);
    expect(session.over).toBe(true);
    expect(results).toEqual(["Level cleared"]);
    expect(session.lastResult?.cheated).toBe(true);
  });

  it("removes enemy pieces with the remove cheat", () => {
    const session = new CheckersSession();
    session.toggleCheat("remove");
    const index = session.state.board.findIndex((cell) => cell === "b");
    expect(index).toBeGreaterThanOrEqual(0);
    expect(session.cheatRemove(index)).toBe(true);
    expect(session.state.board[index]).toBeNull();
    expect(session.capturedByRed).toBe(1);
  });

  it("selects and moves a piece through board taps", () => {
    const session = new CheckersSession();
    const move = movesFor(session.state).list[0];
    expect(move).toBeDefined();
    if (!move) return;
    expect(session.selectSquare(move.f)).toBe(false);
    expect(session.selected).toBe(move.f);
    expect(session.selectSquare(move.t)).toBe(true);
  });

  it("reports a hint move", () => {
    const session = new CheckersSession();
    const hint = session.showHint();
    expect(hint).not.toBeNull();
    expect(session.hint).toEqual(hint);
    session.clearHint();
    expect(session.hint).toBeNull();
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.checkers",
      JSON.stringify({ schema: 1, unlocked: 9, lastLevel: 9, best: { 9: { moves: 11 } } }),
    );
    const session = new CheckersSession();
    expect(session.levelIndex).toBe(9);
    session.startMode("bot");
    expect(session.mode).toBe("bot");

    session.newGame();
    expect(session.mode).toBe("campaign");
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestMoves).toBeNull();
    expect(session.over).toBe(false);

    const saved = JSON.parse(localStorage.getItem("gamespace.v2.checkers") ?? "{}") as {
      unlocked?: number;
      lastLevel?: number;
      best?: object;
    };
    expect(saved.unlocked).toBe(1);
    expect(saved.lastLevel).toBe(1);
    expect(saved.best).toEqual({});
  });
});
