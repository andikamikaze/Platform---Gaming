import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { GRID_SIZE, MAX_TIER, TROOP_KEYS, isBattleLevelSolvable } from "./logic";
import {
  CAMPAIGN_LEVELS,
  type ClashQuestLevel,
  LEGACY_LEVELS,
  clashQuestCampaign,
  levelConfig,
} from "./levels";

function levelProblems(level: ClashQuestLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("clash-quest/name", "Level name is empty.");
  if (!Number.isInteger(level.legacyId) || level.legacyId < 1) {
    push("clash-quest/legacy-id", "Level id must be a positive integer.");
  }
  if (!Number.isInteger(level.world) || level.world < 1) {
    push("clash-quest/world", "World must be a positive integer.");
  }
  if (!Number.isFinite(level.reward) || level.reward <= 0) {
    push("clash-quest/reward", "Reward must be positive.");
  }
  if (!Number.isFinite(level.timeLimit) || level.timeLimit <= 0) {
    push("clash-quest/time-limit", "Time limit must be positive.");
  }
  if (level.objective.type !== "clear") {
    push("clash-quest/objective", "Every battle level must use the clear objective.");
  }
  if (level.limits?.timeSeconds !== level.timeLimit) {
    push("clash-quest/limits", "limits.timeSeconds must match the battle time limit.");
  }
  if (level.startTroops.length < 1 || level.startTroops.length > GRID_SIZE) {
    push("clash-quest/start-troops", `Start army must have 1-${GRID_SIZE} troops.`);
  }
  for (const card of level.startTroops) {
    if (!TROOP_KEYS.includes(card.type)) push("clash-quest/troop-type", `Unknown troop type "${card.type}".`);
    if (!Number.isInteger(card.tier) || card.tier < 1 || card.tier > MAX_TIER) {
      push("clash-quest/troop-tier", `Troop tier must be 1-${MAX_TIER}, got ${card.tier}.`);
    }
  }
  if (level.waves.length === 0) push("clash-quest/waves", "A level needs at least one enemy wave.");
  level.waves.forEach((wave, index) => {
    if (!wave.name.trim()) push("clash-quest/wave-name", `Wave ${index + 1} has no name.`);
    if (!Number.isInteger(wave.count) || wave.count < 1) {
      push("clash-quest/wave-count", `Wave ${index + 1} needs a positive integer count.`);
    }
    for (const key of ["hp", "atk", "spd", "range"] as const) {
      if (!Number.isFinite(wave[key]) || wave[key] <= 0) {
        push("clash-quest/wave-stat", `Wave ${index + 1} has an invalid ${key}.`);
      }
    }
  });

  return problems;
}

const validator: LevelValidator<ClashQuestLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isBattleLevelSolvable(level.data),
  // No countSolutions: a battle has many winning armies and merge orders.
};

describe("clash-quest campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(clashQuestCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    60_000,
  );

  it("keeps all 100 legacy levels in order", () => {
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(clashQuestCampaign.levels[0]?.id).toBe("clash-quest-001");
    expect(clashQuestCampaign.levels[0]?.data.name).toBe("Ember Path");
    expect(clashQuestCampaign.levels[99]?.id).toBe("clash-quest-100");
    expect(clashQuestCampaign.levels[99]?.data.name).toBe("Elder Dragon");
    LEGACY_LEVELS.forEach((level, index) => {
      expect(level.legacyId, `level ${index + 1}`).toBe(index + 1);
    });
  });

  it("keeps the legacy world and boss cadence", () => {
    for (const level of LEGACY_LEVELS) {
      expect(level.world).toBe(Math.ceil(level.legacyId / 10));
      expect(level.boss).toBe(level.legacyId % 10 === 0);
    }
  });

  it("has a winning army for every static level", () => {
    for (const level of LEGACY_LEVELS) {
      expect(isBattleLevelSolvable(level), `level ${level.legacyId}`).toBe(true);
    }
  });

  it("generates deterministic, solvable endless levels past 100", () => {
    for (const index of [101, 102, 105, 110, 150, 250]) {
      const first = clashQuestCampaign.generate(index);
      const second = clashQuestCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`clash-quest-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.legacyId).toBe(index);
      expect(isBattleLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("serves campaign levels by index", () => {
    expect(levelConfig(1).name).toBe("Ember Path");
    expect(levelConfig(100).name).toBe("Elder Dragon");
    expect(levelConfig(101).name).toContain("Endless");
    expect(levelConfig(101).legacyId).toBe(101);
  });
});
