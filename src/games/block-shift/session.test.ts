import { beforeEach, describe, expect, it } from "vitest";
import { isWin } from "./logic";
import { BlockShiftSession } from "./session";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe("block shift session", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", { value: memoryStorage(), configurable: true });
  });

  it("does not emit HUD or result events from the constructor", () => {
    let hud = 0;
    let results = 0;
    new BlockShiftSession({ onHud: () => (hud += 1), onResult: () => (results += 1) });
    expect(hud).toBe(0);
    expect(results).toBe(0);
  });

  it("undoes a move and restores the board", () => {
    const session = new BlockShiftSession();
    const first = session.path[0];
    expect(first).toBeDefined();
    if (!first) return;
    const before = JSON.stringify(session.board);
    expect(session.applySteps(first.id, first.dr, first.dc, 1)).toBe(1);
    expect(session.moves).toBe(1);
    expect(session.undo()).toBe(true);
    expect(session.moves).toBe(0);
    expect(JSON.stringify(session.board)).toBe(before);
    expect(session.undo()).toBe(false);
  });

  it("records the best move count and unlocks the next level on a clean win", () => {
    const session = new BlockShiftSession();
    session.load(1);
    for (const move of session.level.solution) {
      session.applySteps(move.id, move.dr, move.dc, 1);
    }
    expect(session.winner).toBe(1);
    expect(isWin(session.board, session.mode)).toBe(true);
    expect(session.best).toBe(session.level.solution.length);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
  });

  it("loses when the move limit runs out", () => {
    const session = new BlockShiftSession();
    session.load(1);
    session.limit = 1;
    const move = session.hintMove();
    expect(move).not.toBeNull();
    if (!move) return;
    session.applySteps(move.id, move.dr, move.dc, 1);
    expect(session.winner).toBe(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.block-shift",
      JSON.stringify({ schema: 1, unlocked: 6, bestByLevel: { "2": 9 } }),
    );
    const session = new BlockShiftSession({}, () => 0);
    expect(session.levelIndex).toBe(6);
    expect(session.unlocked).toBe(6);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.moves).toBe(0);
    expect(session.winner).toBe(-1);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.block-shift") ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
