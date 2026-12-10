import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { buildBoard, countCells, floodReveal, isCleared, makeState } from "./logic";
import { CAMPAIGN_LEVELS, type MinesweeperLevel, minesweeperCampaign } from "./levels";

function levelProblems(data: MinesweeperLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (!Number.isInteger(data.cols) || data.cols < 5 || data.cols > 64) {
    problems.push({ severity: "error", code: "minesweeper/cols", message: `Invalid cols ${data.cols}.` });
  }
  if (!Number.isInteger(data.rows) || data.rows < 5 || data.rows > 64) {
    problems.push({ severity: "error", code: "minesweeper/rows", message: `Invalid rows ${data.rows}.` });
  }
  if (!Number.isInteger(data.mines) || data.mines < 1) {
    problems.push({ severity: "error", code: "minesweeper/mines", message: `Invalid mine count ${data.mines}.` });
  } else if (data.mines > data.cols * data.rows - 10) {
    problems.push({
      severity: "error",
      code: "minesweeper/crowded",
      message: `${data.mines} mines leave no room for the safe first click on ${data.cols}x${data.rows}.`,
    });
  }
  if (!Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff) {
    problems.push({ severity: "error", code: "minesweeper/seed", message: `Invalid seed ${data.seed}.` });
  }
  if (typeof data.name !== "string" || data.name.trim().length === 0) {
    problems.push({ severity: "error", code: "minesweeper/name", message: "Level name is empty." });
  }
  return problems;
}

/**
 * Full-knowledge clearability: the first click is safe (3x3 zone), the mine
 * count is exact, and revealing every safe cell satisfies the win condition.
 */
function canClear(data: MinesweeperLevel): boolean {
  const x = Math.floor(data.cols / 2);
  const y = Math.floor(data.rows / 2);
  const board = buildBoard(data, x, y);
  if (countCells(board) !== data.mines) return false;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (board[y + dy]?.[x + dx]) return false;
    }
  }
  let state = makeState(data.cols, data.rows, board);
  state = floodReveal(state, x, y);
  for (let row = 0; row < data.rows; row += 1) {
    for (let col = 0; col < data.cols; col += 1) {
      if (!board[row]?.[col]) state = floodReveal(state, col, row);
    }
  }
  return isCleared(state);
}

const validator: LevelValidator<MinesweeperLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => canClear(level.data),
};

describe("minesweeper campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(minesweeperCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(minesweeperCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = minesweeperCampaign.levels[0];
    expect(first?.data.name).toBe("Intro 1");
    expect(first?.data.cols).toBe(9);
    expect(first?.data.rows).toBe(9);
    expect(first?.data.mines).toBe(10);
    const last = minesweeperCampaign.levels[99];
    expect(last?.data.name).toBe("Master 15");
    expect(last?.data.cols).toBe(16);
    expect(last?.data.rows).toBe(16);
    expect(last?.data.mines).toBe(69);
    for (const level of minesweeperCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
      expect(level.data.seed >>> 0, level.id).toBe(level.data.seed);
    }
  });

  it("keeps the first click safe and the mine count exact on every level", () => {
    for (const level of minesweeperCampaign.levels) {
      const data = level.data;
      for (const [x, y] of [
        [0, 0],
        [data.cols - 1, data.rows - 1],
        [Math.floor(data.cols / 2), Math.floor(data.rows / 2)],
      ] as const) {
        const board = buildBoard(data, x, y);
        expect(countCells(board), `${level.id} @${x},${y}`).toBe(data.mines);
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            expect(board[y + dy]?.[x + dx] ?? 0, `${level.id} @${x},${y}`).toBe(0);
          }
        }
      }
    }
  });

  it("generates deterministic endless boards from 101", () => {
    for (const index of [101, 102, 150, 240, 999]) {
      const first = minesweeperCampaign.generate(index);
      const second = minesweeperCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`minesweeper-${index}`);
      expect(canClear(first.data), first.id).toBe(true);
    }
    const level101 = minesweeperCampaign.generate(101);
    expect(level101.data.name).toBe("Endless 1");
    expect(level101.data.cols).toBe(16);
    expect(level101.data.rows).toBe(16);
    expect(level101.data.mines).toBe(69);
  });

  it("escalates the endless generator", () => {
    const late = minesweeperCampaign.generate(900);
    expect(late.data.cols).toBeGreaterThanOrEqual(16);
    expect(late.data.mines).toBeGreaterThanOrEqual(69);
    expect(late.data.mines).toBeLessThan(late.data.cols * late.data.rows);
  });
});
