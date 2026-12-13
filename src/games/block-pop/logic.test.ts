import { describe, expect, it } from "vitest";
import {
  CELL_COUNT,
  COLS,
  type Board,
  type BlockPopGoal,
  type BlockPopState,
  type Cell,
  type ColorId,
  applyTap,
  candidateMoves,
  createSeededRandom,
  createState,
  emptyCollected,
  findHintGroup,
  floodGroup,
  goalsMet,
  greedyRun,
  hasValidMove,
  powerForGroup,
  replaySolution,
  scoreForGroup,
  shuffleBoard,
  solveLevel,
  starRating,
} from "./logic";

const CODES: Record<string, ColorId> = {
  r: "red",
  y: "yellow",
  b: "blue",
  g: "green",
  p: "purple",
};

function boardFromRows(rows: readonly string[]): Board {
  const board: Board = new Array<Cell | null>(CELL_COUNT).fill(null);
  rows.forEach((row, r) => {
    [...row].forEach((code, c) => {
      const color = CODES[code];
      if (!color) return;
      board[r * COLS + c] = { color, power: null };
    });
  });
  return board;
}

function stateFromBoard(board: Board, moves = 10): BlockPopState {
  return { board, score: 0, moves, collected: emptyCollected() };
}

const sorted = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b);

