import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { MAX_SCORECARD, ROUNDS, type YahtzeeLevel } from "./logic";
import {
  CAMPAIGN_LEVELS,
  LEGACY_LEVELS,
  YAHTZEE_CAMPAIGN,
  YAHTZEE_LEVELS,
  generateEndlessLevel,
} from "./levels";

function levelProblems(data: YahtzeeLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(data.id) || data.id < 1) push("yahtzee/id", `Level id ${data.id} must be a positive integer.`);
  if (!Number.isInteger(data.target) || data.target < 1) {
    push("yahtzee/target", `Target ${data.target} must be a positive integer.`);
  } else if (data.target > MAX_SCORECARD) {
    push("yahtzee/target-high", `Target ${data.target} exceeds the scorecard maximum ${MAX_SCORECARD}.`);
  }
  if (!Number.isInteger(data.startBonus) || data.startBonus < 0) {
    push("yahtzee/start-bonus", `Start bonus ${data.startBonus} must be a non-negative integer.`);
  } else if (data.startBonus > MAX_SCORECARD) {
    push("yahtzee/start-bonus-high", `Start bonus ${data.startBonus} already exceeds a scorecard.`);
  }
  if (!Number.isInteger(data.rounds) || data.rounds < 1 || data.rounds > ROUNDS) {
    push("yahtzee/rounds", `Rounds ${data.rounds} must be an integer 1-${ROUNDS}.`);
  }
  if (!Number.isInteger(data.seed) || data.seed < 0) push("yahtzee/seed", `Seed ${data.seed} must be a non-negative integer.`);
  if (!Number.isFinite(data.bot.skill) || data.bot.skill < 0 || data.bot.skill > 1) {
    push("yahtzee/bot-skill", `Bot skill ${data.bot.skill} must be between 0 and 1.`);
  }
  if (!Number.isFinite(data.bot.blunder) || data.bot.blunder < 0 || data.bot.blunder > 1) {
    push("yahtzee/bot-blunder", `Bot blunder ${data.bot.blunder} must be between 0 and 1.`);
  }
  if (!data.bot.name.trim()) push("yahtzee/bot-name", "Bot name is empty.");
  return problems;
}

const validator: LevelValidator<YahtzeeLevel> = {
  validate: (level) => levelProblems(level.data),
  // Yahtzee is a chance game: the target just has to sit inside the reachable
  // scorecard envelope for a full 13-round match.
  isSolvable: (level) => {
    const data = level.data;
    return data.target >= 1 && data.target <= MAX_SCORECARD && data.rounds >= 1 && data.rounds <= ROUNDS;
  },
  // No countSolutions: every dice sequence has many valid play lines.
};

describe("yahtzee campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(YAHTZEE_CAMPAIGN, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(YAHTZEE_CAMPAIGN.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(YAHTZEE_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(YAHTZEE_CAMPAIGN.levels[0]?.id).toBe("yahtzee-001");
    expect(YAHTZEE_CAMPAIGN.levels[99]?.id).toBe("yahtzee-100");
    expect(YAHTZEE_LEVELS[0]).toMatchObject({
      id: 1,
      startBonus: 15,
      target: 77,
      rounds: 13,
      seed: 1103527590,
      bot: { skill: 0.13, blunder: 0.5, name: "Rookie" },
    });
    expect(YAHTZEE_LEVELS[49]).toMatchObject({ id: 50, target: 153, bot: { name: "Sharp" } });
    expect(YAHTZEE_LEVELS[99]).toMatchObject({
      id: 100,
      target: 240,
      bot: { skill: 0.92, blunder: 0.05, name: "Legend" },
    });

    // Checksums over the legacy table catch any transcription slip.
    const sum = (pick: (level: YahtzeeLevel) => number): number =>
      YAHTZEE_LEVELS.reduce((total, level) => total + pick(level), 0);
    expect(sum((level) => level.target)).toBe(15710);
    expect(sum((level) => level.seed)).toBe(212634036342);
    expect(sum((level) => level.startBonus)).toBe(375);
    expect(sum((level) => level.rounds)).toBe(1300);
    expect(sum((level) => Math.round(level.bot.skill * 100))).toBe(5240);
    expect(sum((level) => Math.round(level.bot.blunder * 100))).toBe(2728);
  });

  it("keeps the difficulty ramp rising across the campaign", () => {
    const levels = YAHTZEE_CAMPAIGN.levels;
    expect(levels[0]?.difficulty).toBe(1);
    expect(levels[49]?.difficulty).toBe(5);
    expect(levels[99]?.difficulty).toBe(10);
    for (let index = 1; index < levels.length; index += 1) {
      const previous = levels[index - 1]?.data;
      const current = levels[index]?.data;
      expect(current?.target ?? 0).toBeGreaterThanOrEqual(previous?.target ?? 0);
      expect(current?.bot.skill ?? 0).toBeGreaterThanOrEqual(previous?.bot.skill ?? 0);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = YAHTZEE_CAMPAIGN.generate(index);
      const second = YAHTZEE_CAMPAIGN.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`yahtzee-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.target).toBeGreaterThanOrEqual(240);
      expect(first.data.target).toBeLessThanOrEqual(300);
      expect(levelProblems(first.data)).toEqual([]);
    }
    expect(generateEndlessLevel(101).data).toMatchObject({
      id: 101,
      target: 241,
      seed: (101 * 1103515245 + 12345) >>> 0,
      bot: { skill: 0.92, blunder: 0.05, name: "Legend" },
    });
    expect(generateEndlessLevel(126).data.bot.name).toBe("Mythic");
  });
});
