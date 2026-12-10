import { describe, expect, it } from "vitest";
import {
  type BlockPaintBoard,
  type PaintState,
  applySlide,
  bestMove,
  boardFromSpec,
  canPaint,
  corridorLevel,
  generateEndlessLevel,
  generateLevel,
  mulberry32,
  paintedCount,
  slide,
  solveBoard,
  solveRoute,
} from "./logic";

function initialState(board: BlockPaintBoard): PaintState {
  const painted = new Array<number>(board.width * board.height).fill(0);
  painted[board.start] = 1;
  return {
    board,
    puck: { x: board.start % board.width, y: Math.floor(board.start / board.width) },
    painted,
  };
}

describe("block-paint logic", () => {
  it("builds boards from specs, dropping duplicate and out-of-bounds walls", () => {
    const board = boardFromSpec({
      width: 3,
      height: 3,
      start: { x: 0, y: 0 },
      walls: [
        { x: 5, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ],
    });
    expect(board.walls).toEqual([0]);
    expect(board.free).toBe(8);
    // (0,0) is a wall, so the start falls back to the first open cell.
    expect(board.start).toBe(1);
  });

  it("slides until a wall or the edge and reports the crossed path", () => {
    const cells = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const edge = slide(cells, { x: 1, y: 0 }, "right");
    expect(edge.stop).toEqual({ x: 3, y: 0 });
    expect(edge.path).toHaveLength(3);
    expect(edge.moved).toBe(true);

    const blocked = [...cells];
    blocked[0] = [0, 0, 1, 0];
    const hit = slide(blocked, { x: 1, y: 0 }, "right");
    expect(hit.stop).toEqual({ x: 1, y: 0 });
    expect(hit.moved).toBe(false);

    const stopBefore = slide(cells, { x: 0, y: 0 }, "right", { x: 2, y: 0 });
    expect(stopBefore.stop).toEqual({ x: 1, y: 0 });
  });

  it("proves simple boards solvable and detects sealed pucks", () => {
    const line: BlockPaintBoard = { width: 1, height: 2, walls: [], start: 0, free: 2 };
    expect(solveBoard(line).ok).toBe(true);

    const split: BlockPaintBoard = { width: 3, height: 1, walls: [1], start: 0, free: 2 };
    expect(solveBoard(split).ok).toBe(false);
    const state = initialState(split);
    expect(canPaint(state)).toBe(false);
  });

  it("suggests a deterministic painting move", () => {
    const board: BlockPaintBoard = { width: 2, height: 1, walls: [], start: 0, free: 2 };
    const state = initialState(board);
    const first = bestMove(state);
    const second = bestMove(state);
    expect(first).toEqual(second);
    expect(first?.dir).toBe("right");
    expect(first?.gain).toBe(1);
  });

  it("returns a route that clears the board when replayed", () => {
    for (const board of [
      { width: 1, height: 2, walls: [], start: 0, free: 2 },
      corridorLevel(5, 5),
      generateLevel(5, 5, 4, mulberry32(42)),
    ]) {
      let state = initialState(board);
      const route = solveRoute(state);
      expect(route, `${board.width}x${board.height}`).not.toBeNull();
      for (const step of route ?? []) {
        const applied = applySlide(state, step.dir);
        expect(applied, step.dir).not.toBeNull();
        if (!applied) break;
        state = applied.state;
      }
      expect(paintedCount(state.painted)).toBe(board.free);
    }
  });

  it("keeps the endless generator deterministic and solvable", () => {
    for (const level of [101, 102, 111, 500]) {
      const first = generateEndlessLevel(level);
      const second = generateEndlessLevel(level);
      expect(first).toEqual(second);
      expect(solveBoard(first).ok, `level ${level}`).toBe(true);
    }
  });

  it("always ships a solvable corridor fallback", () => {
    expect(solveBoard(corridorLevel(4, 4)).ok).toBe(true);
    expect(solveBoard(corridorLevel(6, 5)).ok).toBe(true);
  });
});
