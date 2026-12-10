import { describe, expect, it } from "vitest";
import {
  BLOCKED,
  CITY,
  EMPTY,
  TRACK,
  TRACK_COST,
  buildCheck,
  buildTrack,
  clampLevel,
  connectedCities,
  createBoard,
  createBoardState,
  formatMoney,
  generateEndlessLevel,
  isLevelSolvable,
  levelLabel,
  levelProblems,
  minTrackCells,
  mulberry32,
  referenceRun,
  type RailwayLevelDef,
} from "./logic";
import { levelConfig } from "./levels";

function makeLevel(overrides: Partial<RailwayLevelDef> = {}): RailwayLevelDef {
  return {
    id: 1,
    name: "Test Line",
    cities: [[0, 0], [0, 2]],
    startCapital: 1000,
    targetMoney: 200,
    ai: { skill: 0.5, aggression: 0.5 },
    objective: "connect_all",
    modifiers: {},
    note: "",
    ...overrides,
  };
}

describe("railway-empire-tycoon rules", () => {
  it("clamps level numbers like the legacy helper", () => {
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(Number.NaN)).toBe(1);
    expect(clampLevel(42.9)).toBe(42);
    expect(clampLevel(99999)).toBe(9999);
  });

  it("produces the same mulberry32 sequence for the same seed", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("solves the minimum rail network with the Steiner reference solver", () => {
    expect(minTrackCells([[0, 0]])).toBe(0);
    expect(minTrackCells([[0, 0], [0, 2]])).toBe(1);
    expect(minTrackCells([[0, 0], [0, 2], [2, 0]])).toBe(2);
    expect(minTrackCells([[0, 0], [0, 2]], [[0, 1]])).toBe(3);
    expect(minTrackCells([[0, 0], [5, 5]], [[4, 5], [6, 5], [5, 4], [5, 6]])).toBeGreaterThanOrEqual(1e9);
  });

  it("keeps the legacy level table solvable under the reference run", () => {
    const level = levelConfig(1);
    const run = referenceRun(level);
    expect(run.parTracks).toBeGreaterThan(0);
    expect(run.parLeftover).toBe(level.startCapital - run.parTracks * TRACK_COST);
    expect(run.targetMet).toBe(true);
    expect(run.withinClaim).toBe(true);
    expect(isLevelSolvable(level)).toBe(true);
  });

  it("builds the board with cities and blocked cells", () => {
    const level = makeLevel({ cities: [[0, 0], [0, 2]], modifiers: { blocked: [[1, 1]] } });
    const grid = createBoard(level);
    expect(grid[0]?.[0]).toBe(CITY);
    expect(grid[0]?.[2]).toBe(CITY);
    expect(grid[1]?.[1]).toBe(BLOCKED);
    expect(grid[5]?.[5]).toBe(EMPTY);
  });

  it("counts cities connected through rails and cities", () => {
    const level = makeLevel({ cities: [[0, 0], [0, 2]] });
    const board = createBoardState(level);
    expect(connectedCities(board.grid, level.cities)).toBe(1);
    board.grid[0]![1] = TRACK;
    expect(connectedCities(board.grid, level.cities)).toBe(2);
  });

  it("accepts only empty cells next to the network that the budget can pay for", () => {
    const level = makeLevel({ cities: [[0, 0], [5, 5]], startCapital: TRACK_COST, targetMoney: 50 });
    const board = createBoardState(level);
    expect(buildCheck(board, 0, 1)).toBe("ok");
    expect(buildCheck(board, 3, 3)).toBe("disconnected");
    expect(buildCheck(board, 0, 0)).toBe("occupied");
    expect(buildCheck(board, -1, 0)).toBe("outside");
    board.budget = TRACK_COST - 1;
    expect(buildCheck(board, 0, 1)).toBe("budget");
  });

  it("settles wins and losses exactly like the legacy build action", () => {
    const winLevel = makeLevel({ cities: [[0, 0], [0, 1]], startCapital: 1000, targetMoney: 200 });
    const winBoard = createBoardState(winLevel);
    expect(buildTrack(winBoard, winLevel, 1, 0)).toBe("won");
    expect(winBoard.status).toBe("won");
    expect(winBoard.budget).toBe(900);
    expect(winBoard.tracks).toBe(1);

    const lowTarget = makeLevel({ cities: [[0, 0], [0, 2]], startCapital: 300, targetMoney: 250 });
    const lowBoard = createBoardState(lowTarget);
    expect(buildTrack(lowBoard, lowTarget, 0, 1)).toBe("lost-target");
    expect(lowBoard.status).toBe("lost");

    const broke = makeLevel({ cities: [[0, 0], [0, 5]], startCapital: 200, targetMoney: 100 });
    const brokeBoard = createBoardState(broke);
    expect(buildTrack(brokeBoard, broke, 1, 0)).toBe("built");
    expect(buildTrack(brokeBoard, broke, 2, 0)).toBe("lost-budget");
    expect(brokeBoard.status).toBe("lost");

    const targetBudget = makeLevel({ cities: [[0, 0], [0, 5]], startCapital: 350, targetMoney: 260 });
    const targetBoard = createBoardState(targetBudget);
    expect(buildTrack(targetBoard, targetBudget, 1, 0)).toBe("lost-target-budget");
  });

  it("rejects builds on blocked or occupied cells without charging", () => {
    const level = makeLevel({ cities: [[0, 0], [5, 5]], modifiers: { blocked: [[0, 1]] } });
    const board = createBoardState(level);
    expect(buildTrack(board, level, 0, 1)).toBe("invalid");
    expect(buildTrack(board, level, 0, 0)).toBe("invalid");
    expect(board.budget).toBe(level.startCapital);
    expect(board.tracks).toBe(0);
  });

  it("flags malformed levels", () => {
    expect(levelProblems(makeLevel())).toEqual([]);
    expect(levelProblems(makeLevel({ name: "" })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ cities: [[0, 0], [0, 0]] })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ cities: [[0, 0], [12, 0]] })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ modifiers: { blocked: [[0, 0]] } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ targetMoney: 0 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ startCapital: -1 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ ai: { skill: 2, aggression: 0.5 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ ai: { skill: 0.5, aggression: -1 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ targetMoney: 5000 })).length).toBeGreaterThan(0);
    expect(isLevelSolvable(makeLevel({ targetMoney: 5000 }))).toBe(false);

    const walled = makeLevel({
      cities: [[0, 0], [5, 5]],
      modifiers: { blocked: [[4, 5], [6, 5], [5, 4], [5, 6]] },
    });
    expect(levelProblems(walled).some((problem) => problem.includes("cannot be connected"))).toBe(true);
  });

  it("generates deterministic endless levels past 100", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.id).toBe(101);
    expect(first.endless).toBe(true);
    expect(first.cities.length).toBeGreaterThanOrEqual(3);
    expect(first.startCapital).toBeGreaterThan(0);
    expect(first.targetMoney).toBeGreaterThan(0);
    expect(levelProblems(first)).toEqual([]);
    expect(isLevelSolvable(first)).toBe(true);
    expect(generateEndlessLevel(99999).id).toBe(9999);
  });

  it("labels campaign and endless levels like the legacy HUD", () => {
    expect(levelLabel(1)).toBe("Level 1/100");
    expect(levelLabel(100)).toBe("Level 100/100");
    expect(levelLabel(101)).toBe("Endless 1 (Lv 101)");
    expect(levelLabel(112)).toBe("Endless 12 (Lv 112)");
  });

  it("formats money like the legacy chips", () => {
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(2700)).toBe("$2700");
    expect(formatMoney(Number.NaN)).toBe("$0");
  });
});
