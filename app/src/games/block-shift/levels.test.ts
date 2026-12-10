import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { COLS, ROWS, isWin, replaySolution, solveBoard } from "./logic";
import { type BlockShiftLevel, blockShiftCampaign } from "./levels";

function levelProblems(level: BlockShiftLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  const grid: Array<Array<string | null>> = Array.from({ length: ROWS }, () =>
    new Array<string | null>(COLS).fill(null),
  );
  const ids = new Set<string>();
  for (const piece of level.pieces) {
    if (ids.has(piece.id)) push("block/duplicate-piece", `Piece ${piece.id} appears twice.`);
    ids.add(piece.id);
    const at = level.start[piece.id];
    if (!at) {
      push("block/missing-start", `Piece ${piece.id} has no start cell.`);
      continue;
    }
    for (let r = 0; r < piece.h; r += 1) {
      for (let c = 0; c < piece.w; c += 1) {
        const row = at.r + r;
        const col = at.c + c;
        if (row < 0 || col < 0 || row >= ROWS || col >= COLS) {
          push("block/out-of-bounds", `${piece.id} leaves the board.`);
          continue;
        }
        if (grid[row]?.[col]) push("block/overlap", `${piece.id} overlaps at ${row},${col}.`);
        const line = grid[row];
        if (line) line[col] = piece.id;
      }
    }
  }
  for (const id of Object.keys(level.start)) {
    if (!ids.has(id)) push("block/unknown-start", `Start holds unknown piece ${id}.`);
  }
  const targets = level.mode === "pro" ? ["O1", "O2"] : ["R"];
  for (const id of targets) {
    if (!ids.has(id)) push("block/target", `Missing target piece ${id}.`);
  }
  if (isWin(level.start, level.mode)) push("block/trivial", "Start position is already solved.");
  const end = replaySolution(level.start, level.pieces, level.solution);
  if (!end || !isWin(end, level.mode)) push("block/solution", "Stored solution does not reach the exit.");
  if (level.par !== null && level.par !== level.solution.length) {
    push("block/par", `PAR ${level.par} differs from the solution length ${level.solution.length}.`);
  }
  if (!Number.isInteger(level.moveLimit) || level.moveLimit < level.solution.length) {
    push("block/limit", "Move limit is below the solution length.");
  }
  return problems;
}

const validator: LevelValidator<BlockShiftLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => {
    const end = replaySolution(level.data.start, level.data.pieces, level.data.solution);
    return end !== null && isWin(end, level.data.mode);
  },
  // No countSolutions: sliding-block puzzles always have several solutions,
  // so the harness uniqueness check does not apply (same as block-puzzle).
};

describe("block-shift campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(blockShiftCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(blockShiftCampaign.levels).toHaveLength(100);
    expect(blockShiftCampaign.levels[0]?.data.mode).toBe("classic");
    expect(blockShiftCampaign.levels[0]?.data.par).toBe(8);
    expect(blockShiftCampaign.levels[69]?.data.mode).toBe("classic");
    expect(blockShiftCampaign.levels[70]?.data.mode).toBe("pro");
    expect(blockShiftCampaign.levels[99]?.data.mode).toBe("pro");
    for (const level of blockShiftCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("solve");
      expect(level.data.pieces.length, level.id).toBeGreaterThan(0);
      expect(level.data.solution.length, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 120]) {
      const first = blockShiftCampaign.generate(index);
      const second = blockShiftCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`block-shift-${index}`);
      const end = replaySolution(first.data.start, first.data.pieces, first.data.solution);
      expect(end && isWin(end, first.data.mode), first.id).toBe(true);
    }
  }, 120_000);

  it("matches the legacy BFS optimum on a sample", () => {
    for (const index of [1, 25, 50, 75, 100]) {
      const level = blockShiftCampaign.levels[index - 1];
      if (!level) continue;
      const solution = solveBoard(level.data.start, level.data.pieces, level.data.mode, {
        nodes: 400_000,
      });
      expect(solution, level.id).not.toBeNull();
      if (level.data.par !== null) expect(solution?.length, level.id).toBe(level.data.par);
    }
  }, 180_000);
});
