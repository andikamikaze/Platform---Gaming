// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { type Card, type Suit } from "./logic";
import { SolitaireSession, type SolitaireResult } from "./session";

const KEY = "gamespace.v2.solitaire";

beforeEach(() => {
  localStorage.clear();
});

function card(s: Suit, r: number, up = true): Card {
  return { s, r, up };
}

function makeSession(): { session: SolitaireSession; advance: (ms: number) => void; hud: () => number } {
  let now = 0;
  let hudCalls = 0;
  const session = new SolitaireSession(
    { onHud: () => { hudCalls += 1; } },
    () => now,
  );
  return { session, advance: (ms) => { now += ms; }, hud: () => hudCalls };
}

describe("solitaire session", () => {
  it("starts silently so the scene can assign itself before HUD updates", () => {
    const { session, hud } = makeSession();
    expect(session.levelIndex).toBe(1);
    expect(session.over).toBe(false);
    expect(hud()).toBe(0);
  });

  it("draws, alternates the turn and lets the bot act on its clock", () => {
    const { session, advance } = makeSession();
    const stockBefore = session.board.stock.length;
    expect(session.drawOrRecycle()).toBe(true);
    expect(session.board.stock.length).toBe(stockBefore - 1);
    expect(session.match.turn).toBe(1);

    const botMoves = session.botBoard.moves;
    advance(300);
    session.tick();
    expect(session.botBoard.moves).toBe(botMoves); // not due yet
    advance(500);
    session.tick();
    expect(session.botBoard.moves).toBeGreaterThan(botMoves);
    expect(session.match.turn).toBe(0);
  });

  it("freezes the bot clock while paused", () => {
    const { session, advance } = makeSession();
    session.drawOrRecycle();
    session.pause(true);
    advance(5000);
    session.tick();
    expect(session.botBoard.moves).toBe(0);
    session.pause(false);
    advance(700);
    session.tick();
    expect(session.botBoard.moves).toBeGreaterThan(0);
  });

  it("undoes the last action and flags the run as cheated", () => {
    const { session } = makeSession();
    const stockBefore = session.board.stock.length;
    session.drawOrRecycle();
    expect(session.canUndo).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.board.stock.length).toBe(stockBefore);
    expect(session.match.turn).toBe(0);
    expect(session.cheated).toBe(true);
  });

  it("reveals hidden cards and toggles the opponent board", () => {
    const { session } = makeSession();
    expect(session.board.cols.flat().some((card) => !card.up)).toBe(true);
    session.revealAll();
    expect(session.board.cols.flat().every((card) => card.up)).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.opponentOpen).toBe(false);
    session.toggleOpponent();
    expect(session.opponentOpen).toBe(true);
  });

  it("loads levels from the legacy seed table and advances", () => {
    const { session } = makeSession();
    session.load(100);
    expect(session.levelIndex).toBe(100);
    expect(session.match.seed).toBe(100);
    session.next();
    expect(session.levelIndex).toBe(101);
    session.restart();
    expect(session.levelIndex).toBe(101);
  });

  it("selects a column run and reports a hint", () => {
    const { session } = makeSession();
    const hint = session.hintMove();
    expect(hint).not.toBeNull();
    // Any top face-up card is selectable.
    const c = session.board.cols.findIndex((col) => col.length > 0 && col[col.length - 1]?.up);
    expect(c).toBeGreaterThanOrEqual(0);
    expect(session.selectColumn(c, session.board.cols[c]!.length - 1)).toBe(true);
    expect(session.selected?.cards).toHaveLength(1);
  });

  it("reports the result dialog data when the foundations complete", () => {
    const results: SolitaireResult[] = [];
    const session = new SolitaireSession({ onResult: (result) => results.push(result) }, () => 0);
    session.board.found = [
      Array.from({ length: 12 }, (_, i) => card(0, i + 1)),
      Array.from({ length: 12 }, (_, i) => card(1, i + 1)),
      Array.from({ length: 12 }, (_, i) => card(2, i + 1)),
      Array.from({ length: 12 }, (_, i) => card(3, i + 1)),
    ];
    session.board.cols[0] = [card(0, 13)];
    session.board.cols[1] = [card(1, 13)];
    session.board.cols[2] = [card(2, 13)];
    session.board.cols[3] = [card(3, 13)];

    session.collectFoundations();

    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(results[0]?.myFound).toBe(52);
    expect(session.over).toBe(true);
  });

  it("unlocks the next level after a clean win", () => {
    const results: SolitaireResult[] = [];
    const session = new SolitaireSession({ onResult: (result) => results.push(result) }, () => 0);
    session.match = { ...session.match, phase: "over", winner: 0, reason: "Completed." };
    (session as unknown as { finish: () => void }).finish();

    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(session.unlocked).toBe(2);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, level: 9, unlocked: 12 }));
    const { session } = makeSession();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(12);
    session.drawOrRecycle();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.match.turn).toBe(0);
    expect(session.canUndo).toBe(false);
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      unlocked?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.unlocked).toBe(1);
  });
});
