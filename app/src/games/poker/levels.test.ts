import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { AI_STYLES, type PokerLevelData } from "./logic";
import { POKER_CAMPAIGN, POKER_LEVELS, generateEndlessLevel } from "./levels";

const STYLE_IDS = new Set(AI_STYLES.map((style) => style.id));

function levelProblems(data: PokerLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(data.sb) || data.sb <= 0) push("poker/sb", `Small blind ${data.sb} must be a positive integer.`);
  if (!Number.isInteger(data.bb) || data.bb <= 0) push("poker/bb", `Big blind ${data.bb} must be a positive integer.`);
  if (data.bb < data.sb) push("poker/blinds", `Big blind ${data.bb} is below the small blind ${data.sb}.`);
  if (!Number.isInteger(data.playerChips) || data.playerChips <= 0) {
    push("poker/stack", `Player stack ${data.playerChips} must be a positive integer.`);
  } else if (data.playerChips < data.bb * 50) {
    push("poker/short-stack", `Player stack ${data.playerChips} is under 50 big blinds (${data.bb * 50}).`);
  }
  if (!data.objective.trim()) push("poker/objective", "Objective is empty.");
  if (data.rivals.length < 1 || data.rivals.length > 3) {
    push("poker/rivals", `Expected 1-3 rivals, got ${data.rivals.length}.`);
  }
  for (const rival of data.rivals) {
    if (!rival.name.trim()) push("poker/rival-name", "Rival name is empty.");
    if (!/^#[0-9a-f]{6}$/i.test(rival.color)) push("poker/rival-color", `Rival color ${rival.color} is not a hex color.`);
    if (!STYLE_IDS.has(rival.styleId)) push("poker/rival-style", `Unknown rival style ${rival.styleId}.`);
    if (!Number.isInteger(rival.chips) || rival.chips <= 0) {
      push("poker/rival-chips", `Rival ${rival.name} has invalid chips ${rival.chips}.`);
    } else if (rival.chips > data.playerChips) {
      push("poker/rival-stack", `Rival ${rival.name} (${rival.chips}) out-stacks the player (${data.playerChips}).`);
    }
  }
  return problems;
}

function isFair(data: PokerLevelData): boolean {
  return (
    data.sb > 0 &&
    data.bb > 0 &&
    data.rivals.length >= 1 &&
    data.rivals.length <= 3 &&
    data.playerChips >= data.bb * 50 &&
    data.rivals.every((rival) => rival.chips > 0 && rival.chips <= data.playerChips)
  );
}

const validator: LevelValidator<PokerLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isFair(level.data),
  // No countSolutions: a Hold'em table has many valid play lines by nature.
};

describe("poker campaign", () => {
  it("validates 100 legacy tables plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(POKER_CAMPAIGN, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(POKER_CAMPAIGN.levels).toHaveLength(100);
    expect(POKER_LEVELS).toHaveLength(100);
    expect(POKER_CAMPAIGN.levels[0]?.id).toBe("poker-001");
    expect(POKER_LEVELS[0]).toMatchObject({ sb: 10, bb: 20, playerChips: 1400 });
    expect(POKER_LEVELS[0]?.rivals[0]).toMatchObject({ name: "Amber", styleId: "station", chips: 900 });
    expect(POKER_CAMPAIGN.levels[99]?.id).toBe("poker-100");
    expect(POKER_LEVELS[99]).toMatchObject({ sb: 130, bb: 260, playerChips: 16600 });
    expect(POKER_LEVELS[99]?.rivals).toHaveLength(3);
    for (const level of POKER_LEVELS) expect(level.objective).toBe("Bust all rivals");
  });

  it("generates deterministic, fair levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = POKER_CAMPAIGN.generate(index);
      const second = POKER_CAMPAIGN.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`poker-${index}`);
      expect(first.data.playerChips).toBeGreaterThanOrEqual(first.data.bb * 50);
      expect(first.data.rivals.length).toBeGreaterThanOrEqual(2);
      for (const rival of first.data.rivals) {
        expect(rival.chips).toBeGreaterThan(0);
        expect(rival.chips).toBeLessThanOrEqual(first.data.playerChips);
      }
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("keeps the carried stack fair in endless play", () => {
    const level = generateEndlessLevel(150, 123_456);
    expect(level.data.playerChips).toBeGreaterThanOrEqual(level.data.bb * 50);
    for (const rival of level.data.rivals) expect(rival.chips).toBeLessThanOrEqual(level.data.playerChips);
  });
});
