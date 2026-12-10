import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  COLS,
  ROWS,
  canForceWin,
  countDiscs,
  isGravityValid,
  legalColumns,
  winnerOf,
} from "./logic";
import { CAMPAIGN_LEVELS, type ConnectFourLevel, connectFourCampaign } from "./levels";

function levelProblems(level: ConnectFourLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const { grid, name, objective } = level;

  if (!name.trim()) push("connect-four/name", "Level name is empty.");
  if (grid.length !== ROWS || grid.some((row) => row.length !== COLS)) {
    push("connect-four/shape", `Grid must be ${ROWS}x${COLS}.`);
    return problems;
  }
  if (!isGravityValid(grid)) push("connect-four/gravity", "A disc floats above an empty cell.");
  const winner = winnerOf(grid);
  if (winner) push("connect-four/winner", `Level already has a winner (seat ${winner}).`);
  const counts = countDiscs(grid);
  if (Math.abs(counts.red - counts.blue) > 2) {
    push("connect-four/counts", `Unbalanced discs ${counts.red}/${counts.blue}.`);
  }
  if (legalColumns(grid).length === 0) push("connect-four/full", "Board is full.");
  if (objective.type === "win_in") {
    if (!Number.isInteger(objective.moves) || objective.moves < 1) {
      push("connect-four/moves", "win_in needs a positive move count.");
    }
  }
  return problems;
}

const validator: LevelValidator<ConnectFourLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => {
    const { grid, turn, objective } = level.data;
    if (winnerOf(grid) !== 0 || legalColumns(grid).length === 0) return false;
    return objective.type === "win_in" ? canForceWin(grid, turn, objective.moves) : true;
  },
  // No countSolutions: a Connect Four match has many legal continuations.
};

describe("connect-four campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(connectFourCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(connectFourCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(connectFourCampaign.levels[0]?.id).toBe("connect-four-001");
    expect(connectFourCampaign.levels[0]?.data.name).toBe("First Connect");
    expect(connectFourCampaign.levels[99]?.id).toBe("connect-four-100");
    expect(connectFourCampaign.levels[99]?.data.name).toBe("Connect Four Legend");
    for (const level of connectFourCampaign.levels) {
      expect(level.data.grid, level.id).toHaveLength(ROWS);
      for (const row of level.data.grid) expect(row, level.id).toHaveLength(COLS);
    }
  });

  it("keeps every win_in level winnable in the stated moves", () => {
    for (const level of connectFourCampaign.levels) {
      const { grid, turn, objective } = level.data;
      if (objective.type !== "win_in") continue;
      expect(canForceWin(grid, turn, objective.moves), level.id).toBe(true);
    }
  });

  it("generates deterministic, playable levels past 100", () => {
    const indexes = [...Array.from({ length: 30 }, (_, offset) => 101 + offset), 150, 500];
    for (const index of indexes) {
      const first = connectFourCampaign.generate(index);
      const second = connectFourCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`connect-four-${index}`);
      expect(winnerOf(first.data.grid), first.id).toBe(0);
      expect(isGravityValid(first.data.grid), first.id).toBe(true);
      expect(legalColumns(first.data.grid).length, first.id).toBeGreaterThan(0);
      if (first.data.objective.type === "win_in") {
        expect(
          canForceWin(first.data.grid, first.data.turn, first.data.objective.moves),
          first.id,
        ).toBe(true);
      }
    }
  });
});
