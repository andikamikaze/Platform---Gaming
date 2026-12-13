import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  BOARD_STYLE_KEYS,
  type Board,
  type JumpPair,
  isSolvable,
} from "./logic";
import {
  CAMPAIGN_LEVELS,
  type SnakesLevel,
  aiDelayMultiplierFor,
  levelConfig,
  levelLabel,
  snakesCampaign,
  styleFor,
  targetRollsFor,
} from "./levels";

function levelProblems(level: SnakesLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("snakes-and-ladders/name", "Level name is empty.");
  if (!BOARD_STYLE_KEYS.includes(level.style)) {
    push("snakes-and-ladders/style", `Unknown board style "${String(level.style)}".`);
  }
  if (!Number.isInteger(level.targetRolls) || level.targetRolls < 1) {
    push("snakes-and-ladders/target", "Target roll count must be a positive integer.");
  }
  if (!Number.isFinite(level.aiDelayMul) || level.aiDelayMul <= 0) {
    push("snakes-and-ladders/ai-delay", "AI delay multiplier must be positive.");
  }

  const starts = new Set<number>();
  const ends = new Set<number>();
  const checkPair = (kind: "ladder" | "snake", pair: JumpPair): void => {
    if (pair.from < 2 || pair.from > 99 || pair.to < 2 || pair.to > 99) {
      push("snakes-and-ladders/range", `${kind} ${pair.from}->${pair.to} leaves squares 2-99.`);
    }
    if (kind === "ladder" ? pair.to <= pair.from : pair.to >= pair.from) {
      push("snakes-and-ladders/direction", `${kind} ${pair.from}->${pair.to} points the wrong way.`);
    }
    if (starts.has(pair.from)) push("snakes-and-ladders/duplicate-start", `Two jumps start at ${pair.from}.`);
    if (ends.has(pair.to)) push("snakes-and-ladders/duplicate-end", `Two jumps end at ${pair.to}.`);
    starts.add(pair.from);
    ends.add(pair.to);
  };
  for (const ladder of level.ladders) checkPair("ladder", ladder);
  for (const snake of level.snakes) checkPair("snake", snake);
  for (const square of starts) {
    if (ends.has(square)) push("snakes-and-ladders/overlap", `Square ${square} is both a start and an end.`);
  }
  return problems;
}

const validator: LevelValidator<SnakesLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => {
    const board: Board = { ladders: level.data.ladders, snakes: level.data.snakes };
    return isSolvable(board);
  },
  // Race boards have no unique solution to count.
};

describe("snakes-and-ladders campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(snakesCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(snakesCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(snakesCampaign.levels[0]?.id).toBe("snakes-and-ladders-001");
    expect(snakesCampaign.levels[0]?.data.name).toBe("First Steps");
    expect(snakesCampaign.levels[0]?.data.targetRolls).toBe(18);
    expect(snakesCampaign.levels[50]?.data.name).toBe("Venom 1");
    expect(snakesCampaign.levels[99]?.id).toBe("snakes-and-ladders-100");
    expect(snakesCampaign.levels[99]?.data.name).toBe("Final Board");
    expect(snakesCampaign.levels[99]?.data.targetRolls).toBe(11);
  });

  it("keeps every static board solvable and populated", () => {
    for (const level of snakesCampaign.levels) {
      const board: Board = { ladders: level.data.ladders, snakes: level.data.snakes };
      expect(isSolvable(board), level.id).toBe(true);
      expect(level.data.ladders.length + level.data.snakes.length, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic levels past 100 with the legacy boards", () => {
    expect(levelConfig(101)).toEqual(snakesCampaign.generate(101).data);
    expect(levelConfig(101)).toMatchObject({
      name: "Endless 1",
      style: "classic",
      endless: true,
      ladders: [
        { from: 7, to: 40 },
        { from: 54, to: 68 },
        { from: 62, to: 92 },
        { from: 15, to: 47 },
        { from: 28, to: 49 },
        { from: 63, to: 97 },
      ],
      snakes: [
        { from: 81, to: 64 },
        { from: 79, to: 61 },
        { from: 36, to: 2 },
        { from: 57, to: 44 },
        { from: 23, to: 13 },
        { from: 72, to: 56 },
        { from: 93, to: 80 },
      ],
    });
    expect(levelConfig(150)).toMatchObject({
      style: "giants",
      ladders: [
        { from: 32, to: 64 },
        { from: 38, to: 70 },
        { from: 42, to: 73 },
        { from: 12, to: 47 },
        { from: 41, to: 98 },
      ],
    });
    for (const index of [101, 102, 105, 150, 500]) {
      const first = snakesCampaign.generate(index);
      const second = snakesCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`snakes-and-ladders-${index}`);
      expect(isSolvable(first.data)).toBe(true);
    }
  });

  it("ports the legacy difficulty curves", () => {
    expect(levelLabel(1)).toBe("1/100");
    expect(levelLabel(101)).toBe("E1");
    expect(targetRollsFor(1)).toBe(16);
    expect(targetRollsFor(50)).toBe(14);
    expect(targetRollsFor(51)).toBe(12);
    expect(targetRollsFor(101)).toBe(13);
    expect(targetRollsFor(141)).toBe(12);
    expect(aiDelayMultiplierFor(101)).toBe(0.9);
    expect(aiDelayMultiplierFor(150)).toBeCloseTo(0.704);
    expect(styleFor(101)).toBe("classic");
    expect(styleFor(102)).toBe("climb");
    expect(styleFor(106)).toBe("classic");
  });
});
