import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  BOARD_SIZE,
  countDiscs,
  createStandardBoard,
  legalMoves,
  parseBoardRows,
  playOut,
} from "./logic";
import { CAMPAIGN_LEVELS, type ReversiLevel, levelConfig, reversiCampaign } from "./levels";

function levelProblems(level: ReversiLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("reversi/name", "Level name is empty.");
  const board = level.board === null ? createStandardBoard() : parseBoardRows(level.board);
  if (!board) {
    push("reversi/board", "Board must be 8 rows of 8 characters.");
    return problems;
  }
  const { black, white } = countDiscs(board);
  if (black === 0 || white === 0) push("reversi/discs", "Both players need at least one disc.");
  if (legalMoves(board, 1).length === 0 && legalMoves(board, 2).length === 0) {
    push("reversi/stuck", "Neither side has a legal move.");
  }
  if (level.turn !== 1 && level.turn !== 2) {
    push("reversi/turn", `Turn must be 1 or 2, got ${String(level.turn)}.`);
  }
  if (level.ai !== "easy" && level.ai !== "greedy") {
    push("reversi/ai", `Unknown AI "${String(level.ai)}".`);
  }
  if (level.objective.type === "winBy") {
    const margin = level.objective.margin;
    if (!Number.isInteger(margin) || margin < 1 || margin > BOARD_SIZE * BOARD_SIZE) {
      push("reversi/margin", `Win margin must be 1-64, got ${String(margin)}.`);
    }
  }
  if (level.objective.type === "minDiscs") {
    const count = level.objective.count;
    if (!Number.isInteger(count) || count < 1 || count > BOARD_SIZE * BOARD_SIZE) {
      push("reversi/count", `Disc target must be 1-64, got ${String(count)}.`);
    }
  }
  return problems;
}

const validator: LevelValidator<ReversiLevel> = {
  validate: (level) => levelProblems(level.data),
  // A greedy-vs-greedy playout proves the position is legal and terminates.
  // Objective feasibility against the AI is a balance question, not a search:
  // there is no exact move bound like connect-four's win_in, so no solver.
  isSolvable: (level) => {
    const board =
      level.data.board === null ? createStandardBoard() : parseBoardRows(level.data.board);
    if (!board) return false;
    const playout = playOut(board, level.data.turn);
    return playout.moves > 0 && playout.black + playout.white <= BOARD_SIZE * BOARD_SIZE;
  },
};

describe("reversi campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(reversiCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(reversiCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(reversiCampaign.levels[0]?.id).toBe("reversi-001");
    expect(reversiCampaign.levels[0]?.data.name).toBe("First Flip");
    expect(reversiCampaign.levels[0]?.data.board).toBeNull();
    expect(reversiCampaign.levels[40]?.id).toBe("reversi-041");
    expect(reversiCampaign.levels[40]?.data.name).toBe("Opening Cross");
    expect(reversiCampaign.levels[40]?.data.turn).toBe(2);
    expect(reversiCampaign.levels[40]?.data.board?.[2]).toBe("..WBBB..");
    expect(reversiCampaign.levels[99]?.id).toBe("reversi-100");
    expect(reversiCampaign.levels[99]?.data.name).toBe("Grandmaster");
    expect(reversiCampaign.levels[99]?.data.objective).toEqual({ type: "minDiscs", count: 52 });
  });

  it("parses every legacy board position", () => {
    for (const level of reversiCampaign.levels) {
      if (level.data.board === null) continue;
      const board = parseBoardRows(level.data.board);
      expect(board, level.id).not.toBeNull();
      if (!board) continue;
      expect(board).toHaveLength(BOARD_SIZE);
      for (const row of board) expect(row).toHaveLength(BOARD_SIZE);
    }
  });

  it("plays every static level to a legal terminal position", () => {
    for (const level of reversiCampaign.levels) {
      const board =
        level.data.board === null ? createStandardBoard() : parseBoardRows(level.data.board);
      expect(board, level.id).not.toBeNull();
      if (!board) continue;
      const playout = playOut(board, level.data.turn);
      expect(playout.moves, level.id).toBeGreaterThan(0);
      expect(playout.black + playout.white, level.id).toBeLessThanOrEqual(BOARD_SIZE * BOARD_SIZE);
    }
  });

  it("matches the legacy endless generator", () => {
    // Expected values produced by the generateEndlessLevel() in Gaming/reversi.js.
    expect(reversiCampaign.generate(101).data).toMatchObject({
      board: ["........", "..WB..B.", "..BB.B..", "..BBBB..", "..BBWWWW", ".B..WB..", "........", "........"],
      turn: 1,
      objective: { type: "win" },
    });
    expect(reversiCampaign.generate(103).data.objective).toEqual({ type: "winBy", margin: 6 });
    expect(reversiCampaign.generate(105).data.objective).toEqual({ type: "minDiscs", count: 34 });
    expect(reversiCampaign.generate(150).data).toMatchObject({
      board: [".B......", "..B...BW", "...B..W.", ".BBBBWB.", "...BBWBB", "...BBWB.", "....WWB.", ".....W.."],
      objective: { type: "minDiscs", count: 44 },
    });
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = reversiCampaign.generate(index);
      const second = reversiCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`reversi-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.board).not.toBeNull();
      const board = parseBoardRows(first.data.board);
      expect(board).not.toBeNull();
      if (!board) continue;
      const other = first.data.turn === 1 ? 2 : 1;
      expect(legalMoves(board, first.data.turn).length + legalMoves(board, other).length).toBeGreaterThan(0);
      expect(levelConfig(index)).toEqual(first.data);
    }
  });
});
