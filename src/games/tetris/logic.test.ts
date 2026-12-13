import { describe, expect, it } from "vitest";
import {
  COLS,
  PIECE_TYPES,
  type TetrisLevelDef,
  applyGarbageRows,
  botPlan,
  collide,
  createBag,
  drawBag,
  dropY,
  emptyBoard,
  isLevelSolvable,
  levelProblems,
  rotateCCW,
  rotateCW,
  rotated,
  scoreFor,
  spawnPiece,
  tickMsFor,
  wellColumn,
} from "./logic";

function level(overrides: Partial<TetrisLevelDef> = {}): TetrisLevelDef {
  return {
    name: "Test",
    seed: 1234,
    garbage: [],
    goal: 3,
    tick: 800,
    objective: { type: "clear" },
    ...overrides,
  };
}

describe("tetris logic", () => {
  it("rotates matrices clockwise and back", () => {
    const matrix = [
      [0, 1, 0],
      [1, 1, 1],
    ];
    const cw = rotateCW(matrix);
    expect(cw).toEqual([
      [1, 0],
      [1, 1],
      [1, 0],
    ]);
    expect(rotateCCW(cw)).toEqual(matrix);
    expect(rotated(matrix, 4)).toEqual(matrix);
  });

  it("detects walls, floor and stacked cells", () => {
    const board = emptyBoard();
    const matrix = [[1]];
    expect(collide(board, matrix, -1, 0)).toBe(true);
    expect(collide(board, matrix, COLS, 0)).toBe(true);
    expect(collide(board, matrix, 0, 20)).toBe(true);
    expect(collide(board, matrix, 0, 19)).toBe(false);
    const row = board[19];
    if (row) row[3] = { t: "I" };
    expect(collide(board, matrix, 3, 19)).toBe(true);
    expect(collide(board, matrix, 0, -5)).toBe(false);
  });

  it("drops to the lowest legal row", () => {
    const board = emptyBoard();
    const row = board[19];
    if (row) row[2] = { t: "G" };
    expect(dropY(board, [[1]], 2, 0)).toBe(18);
    expect(dropY(board, [[1]], 5, 0)).toBe(19);
  });

  it("centres a spawned piece", () => {
    const piece = spawnPiece("T", 1);
    expect(piece.x).toBe(3);
    expect(piece.y).toBe(0);
    expect(piece.t).toBe("T");
  });

  it("draws deterministic 7-bags per seed", () => {
    const a = createBag(99);
    const b = createBag(99);
    const c = createBag(100);
    const first = Array.from({ length: 14 }, () => drawBag(a));
    expect(first).toEqual(Array.from({ length: 14 }, () => drawBag(b)));
    expect(first).not.toEqual(Array.from({ length: 14 }, () => drawBag(c)));
    for (const type of PIECE_TYPES) expect(first.slice(0, 7)).toContain(type);
  });

  it("plays the opening pieces in order", () => {
    const bag = createBag(7, "IOT");
    expect([drawBag(bag), drawBag(bag), drawBag(bag)]).toEqual(["I", "O", "T"]);
  });

  it("restricts easy bags to the friendly pieces", () => {
    const bag = createBag(5, "", true);
    const allowed = new Set(["I", "O", "T", "L", "J"]);
    expect(allowed.has(drawBag(bag))).toBe(true);
    for (let i = 0; i < 20; i += 1) expect(allowed.has(drawBag(bag))).toBe(true);
  });

  it("scores line clears by level", () => {
    expect(scoreFor(0, 1)).toBe(0);
    expect(scoreFor(1, 1)).toBe(100);
    expect(scoreFor(2, 1)).toBe(300);
    expect(scoreFor(4, 1)).toBe(800);
    expect(scoreFor(4, 5)).toBe(4000);
  });

  it("ramps gravity with cleared lines", () => {
    const def = level({ tick: 500 });
    expect(tickMsFor(def, 0)).toBe(500);
    expect(tickMsFor(def, 20)).toBe(480);
    expect(tickMsFor(def, 100)).toBe(460);
    expect(tickMsFor(level({ tick: 100 }), 100)).toBe(75);
  });

  it("applies garbage rows at the bottom", () => {
    const board = emptyBoard();
    applyGarbageRows(board, ["#########.", "########.."]);
    expect(board[18]?.[9]).toBeNull();
    expect(board[18]?.[8]).not.toBeNull();
    expect(board[19]?.[8]).toBeNull();
    expect(board[19]?.[9]).toBeNull();
    expect(board[17]?.[0]).toBeNull();
  });

  it("finds a well column common to every garbage row", () => {
    expect(wellColumn([])).toBe(0);
    expect(wellColumn(["#########.", "#########."])).toBe(9);
    expect(wellColumn(["##.####.##"])).toBe(2);
    expect(wellColumn(["#########."])).toBe(9);
    expect(wellColumn(["##########"])).toBe(-1);
  });

  it("validates level structure and solvability", () => {
    expect(levelProblems(level())).toEqual([]);
    expect(isLevelSolvable(level())).toBe(true);
    expect(isLevelSolvable(level({ goal: 0 }))).toBe(false);
    expect(isLevelSolvable(level({ garbage: ["##########"] }))).toBe(false);
    expect(levelProblems(level({ opening: "IX" }))).not.toEqual([]);
    expect(levelProblems(level({ garbage: ["###"] }))).not.toEqual([]);
    expect(levelProblems(level({ tick: 10 }))).not.toEqual([]);
  });

  it("plans a legal bot placement", () => {
    const board = emptyBoard();
    const piece = spawnPiece("L", 2);
    const plan = botPlan(board, piece, () => 0.5);
    expect(plan.rot).toBeGreaterThanOrEqual(0);
    expect(plan.rot).toBeLessThan(4);
    const matrix = rotated(piece.m, plan.rot);
    expect(collide(board, matrix, plan.x, -4)).toBe(false);
  });
});
