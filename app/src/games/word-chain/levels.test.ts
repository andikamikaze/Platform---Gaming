import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { DICTIONARY, canFinish, findPath } from "./logic";
import {
  CAMPAIGN_LEVELS,
  generateLevel,
  wordChainCampaign,
  type WordChainLevel,
} from "./levels";

function levelProblems(level: WordChainLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (!DICTIONARY.includes(level.start)) {
    problems.push({
      severity: "error",
      code: "word-chain/start",
      message: `Start word "${level.start}" is not in the dictionary.`,
    });
  }
  if (!level.theme.trim()) {
    problems.push({ severity: "error", code: "word-chain/theme", message: "Missing theme." });
  }
  if (!Number.isInteger(level.chainTarget) || level.chainTarget < 2 || level.chainTarget > 12) {
    problems.push({
      severity: "error",
      code: "word-chain/target",
      message: `Chain target ${level.chainTarget} is out of range.`,
    });
  }
  if (!Number.isInteger(level.turnMs) || level.turnMs < 5000) {
    problems.push({
      severity: "error",
      code: "word-chain/turn-ms",
      message: `Turn time ${level.turnMs}ms is too short.`,
    });
  }
  if (!Number.isInteger(level.skips) || level.skips < 0) {
    problems.push({
      severity: "error",
      code: "word-chain/skips",
      message: `Skips ${level.skips} must be a non-negative integer.`,
    });
  }
  return problems;
}

const validator: LevelValidator<WordChainLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => canFinish([level.data.start], level.data.chainTarget),
  // Word chains have many valid routes, so solution uniqueness is not meaningful.
};

describe("word-chain campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(wordChainCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level order and data", () => {
    expect(wordChainCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(wordChainCampaign.levels[0]?.id).toBe("word-chain-001");
    expect(wordChainCampaign.levels[0]?.data).toMatchObject({
      start: "APPLE",
      theme: "Fruit Start",
      chainTarget: 8,
      turnMs: 20000,
      skips: 2,
    });
    expect(wordChainCampaign.levels[99]?.id).toBe("word-chain-100");
    expect(wordChainCampaign.levels[99]?.data).toMatchObject({
      start: "YOUTH",
      theme: "Energy",
      chainTarget: 10,
      turnMs: 12000,
      skips: 1,
    });
  });

  it("keeps every legacy level solvable", () => {
    for (const level of wordChainCampaign.levels) {
      expect(canFinish([level.data.start], level.data.chainTarget), level.id).toBe(true);
      expect(findPath(level.data.start, level.data.chainTarget, level.index), level.id).not.toBeNull();
    }
  });

  it("generates deterministic, solvable endless levels from 101", () => {
    for (const index of [101, 102, 150, 250, 500, 1000]) {
      const first = wordChainCampaign.generate(index);
      const second = wordChainCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`word-chain-${index}`);
      expect(canFinish([first.data.start], first.data.chainTarget), first.id).toBe(true);
    }
  });

  it("tightens endless levels by tier", () => {
    expect(generateLevel(101).chainTarget).toBe(9);
    expect(generateLevel(114).chainTarget).toBe(9);
    expect(generateLevel(115).chainTarget).toBe(10);
    expect(generateLevel(140).chainTarget).toBe(11);
    expect(generateLevel(101).skips).toBe(1);
    expect(generateLevel(130).skips).toBe(0);
    expect(generateLevel(101).turnMs).toBeGreaterThan(generateLevel(200).turnMs);
  });
});
