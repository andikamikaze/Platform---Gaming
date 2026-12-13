import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { countPieces, movesFor, parseBoard, playOut } from "./logic";
import { CAMPAIGN_LEVELS, type CheckersLevel, checkersCampaign, levelConfig } from "./levels";

function levelProblems(level: CheckersLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("checkers/name", "Level name is empty.");
  if (level.board.length < 64) push("checkers/board", "Board must hold at least 64 cells.");
  const board = parseBoard(level.board);
  const pieces = countPieces(board);
  if (pieces.red === 0 || pieces.black === 0) {
    push("checkers/pieces", "Both sides need at least one piece.");
  }
  if (level.turn !== "r" && level.turn !== "b") {
    push("checkers/turn", `Turn must be r or b, got ${String(level.turn)}.`);
  }
  if (level.objective.type === "capture") {
    const count = level.objective.count;
    if (!Number.isInteger(count) || count < 1 || count > 12) {
      push("checkers/capture-count", `Capture target must be 1-12, got ${String(count)}.`);
    }
  }
  const ai = level.ai;
  if (!Number.isInteger(ai.depth) || ai.depth < 1 || ai.depth > 12) {
    push("checkers/ai-depth", `AI depth must be 1-12, got ${String(ai.depth)}.`);
  }
  if (!Number.isFinite(ai.noise) || ai.noise < 0) {
    push("checkers/ai-noise", `AI noise must be >= 0, got ${String(ai.noise)}.`);
  }
  if (!Number.isFinite(ai.rand) || ai.rand < 0 || ai.rand > 1) {
    push("checkers/ai-rand", `AI blunder rate must be 0-1, got ${String(ai.rand)}.`);
  }
  if (!Number.isFinite(ai.ms) || ai.ms < 10) {
    push("checkers/ai-ms", `AI time budget must be >= 10ms, got ${String(ai.ms)}.`);
  }
  return problems;
}

const validator: LevelValidator<CheckersLevel> = {
  validate: (level) => levelProblems(level.data),
  // Checkers has no unique-solution notion; a bounded greedy playout proves
  // the position is legal, has moves and terminates (80-quiet-ply draw rule).
  isSolvable: (level) => {
    const board = parseBoard(level.data.board);
    const playout = playOut(board, level.data.turn, 80);
    return playout.plies > 0;
  },
};

describe("checkers campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(checkersCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(checkersCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(checkersCampaign.levels[0]?.id).toBe("checkers-001");
    expect(checkersCampaign.levels[0]?.data.name).toBe("First Jump");
    expect(checkersCampaign.levels[0]?.data.board).toBe(
      "............................b........r..........................",
    );
    expect(checkersCampaign.levels[7]?.data.objective).toEqual({ type: "capture", count: 2 });
    expect(checkersCampaign.levels[99]?.id).toBe("checkers-100");
    expect(checkersCampaign.levels[99]?.data.name).toBe("Grand Finale");
    expect(checkersCampaign.levels[99]?.data.ai).toEqual({
      depth: 9,
      noise: 0,
      rand: 0,
      ms: 1200,
    });
  });

  it("parses every legacy board position", () => {
    for (const level of checkersCampaign.levels) {
      const board = parseBoard(level.data.board);
      const pieces = countPieces(board);
      expect(pieces.red, level.id).toBeGreaterThan(0);
      expect(pieces.black, level.id).toBeGreaterThan(0);
    }
  });

  it("has a legal move on turn for every static level", () => {
    for (const level of checkersCampaign.levels) {
      const board = parseBoard(level.data.board);
      const legal = movesFor({ board, turn: level.data.turn, chain: -1 });
      expect(legal.list.length, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = checkersCampaign.generate(index);
      const second = checkersCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`checkers-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.board).toHaveLength(64);
      const board = parseBoard(first.data.board);
      const pieces = countPieces(board);
      expect(pieces.red).toBeGreaterThan(0);
      expect(pieces.black).toBeGreaterThan(0);
      expect(movesFor({ board, turn: first.data.turn, chain: -1 }).list.length).toBeGreaterThan(0);
      expect(levelConfig(index)).toEqual(first.data);
    }
  });

  it("matches the legacy endless generator", () => {
    // Expected values produced by makeEndlessLevel() in Gaming/checkers.js.
    expect(checkersCampaign.generate(101).data).toMatchObject({
      name: "Endless 1",
      ai: { depth: 6 },
      objective: { type: "win" },
    });
    expect(checkersCampaign.generate(120).data.ai.depth).toBe(7);
    expect(checkersCampaign.generate(160).data.ai.depth).toBe(8);
    expect(checkersCampaign.generate(220).data.ai.depth).toBe(9);
    expect(checkersCampaign.generate(101).data.board).toHaveLength(64);
  });
});
