import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { createBoard, isSolvable } from "./logic";
import { CAMPAIGN_LEVELS, type ArrowMazeLevel, arrowMazeCampaign } from "./levels";

function levelProblems(level: ArrowMazeLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const { w, h, lives, time, arrows } = level;
  if (!Number.isInteger(w) || w < 3 || w > 12) {
    problems.push({ severity: "error", code: "arrow-maze/size", message: `Invalid width ${w}.` });
  }
  if (!Number.isInteger(h) || h < 3 || h > 12) {
    problems.push({ severity: "error", code: "arrow-maze/size", message: `Invalid height ${h}.` });
  }
  if (!Number.isInteger(lives) || lives < 1) {
    problems.push({ severity: "error", code: "arrow-maze/lives", message: `Invalid lives ${lives}.` });
  }
  if (!Number.isFinite(time) || time <= 0) {
    problems.push({ severity: "error", code: "arrow-maze/time", message: `Invalid time ${time}.` });
  }
  if (!Array.isArray(arrows) || arrows.length === 0) {
    problems.push({ severity: "error", code: "arrow-maze/arrows", message: "A level needs arrows." });
    return problems;
  }

  const occupied = new Set<number>();
  arrows.forEach((arrow, index) => {
    const label = `Arrow ${index + 1}`;
    if (!Array.isArray(arrow.cells) || arrow.cells.length === 0) {
      problems.push({ severity: "error", code: "arrow-maze/cells", message: `${label} has no cells.` });
      return;
    }
    for (const cell of arrow.cells) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= w * h) {
        problems.push({ severity: "error", code: "arrow-maze/cell", message: `${label} leaves the board.` });
      } else if (occupied.has(cell)) {
        problems.push({ severity: "error", code: "arrow-maze/overlap", message: `${label} overlaps cell ${cell}.` });
      } else {
        occupied.add(cell);
      }
    }
    for (let i = 1; i < arrow.cells.length; i += 1) {
      const a = arrow.cells[i - 1] ?? 0;
      const b = arrow.cells[i] ?? 0;
      const step = Math.abs((a % w) - (b % w)) + Math.abs(Math.floor(a / w) - Math.floor(b / w));
      if (step !== 1) {
        problems.push({ severity: "error", code: "arrow-maze/path", message: `${label} is not contiguous.` });
        break;
      }
    }
    if (!Number.isInteger(arrow.dir) || arrow.dir < 0 || arrow.dir > 3) {
      problems.push({ severity: "error", code: "arrow-maze/dir", message: `${label} has invalid direction.` });
    }
    if (!Number.isInteger(arrow.palette) || arrow.palette < 0 || arrow.palette > 4) {
      problems.push({ severity: "error", code: "arrow-maze/palette", message: `${label} has invalid palette.` });
    }
  });
  return problems;
}

const validator: LevelValidator<ArrowMazeLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => isSolvable(createBoard(level.data)),
};

describe("arrow-maze campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(arrowMazeCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(arrowMazeCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = arrowMazeCampaign.levels[0];
    expect(first?.data.w).toBe(5);
    expect(first?.data.h).toBe(5);
    expect(first?.data.lives).toBe(3);
    expect(first?.data.time).toBe(69);
    expect(first?.data.arrows).toHaveLength(5);
    expect(first?.data.arrows[0]).toEqual({ cells: [10, 5, 6, 11], dir: 2, palette: 2 });

    const last = arrowMazeCampaign.levels[99];
    expect(last?.data.w).toBe(10);
    expect(last?.data.h).toBe(10);
    expect(last?.data.lives).toBe(1);
    expect(last?.data.time).toBe(215);
    expect(last?.data.arrows).toHaveLength(18);

    for (const level of arrowMazeCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
    }
  });

  it("keeps every static level solvable", () => {
    for (const level of arrowMazeCampaign.levels) {
      expect(isSolvable(createBoard(level.data)), level.id).toBe(true);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 150, 240, 999]) {
      const first = arrowMazeCampaign.generate(index);
      const second = arrowMazeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`arrow-maze-${index}`);
      expect(first.data.arrows.length).toBeGreaterThan(0);
      expect(isSolvable(createBoard(first.data)), first.id).toBe(true);
    }
  });

  it("escalates the endless generator", () => {
    const early = arrowMazeCampaign.generate(101);
    const late = arrowMazeCampaign.generate(900);
    expect(early.data.w).toBe(10);
    expect(late.data.w).toBeGreaterThanOrEqual(10);
    expect(late.data.w).toBeLessThanOrEqual(12);
  });
});
