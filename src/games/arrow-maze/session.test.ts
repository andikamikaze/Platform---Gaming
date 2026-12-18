// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { bestArrow, isRemovable, solveBoard } from "./logic";
import { ArrowMazeSession } from "./session";

const STORAGE_KEY = "gamespace.v2.arrow-maze";

beforeEach(() => {
  localStorage.clear();
});

function blockedCell(session: ArrowMazeSession): number {
  const board = session.board;
  for (let cell = 0; cell < board.grid.length; cell += 1) {
    const id = board.grid[cell] ?? 0;
    if (id !== 0 && !isRemovable(board, id)) return cell;
  }
  return -1;
}

function pullSolution(session: ArrowMazeSession): number {
  const order = solveBoard(session.board);
  expect(order, `level ${session.levelIndex}`).not.toBeNull();
  let pulled = 0;
  for (const id of order ?? []) {
    const arrow = session.board.arrows.get(id);
    if (!arrow) continue;
    const outcome = session.fire(arrow.cells[0] ?? 0);
    if (outcome.kind === "removed") pulled += 1;
  }
  return pulled;
}

describe("arrow-maze session", () => {
  it("starts on the first unlocked board", () => {
    const session = new ArrowMazeSession();
    expect(session.levelIndex).toBe(1);
    expect(session.lives).toBe(3);
    expect(session.timeLeft).toBe(69);
    expect(session.hints).toBe(3);
    expect(session.phase).toBe("play");
  });

  it("loses a life on a blocked pull and ends at zero lives", () => {
    const session = new ArrowMazeSession();
    const cell = blockedCell(session);
    expect(cell).toBeGreaterThanOrEqual(0);

    const lives = session.lives;
    session.fire(cell);
    expect(session.lives).toBe(lives - 1);

    for (let i = session.lives; i > 0; i -= 1) session.fire(cell);
    expect(session.lives).toBe(0);
    expect(session.phase).toBe("over");
    expect(session.reason).toBe("lives");
  });

  it("safe mode keeps lives when an arrow bumps", () => {
    const session = new ArrowMazeSession();
    session.cheat("safe");
    const cell = blockedCell(session);
    const lives = session.lives;
    session.fire(cell);
    expect(session.lives).toBe(lives);
  });

  it("counts down and ends when time runs out", () => {
    const session = new ArrowMazeSession();
    session.tick(1000);
    expect(session.timeLeft).toBeCloseTo(68);
    session.tick(999_999);
    expect(session.timeLeft).toBe(0);
    expect(session.phase).toBe("over");
    expect(session.reason).toBe("time");
  });

  it("freeze cheat stops the clock", () => {
    const session = new ArrowMazeSession();
    session.cheat("freeze");
    session.tick(5000);
    expect(session.timeLeft).toBe(69);
  });

  it("limits hints to three per board", () => {
    const session = new ArrowMazeSession();
    for (let i = 0; i < 3; i += 1) expect(session.hint()).not.toBeNull();
    expect(session.hint()).toBeNull();
    session.restart();
    expect(session.hints).toBe(3);
  });

  it("rewards a clear, records the best and unlocks the next level", () => {
    let wins = 0;
    const session = new ArrowMazeSession({ onWin: () => { wins += 1; } });
    const expected = session.level.arrows.reduce((total, arrow) => total + arrow.cells.length * 5, 0) + 25;

    expect(pullSolution(session)).toBeGreaterThan(0);
    expect(wins).toBe(1);
    expect(session.phase).toBe("clear");
    expect(session.score).toBe(expected);
    expect(session.best).toBeGreaterThanOrEqual(expected);
    expect(session.unlocked).toBe(2);

    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("play");
  });

  it("skips a board without unlocking progress", () => {
    const session = new ArrowMazeSession();
    session.cheat("skip");
    expect(session.phase).toBe("clear");
    expect(session.unlocked).toBe(1);
  });

  it("restarts the campaign with a clean score", () => {
    const session = new ArrowMazeSession();
    const id = bestArrow(session.board);
    if (id !== null) {
      const arrow = session.board.arrows.get(id);
      if (arrow) session.fire(arrow.cells[0] ?? 0);
    }
    session.restartCampaign();
    expect(session.levelIndex).toBe(1);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("play");
  });
});

describe("arrow-maze new game", () => {
  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 6, bestScore: 250 }),
    );
    const session = new ArrowMazeSession();
    expect(session.levelIndex).toBe(6);
    expect(session.unlocked).toBe(6);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("play");
    expect(session.cheats).toEqual({ freeze: false, reveal: false, safe: false });

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
