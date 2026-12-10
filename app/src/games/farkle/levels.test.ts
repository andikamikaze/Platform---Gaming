import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import type { FarkleLevel } from "./logic";
import { FARKLE_CAMPAIGN, FARKLE_LEVELS, generateEndlessLevel } from "./levels";

function levelProblems(data: FarkleLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(data.num) || data.num < 1) push("farkle/num", `Level number ${data.num} must be a positive integer.`);
  if (!data.name.trim()) push("farkle/name", "Level name is empty.");
  if (!Number.isInteger(data.target) || data.target <= 0) {
    push("farkle/target", `Target ${data.target} must be a positive integer.`);
  }
  if (!Number.isInteger(data.startP) || data.startP < 0) {
    push("farkle/start-player", `Player start ${data.startP} must be a non-negative integer.`);
  }
  if (!Number.isInteger(data.startR) || data.startR < 0) {
    push("farkle/start-rival", `Rival start ${data.startR} must be a non-negative integer.`);
  }
  if (data.startP >= data.target) push("farkle/player-at-target", `Player starts at ${data.startP}, target is ${data.target}.`);
  if (data.startR >= data.target) push("farkle/rival-at-target", `Rival starts at ${data.startR}, target is ${data.target}.`);
  if (!Number.isInteger(data.maxTurns) || data.maxTurns < 0) {
    push("farkle/max-turns", `Turn limit ${data.maxTurns} must be 0 (endless) or a positive integer.`);
  } else if (data.maxTurns > 0 && data.maxTurns < 4) {
    push("farkle/turn-limit", `Turn limit ${data.maxTurns} leaves no room for a full round.`);
  }
  if (!Number.isInteger(data.seed) || data.seed < 0) push("farkle/seed", `Seed ${data.seed} must be a non-negative integer.`);
  if (!Number.isInteger(data.farkleLimit) || data.farkleLimit < 1) {
    push("farkle/farkle-limit", `Farkle limit ${data.farkleLimit} must be at least 1.`);
  }
  if (!Number.isInteger(data.farklePenalty) || data.farklePenalty < 0) {
    push("farkle/farkle-penalty", `Farkle penalty ${data.farklePenalty} must be a non-negative integer.`);
  }
  if (!Number.isFinite(data.ai) || data.ai < 0 || data.ai > 1) {
    push("farkle/ai", `Bot skill ${data.ai} must be between 0 and 1.`);
  }
  return problems;
}

const validator: LevelValidator<FarkleLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) =>
    level.data.target > level.data.startP &&
    level.data.target > level.data.startR &&
    (level.data.maxTurns === 0 || level.data.maxTurns >= 4),
  // No countSolutions: every Farkle turn is a dice sequence with many lines.
};

describe("farkle campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(FARKLE_CAMPAIGN, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(FARKLE_CAMPAIGN.levels).toHaveLength(100);
    expect(FARKLE_LEVELS).toHaveLength(100);
    expect(FARKLE_CAMPAIGN.levels[0]?.id).toBe("farkle-001");
    expect(FARKLE_LEVELS[0]).toMatchObject({
      num: 1,
      name: "Warmup Toss",
      target: 1500,
      seed: 2654435761,
      ai: 0.3,
    });
    expect(FARKLE_LEVELS[49]).toMatchObject({ num: 50, name: "Halfway Crown", target: 7500, startR: 800 });
    expect(FARKLE_LEVELS[99]).toMatchObject({
      num: 100,
      name: "Destiny Roll",
      target: 15000,
      farklePenalty: 1500,
      ai: 0.8,
    });
    // Checksums over the legacy table catch any transcription slip.
    const sum = (pick: (level: FarkleLevel) => number): number => FARKLE_LEVELS.reduce((total, level) => total + pick(level), 0);
    expect(sum((level) => level.target)).toBe(752350);
    expect(sum((level) => level.seed)).toBe(215056027034);
    expect(sum((level) => level.startR)).toBe(28200);
    expect(sum((level) => level.maxTurns)).toBe(5033);
  });

  it("generates deterministic, fair levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = FARKLE_CAMPAIGN.generate(index);
      const second = FARKLE_CAMPAIGN.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`farkle-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.target).toBeGreaterThan(first.data.startP);
      expect(first.data.target).toBeGreaterThan(first.data.startR);
      expect(levelProblems(first.data)).toEqual([]);
    }
    expect(generateEndlessLevel(101).data.name).toBe("Endless Vault 1");
  });
});