describe("block-pop rules", () => {
  it("floods orthogonal same-color groups and ignores gaps", () => {
    const board = boardFromRows(["rr...r...", "r....r...", ".....r..."]);
    expect(sorted(floodGroup(board, 0))).toEqual([0, 1, 9]);
    expect(sorted(floodGroup(board, 5))).toEqual([5, 14, 23]);
    expect(floodGroup(board, 2)).toEqual([]);
  });

  it("excludes power cells from color groups", () => {
    const board = boardFromRows(["rr.......", "r........"]);
    board[1] = { color: "red", power: "bomb" };
    expect(sorted(floodGroup(board, 0))).toEqual([0, 9]);
  });

  it("detects valid moves and picks the biggest hint group", () => {
    expect(hasValidMove(boardFromRows(["r........"]))).toBe(false);
    expect(hasValidMove(boardFromRows(["rr......."]))).toBe(true);

    const board = boardFromRows(["rr...r...", "r....r...", ".....r..."]);
    const hint = findHintGroup(board);
    expect(hint).toHaveLength(3);
    expect(hint).toContain(0);
  });

  it("falls back to a power-up when no group is poppable", () => {
    const board = boardFromRows(["r........"]);
    board[40] = { color: "blue", power: "rainbow" };
    expect(findHintGroup(board)).toEqual([40]);
  });

  it("keeps the legacy score and power thresholds", () => {
    expect(scoreForGroup(2)).toBe(20);
    expect(scoreForGroup(4)).toBe(60);
    expect(scoreForGroup(6)).toBe(120);
    expect(scoreForGroup(8)).toBe(240);
    expect(scoreForGroup(10)).toBe(400);
    expect(powerForGroup(5)).toBeNull();
    expect(powerForGroup(6)).toBe("rocket");
    expect(powerForGroup(8)).toBe("bomb");
    expect(powerForGroup(10)).toBe("rainbow");
  });

  it("creates deterministic starting boards from a seed", () => {
    const first = createState({ moves: 10, colors: 4, seed: 101 });
    const second = createState({ moves: 10, colors: 4, seed: 101 });
    const other = createState({ moves: 10, colors: 4, seed: 102 });
    expect(first.state.board).toEqual(second.state.board);
    expect(first.rng).toEqual(second.rng);
    expect(other.state.board).not.toEqual(first.state.board);
    expect(hasValidMove(first.state.board)).toBe(true);
  });

  it("pops a group, scores it, collects colors and collapses the board", () => {
    const state = stateFromBoard(boardFromRows(["rrr......"]), 4);
    const outcome = applyTap(state, createSeededRandom(7), 0, 3);
    expect(outcome.kind).toBe("pop");
    expect(sorted(outcome.cells)).toEqual([0, 1, 2]);
    expect(outcome.gained).toBe(30);
    expect(state.score).toBe(30);
    expect(state.moves).toBe(3);
    expect(state.collected.red).toBe(3);
    expect(state.board.every((cell) => cell !== null)).toBe(true);
  });

  it("ignores single blocks and empty cells without spending a move", () => {
    const state = stateFromBoard(boardFromRows(["r........"]), 4);
    const single = applyTap(state, createSeededRandom(1), 0, 3);
    expect(single.kind).toBe("none");
    expect(single.reason).toBe("single");
    const empty = applyTap(state, createSeededRandom(1), 8, 3);
    expect(empty.kind).toBe("none");
    expect(empty.reason).toBe("empty");
    expect(state.moves).toBe(4);
  });

  it("uses a rocket power-up to clear a full row", () => {
    const board: Board = new Array<Cell | null>(CELL_COUNT)
      .fill(null)
      .map(() => ({ color: "red", power: null }));
    board[40] = { color: "blue", power: "rocket" };
    const state = stateFromBoard(board, 3);
    const outcome = applyTap(state, createSeededRandom(3), 40, 3);
    expect(outcome.kind).toBe("power");
    expect(outcome.power).toBe("rocket");
    expect(outcome.cells).toHaveLength(9);
    expect(outcome.cells.every((index) => Math.floor(index / COLS) === 4)).toBe(true);
    expect(state.score).toBe(8 * 10 + 30);
    expect(state.moves).toBe(2);
  });

  it("lists one candidate per distinct group plus power cells", () => {
    const board = boardFromRows(["rr...r...", "r....r...", ".....r..."]);
    const moves = candidateMoves(board);
    expect(moves).toHaveLength(2);
    expect(moves[0]?.size).toBe(3);
    board[40] = { color: "blue", power: "bomb" };
    expect(candidateMoves(board)).toHaveLength(3);
  });

  it("shuffles until at least one move exists", () => {
    const board = boardFromRows(["r........"]);
    shuffleBoard(board, 3, createSeededRandom(5));
    expect(hasValidMove(board)).toBe(true);
  });

  it("tracks goals, stars and completion", () => {
    const goals: BlockPopGoal[] = [
      { type: "score", value: 100 },
      { type: "collect", color: "red", value: 5 },
    ];
    const state: BlockPopState = {
      board: [],
      score: 100,
      moves: 3,
      collected: { ...emptyCollected(), red: 5 },
    };
    expect(goalsMet(goals, state)).toBe(true);
    state.collected.red = 4;
    expect(goalsMet(goals, state)).toBe(false);

    const scoreGoal: BlockPopGoal[] = [{ type: "score", value: 100 }];
    const scored = (value: number): BlockPopState => ({ ...state, score: value });
    expect(starRating(scoreGoal, scored(99))).toBe(0);
    expect(starRating(scoreGoal, scored(100))).toBe(1);
    expect(starRating(scoreGoal, scored(150))).toBe(2);
    expect(starRating(scoreGoal, scored(200))).toBe(3);

    const collectOnly: BlockPopGoal[] = [{ type: "collect", color: "red", value: 2 }];
    expect(starRating(collectOnly, { ...state, collected: { ...emptyCollected(), red: 2 } })).toBe(3);
  });

  it("solves a level and the returned path replays with the real rules", () => {
    const level = { moves: 6, colors: 2, seed: 42, goals: [{ type: "score", value: 100 }] as BlockPopGoal[] };
    const path = solveLevel(level, { beamWidth: 16 });
    expect(path).not.toBeNull();
    const replay = replaySolution(level, path ?? []);
    expect(replay.ok).toBe(true);
    expect(replay.wonAtMove).not.toBeNull();
  });

  it("keeps the greedy generator run deterministic", () => {
    const first = greedyRun({ moves: 5, colors: 3, seed: 9 });
    const second = greedyRun({ moves: 5, colors: 3, seed: 9 });
    expect(first.path).toEqual(second.path);
    expect(first.state).toEqual(second.state);
    expect(first.path.length).toBeGreaterThan(0);
  });
});
