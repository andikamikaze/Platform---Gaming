import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { EVENT_DEFS, type QuestLevelDef } from "./logic";
import { CAMPAIGN_LEVELS, LEGACY_LEVELS, levelConfig, onePageQuestCampaign } from "./levels";

const LEVELS_LAST_THRESHOLD = LEGACY_LEVELS[LEGACY_LEVELS.length - 1]?.threshold ?? 385000;

function levelProblems(level: QuestLevelDef, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  if (!level.name.trim()) push("one-page-quest/name", "Level name is empty.");
  if (!Number.isFinite(level.threshold) || level.threshold <= 0) {
    push("one-page-quest/threshold", `Threshold must be positive, got ${level.threshold}.`);
  }
  if (level.act !== 1 && level.act !== 2 && level.act !== 3) {
    push("one-page-quest/act", `Unknown act ${level.act}.`);
  }
  if (!(level.event in EVENT_DEFS)) push("one-page-quest/event", `Unknown event "${level.event}".`);
  if (!Number.isFinite(level.reward.gold) || level.reward.gold < 0) {
    push("one-page-quest/reward", `Reward gold must be >= 0, got ${level.reward.gold}.`);
  }
  if (level.boss !== (index % 4 === 0)) {
    push("one-page-quest/boss", `Level ${index} should${index % 4 === 0 ? "" : " not"} be a boss.`);
  }
  return problems;
}

const validator: LevelValidator<QuestLevelDef> = {
  validate: (level) => levelProblems(level.data, level.index),
  // Upgrades are unbounded across the campaign, so any finite positive
  // threshold is reachable; the structural check above is the real gate.
  isSolvable: (level) => Number.isFinite(level.data.threshold) && level.data.threshold > 0,
  // A fight has many possible dice selections, not a single solution.
};

describe("one-page-quest campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(onePageQuestCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    60_000,
  );

  it("keeps all 100 legacy encounters in order", () => {
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(onePageQuestCampaign.levels[0]?.id).toBe("one-page-quest-001");
    expect(onePageQuestCampaign.levels[0]?.data.name).toBe("Spore Lurker");
    expect(onePageQuestCampaign.levels[99]?.id).toBe("one-page-quest-100");
    expect(onePageQuestCampaign.levels[99]?.data.name).toBe("The One-Page Overlord");
  });

  it("keeps the legacy difficulty curve (thresholds never decrease)", () => {
    let previous = 0;
    for (const level of LEGACY_LEVELS) {
      expect(level.threshold, level.name).toBeGreaterThanOrEqual(previous);
      previous = level.threshold;
    }
    expect(LEGACY_LEVELS[0]?.threshold).toBe(25);
    expect(LEGACY_LEVELS[99]?.threshold).toBe(385000);
  });

  it("generates deterministic endless encounters past 100", () => {
    for (const index of [101, 102, 104, 150]) {
      const first = onePageQuestCampaign.generate(index);
      const second = onePageQuestCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`one-page-quest-${index}`);
      expect(first.data.threshold).toBeGreaterThan(LEVELS_LAST_THRESHOLD);
      expect(first.data.boss).toBe(index % 4 === 0);
    }
  });

  it("serves campaign levels by index", () => {
    expect(levelConfig(1).name).toBe("Spore Lurker");
    expect(levelConfig(100).name).toBe("The One-Page Overlord");
    expect(levelConfig(101).endless).toBe(true);
    expect(levelConfig(101).name).toContain("Void Remnant");
  });
});
