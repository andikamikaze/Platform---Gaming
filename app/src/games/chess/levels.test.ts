import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  findForcedMate,
  inCheck,
  legalMoves,
  materialEval,
  opponent,
  parseFen,
  fenProblems,
} from "./logic";
import {
  CAMPAIGN_LEVELS,
  type ChessLevel,
  chessCampaign,
  levelConfig,
  stateFromLevel,
} from "./levels";

function levelProblems(level: ChessLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("chess/name", "Level name is empty.");
  for (const problem of fenProblems(level.fen)) push("chess/fen", problem);
  if (level.player !== "w" && level.player !== "b") {
    push("chess/player", `Player must be w or b, got ${String(level.player)}.`);
  }
  if (!Number.isInteger(level.ai) || level.ai < 0 || level.ai > 4) {
    push("chess/ai", `Cat-bot index must be 0-4, got ${String(level.ai)}.`);
  }

  const parsed = parseFen(level.fen);
  const legal = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn);
  if (legal.length === 0) {
    push("chess/no-moves", "Side to move has no legal move (already mate or stalemate).");
  }
  if (inCheck(parsed.b, opponent(parsed.turn))) {
    push("chess/illegal-check", "The side that just moved left its king in check.");
  }
  if (level.objective.type === "advantage") {
    const material = materialEval(parsed.b);
    const advantage = level.player === "w" ? material : -material;
    const target = level.objective.evalCp ?? 300;
    if (!Number.isFinite(target) || target < 50) {
      push("chess/advantage-target", `Advantage target must be >= 50, got ${String(target)}.`);
    } else if (advantage >= target) {
      push(
        "chess/instant-objective",
        `Player is already +${advantage} against a +${target} target.`,
      );
    }
  }
  return problems;
}

const validator: LevelValidator<ChessLevel> = {
  validate: (level) => levelProblems(level.data),
  // Win/advantage levels only need a legal move; mate levels must actually
  // have a forced mate inside the promised move count.
  isSolvable: (level) => {
    const parsed = parseFen(level.data.fen);
    const legal = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn);
    if (legal.length === 0) return false;
    if (level.data.objective.type === "mate") {
      const result = findForcedMate(
        stateFromLevel(level.data),
        level.data.objective.in ?? 1,
        120000,
      );
      return result !== "no-mate";
    }
    return true;
  },
};

describe("chess campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(chessCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(chessCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(chessCampaign.levels[0]?.id).toBe("chess-001");
    expect(chessCampaign.levels[0]?.data.name).toBe("Back Rank");
    expect(chessCampaign.levels[0]?.data.fen).toBe("6k1/5ppp/8/8/8/8/8/4R2K w - - 0 1");
    expect(chessCampaign.levels[99]?.id).toBe("chess-100");
    expect(chessCampaign.levels[99]?.data.name).toBe("Cat Champion");
    expect(chessCampaign.levels[99]?.data.ai).toBe(4);
  });

  it("parses every legacy position with both kings", () => {
    for (const level of chessCampaign.levels) {
      const parsed = parseFen(level.data.fen);
      expect(parsed.b.filter((cell) => cell === "wk")).toHaveLength(1);
      expect(parsed.b.filter((cell) => cell === "bk")).toHaveLength(1);
    }
  });

  it("has a legal move on turn for every static level", () => {
    for (const level of chessCampaign.levels) {
      const parsed = parseFen(level.data.fen);
      const legal = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn);
      expect(legal.length, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500, 999]) {
      const first = chessCampaign.generate(index);
      const second = chessCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`chess-${index}`);
      expect(first.data.endless).toBe(true);
      const parsed = parseFen(first.data.fen);
      expect(parsed.b.filter((cell) => cell === "wk")).toHaveLength(1);
      expect(parsed.b.filter((cell) => cell === "bk")).toHaveLength(1);
      const legal = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn);
      expect(legal.length, first.id).toBeGreaterThan(0);
      expect(levelConfig(index)).toEqual(first.data);
    }
  });

  it("never generates a mate objective without a mate", () => {
    for (let index = 101; index <= 130; index += 1) {
      const level = chessCampaign.generate(index).data;
      if (level.objective.type !== "mate") continue;
      const result = findForcedMate(stateFromLevel(level), level.objective.in ?? 1, 120000);
      expect(result, `level ${index}`).not.toBe("no-mate");
    }
  });
});
