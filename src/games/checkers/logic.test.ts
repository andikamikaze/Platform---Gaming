import { describe, expect, it } from "vitest";
import {
  BOARD_SIZE,
  CELL_COUNT,
  applySingleStep,
  bestTurnMove,
  chooseBotMove,
  countPieces,
  emptyBoard,
  finishTurn,
  freeMoves,
  initialState,
  jumpsFor,
  movesFor,
  mulberry32,
  parseBoard,
  standardBoard,
  stepsFor,
  turnMoves,
} from "./logic";

describe("checkers board", () => {
  it("parses the standard opening with 12 men per side", () => {
    const opening = standardBoard();
    expect(opening).toHaveLength(CELL_COUNT);
    expect(countPieces(opening)).toEqual({ red: 12, black: 12 });
    expect(opening[1]).toBe("b");
    expect(opening[62]).toBe("r");
    expect(opening[0]).toBeNull();
  });

  it("reads only the first 64 cells of a longer legacy string", () => {
    const parsed = parseBoard(`${"r".repeat(64)}bbbb`);
    expect(parsed).toHaveLength(CELL_COUNT);
    expect(parsed[63]).toBe("r");
    expect(parsed[0]).toBe("r");
  });

  it("ignores unknown characters", () => {
    const parsed = parseBoard("x".repeat(64));
    expect(countPieces(parsed)).toEqual({ red: 0, black: 0 });
  });
});

describe("checkers moves", () => {
  it("forces jumps over quiet steps", () => {
    const position = emptyBoard();
    position[29] = "b"; // row 3, col 5
    position[38] = "r"; // row 4, col 6

    const legal = movesFor({ board: position, turn: "r", chain: -1 });
    expect(legal.type).toBe("jump");
    expect(legal.forced).toEqual([38]);
    expect(legal.list).toEqual([{ f: 38, t: 20, mid: 29 }]);
  });

  it("chains a double jump and counts both captures", () => {
    const position = emptyBoard();
    position[42] = "r";
    position[35] = "b";
    position[21] = "b";

    let state = initialState(position, "r");
    const first = movesFor(state).list.find((move) => move.f === 42 && move.t === 28);
    expect(first).toMatchObject({ f: 42, t: 28, mid: 35 });
    if (!first) return;

    state = applySingleStep(state, first);
    expect(state.chain).toBe(28);
    expect(state.turn).toBe("r");
    expect(state.capturedByRed).toBe(1);

    const second = movesFor(state).list[0];
    expect(second).toMatchObject({ f: 28, t: 14, mid: 21 });
    if (!second) return;
    state = applySingleStep(state, second);
    expect(state.chain).toBe(-1);
    expect(state.turn).toBe("b");
    expect(state.capturedByRed).toBe(2);
  });

  it("enumerates whole jump chains for the search", () => {
    const position = emptyBoard();
    position[42] = "r";
    position[35] = "b";
    position[21] = "b";
    const turns = turnMoves(position, "r");
    expect(turns.type).toBe("jump");
    expect(turns.list).toHaveLength(1);
    expect(turns.list[0]?.steps).toHaveLength(2);
  });

  it("crowns a man that reaches the far row", () => {
    const position = emptyBoard();
    position[10] = "r"; // row 1, col 2
    position[56] = "b";
    const state = initialState(position, "r");
    const step = stepsFor(position, 10).find((move) => move.t === 1);
    expect(step).toBeDefined();
    if (!step) return;
    const next = applySingleStep(state, step);
    expect(next.board[1]).toBe("R");
    expect(next.turn).toBe("b");
    expect(next.quiet).toBe(0);
  });

  it("lets kings move and jump in all four directions", () => {
    const position = emptyBoard();
    position[27] = "R";
    expect(stepsFor(position, 27)).toHaveLength(4);
    position[18] = "b";
    const jumps = jumpsFor(position, 27);
    expect(jumps.some((move) => move.mid === 18 && move.t === 9)).toBe(true);
  });

  it("only lets men move forward", () => {
    const red = emptyBoard();
    red[36] = "r";
    expect(stepsFor(red, 36).map((move) => move.t).sort()).toEqual([27, 29]);
    const black = emptyBoard();
    black[36] = "b";
    expect(stepsFor(black, 36).map((move) => move.t).sort()).toEqual([43, 45]);
  });

  it("declares a blocked side the loser", () => {
    const position = emptyBoard();
    position[0] = "r";
    position[62] = "b"; // bottom-right corner: a man cannot move off the board
    const next = finishTurn(initialState(position, "r"));
    expect(next.result).toEqual({ winner: "r", reason: "blocked" });
  });

  it("declares a capture win when the enemy has no pieces", () => {
    const position = emptyBoard();
    position[0] = "r";
    const next = finishTurn(initialState(position, "r"));
    expect(next.result).toEqual({ winner: "r", reason: "captured" });
  });

  it("draws after 80 quiet moves", () => {
    const position = emptyBoard();
    position[36] = "R";
    position[0] = "B";
    const state = { ...initialState(position, "r"), quiet: 79 };
    const step = stepsFor(position, 36)[0];
    expect(step).toBeDefined();
    if (!step) return;
    const next = applySingleStep(state, step);
    expect(next.result).toEqual({ winner: null, reason: "draw" });
  });

  it("offers free movement only through the cheat helper", () => {
    const position = standardBoard();
    const free = freeMoves(position, "r");
    expect(free.type).toBe("free");
    expect(free.list.length).toBeGreaterThan(0);
    for (const move of free.list) {
      const target = move.t;
      expect(position[target]).toBeNull();
      expect(((target >> 3) + (target & 7)) % 2).toBe(1);
    }
  });
});

describe("checkers AI", () => {
  it("is deterministic with a seeded RNG and a fixed clock", () => {
    const opening = standardBoard();
    const config = { depth: 2, noise: 0, rand: 0, ms: 0 };
    const first = chooseBotMove(opening, "b", config, mulberry32(7), () => 0);
    const second = chooseBotMove(opening, "b", config, mulberry32(7), () => 0);
    expect(first).toEqual(second);
    expect(first?.steps.length).toBeGreaterThan(0);
  });

  it("returns a legal hint move", () => {
    const opening = standardBoard();
    const hint = bestTurnMove(opening, "r", 2);
    expect(hint).not.toBeNull();
    if (!hint) return;
    const legal = turnMoves(opening, "r").list;
    expect(legal.some((move) => JSON.stringify(move) === JSON.stringify(hint))).toBe(true);
  });

  it("returns null when the side has no moves", () => {
    const position = emptyBoard();
    position[0] = "r";
    position[62] = "b";
    expect(chooseBotMove(position, "b", { depth: 2, noise: 0, rand: 0, ms: 0 })).toBeNull();
  });
});

describe("checkers geometry", () => {
  it("keeps board indexes row-major on an 8x8 grid", () => {
    expect(BOARD_SIZE).toBe(8);
    expect(CELL_COUNT).toBe(64);
  });
});
