import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { forcedWinFor, isLegalPosition, winnerOf } from "./logic";
import { CAMPAIGN_LEVELS, type TicTacToeLevel, ticTacToeCampaign } from "./levels";

function levelProblems(level: TicTacToeLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("tic-tac-toe/name", "Level name is empty.");
  if (level.board.length !== 9) {
    push("tic-tac-toe/shape", `Board must have 9 cells, got ${level.board.length}.`);
    return problems;
  }
  if (level.board.some((cell) => cell !== 0 && cell !== 1 && cell !== 2)) {
    push("tic-tac-toe/cells", "Board cells must be 0, 1 or 2.");
  }
  if (winnerOf(level.board)) push("tic-tac-toe/terminal", "Board is already finished.");
  if (!isLegalPosition(level.board, level.mover)) {
    push("tic-tac-toe/turn", "Mark counts do not fit the mover (X opens).");
  }
  if (level.ai !== "easy" && level.ai !== "perfect") {
    push("tic-tac-toe/ai", `Unknown AI "${String(level.ai)}".`);
  }
  if (level.objective !== "win") {
    push("tic-tac-toe/objective", `Unknown objective "${String(level.objective)}".`);
  }
  return problems;
}

const validator: LevelValidator<TicTacToeLevel> = {
  validate: (level) => levelProblems(level.data),
  // Forced win against perfect defence: every campaign level is a winnable puzzle.
  isSolvable: (level) => forcedWinFor(level.data.board, level.data.mover),
};

describe("tic-tac-toe campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(ticTacToeCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(ticTacToeCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(ticTacToeCampaign.levels[0]?.id).toBe("tic-tac-toe-001");
    expect(ticTacToeCampaign.levels[0]?.data.name).toBe("Garis Atas");
    expect(ticTacToeCampaign.levels[0]?.data.board).toEqual([1, 1, 0, 2, 2, 0, 0, 0, 0]);
    // Level 2 was repaired: the legacy board had an impossible turn count.
    expect(ticTacToeCampaign.levels[1]?.data.name).toBe("Garis Tengah");
    expect(ticTacToeCampaign.levels[1]?.data.mover).toBe(2);
    expect(ticTacToeCampaign.levels[99]?.id).toBe("tic-tac-toe-100");
    expect(ticTacToeCampaign.levels[99]?.data.name).toBe("Grand Master");
  });

  it("keeps every static level a forced win for the mover", () => {
    for (const level of ticTacToeCampaign.levels) {
      const { board, mover } = level.data;
      expect(isLegalPosition(board, mover), level.id).toBe(true);
      expect(forcedWinFor(board, mover), level.id).toBe(true);
    }
  });

  it("matches the legacy endless generator", () => {
    // Expected values produced by Gaming/tic-tac-toe.js generateEndlessLevel().
    expect(ticTacToeCampaign.generate(101).data).toEqual({
      name: "Endless 1",
      board: [0, 0, 0, 2, 2, 1, 0, 1, 0],
      mover: 1,
      ai: "perfect",
      objective: "win",
    });
    expect(ticTacToeCampaign.generate(105).data).toMatchObject({
      name: "Endless 5",
      board: [2, 0, 0, 1, 0, 1, 0, 0, 0],
      mover: 2,
    });
    expect(ticTacToeCampaign.generate(500).data).toMatchObject({
      name: "Endless 400",
      board: [0, 1, 2, 0, 0, 0, 1, 1, 2],
      mover: 2,
    });
  });

  it("generates deterministic, winnable levels past 100", () => {
    const indexes = [
      ...Array.from({ length: 30 }, (_, offset) => 101 + offset),
      150,
      500,
    ];
    for (const index of indexes) {
      const first = ticTacToeCampaign.generate(index);
      const second = ticTacToeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`tic-tac-toe-${index}`);
      expect(isLegalPosition(first.data.board, first.data.mover), first.id).toBe(true);
      expect(forcedWinFor(first.data.board, first.data.mover), first.id).toBe(true);
    }
  });
});
