import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  BOARD_SIZE,
  PIECES,
  boardIndex,
  cellsFor,
  countBoardSolutions,
  emptyBoard,
  inBounds,
} from "./logic";
import { type BlockPuzzleLevel, blockPuzzleCampaign } from "./levels";

function levelProblems(level: BlockPuzzleLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const known = new Set(PIECES.map((piece) => piece.id));
  const board = emptyBoard();
  const lockedIds = new Set<string>();

  for (const locked of level.lockedPieces) {
    if (!known.has(locked.id)) {
      push("block/unknown-piece", `Unknown locked piece ${locked.id}.`);
      continue;
    }
    if (lockedIds.has(locked.id)) push("block/duplicate-locked", `Locked piece ${locked.id} appears twice.`);
    lockedIds.add(locked.id);
    for (const [row, col] of cellsFor(locked.id, locked.rot, locked.flip)) {
      const r = locked.y + row;
      const c = locked.x + col;
      if (!inBounds(r, c)) {
        push("block/out-of-bounds", `Locked ${locked.id} leaves the board.`);
        continue;
      }
      if (board[boardIndex(r, c)] !== null) push("block/overlap", `Locked ${locked.id} overlaps at ${r},${c}.`);
      board[boardIndex(r, c)] = locked.id;
    }
  }

  const trayIds = new Set<string>();
  for (const id of level.trayPieces) {
    if (!known.has(id)) push("block/unknown-piece", `Unknown tray piece ${id}.`);
    if (trayIds.has(id)) push("block/duplicate-tray", `Tray piece ${id} appears twice.`);
    if (lockedIds.has(id)) push("block/locked-and-tray", `Piece ${id} is both locked and in the tray.`);
    trayIds.add(id);
  }
  if (lockedIds.size + trayIds.size !== PIECES.length) {
    push("block/roster", `Expected all ${PIECES.length} pieces, got ${lockedIds.size + trayIds.size}.`);
  }

  const solutionIds = new Set<string>();
  for (const entry of level.solution) {
    if (!trayIds.has(entry.id)) push("block/solution-piece", `Solution piece ${entry.id} is not in the tray.`);
    if (solutionIds.has(entry.id)) push("block/solution-duplicate", `Solution ${entry.id} appears twice.`);
    solutionIds.add(entry.id);
    for (const [row, col] of cellsFor(entry.id, entry.rot, entry.flip)) {
      const r = entry.y + row;
      const c = entry.x + col;
      if (!inBounds(r, c)) {
        push("block/out-of-bounds", `Solution ${entry.id} leaves the board.`);
        continue;
      }
      if (board[boardIndex(r, c)] !== null) push("block/overlap", `Solution ${entry.id} overlaps at ${r},${c}.`);
      board[boardIndex(r, c)] = entry.id;
    }
  }
  for (const id of trayIds) {
    if (!solutionIds.has(id)) push("block/solution-missing", `Tray piece ${id} has no solution placement.`);
  }
  const empties = board.filter((cell) => cell === null).length;
  if (empties > 0) push("block/incomplete", `${empties} cells stay empty.`);
  if (!Number.isFinite(level.parTimeSec) || level.parTimeSec <= 0) {
    push("block/par", "parTimeSec must be a positive number.");
  }
  if (!level.tier.trim()) push("block/tier", "Tier must not be empty.");
  return problems;
}

const validator: LevelValidator<BlockPuzzleLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => countBoardSolutions(level.data.lockedPieces, level.data.trayPieces, 1) > 0,
  // No countSolutions: a full tiling is rarely unique (congruent pieces can
  // swap labels), so the harness uniqueness check does not apply here.
};

describe("block-puzzle campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(blockPuzzleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level tables intact", () => {
    expect(blockPuzzleCampaign.levels).toHaveLength(100);
    const first = blockPuzzleCampaign.levels[0];
    expect(first?.id).toBe("block-puzzle-001");
    expect(first?.data.tier).toBe("Beginner");
    expect(first?.data.lockedPieces).toHaveLength(14);
    expect(first?.data.trayPieces).toEqual(["GS", "BS"]);
    const last = blockPuzzleCampaign.levels[99];
    expect(last?.data.lockedPieces).toHaveLength(0);
    expect(last?.data.trayPieces).toHaveLength(16);
    expect(last?.data.parTimeSec).toBe(260);
    for (const level of blockPuzzleCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
      expect(level.data.trayPieces.length + level.data.lockedPieces.length, level.id).toBe(16);
      expect(level.data.parTimeSec, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = blockPuzzleCampaign.generate(index);
      const second = blockPuzzleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`block-puzzle-${index}`);
      expect(first.data.trayPieces.length + first.data.lockedPieces.length).toBe(16);
      expect(
        countBoardSolutions(first.data.lockedPieces, first.data.trayPieces, 1),
        first.id,
      ).toBeGreaterThan(0);
    }
  }, 120_000);

  it("uses the whole roster exactly once per level", () => {
    for (const level of blockPuzzleCampaign.levels) {
      const ids = [...level.data.lockedPieces.map((piece) => piece.id), ...level.data.trayPieces].sort();
      expect(ids, level.id).toEqual(PIECES.map((piece) => piece.id).sort());
    }
  });

  it("keeps every legacy level inside the 8x8 board", () => {
    for (const level of blockPuzzleCampaign.levels) {
      for (const entry of [...level.data.lockedPieces, ...level.data.solution]) {
        for (const [row, col] of cellsFor(entry.id, entry.rot, entry.flip)) {
          expect(inBounds(entry.y + row, entry.x + col), `${level.id} ${entry.id}`).toBe(true);
        }
      }
    }
    expect(BOARD_SIZE * BOARD_SIZE).toBe(64);
  });
});
