import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  COLS,
  ENEMY_ROWS,
  type ClashTacticLevelData,
  MAX_UNIT_LEVEL,
  isStageSolvable,
  unitDef,
  UNIT_IDS,
} from "./logic";
import { CAMPAIGN_LEVELS, LEGACY_LEVELS, clashTacticCampaign, levelConfig } from "./levels";

function levelProblems(level: ClashTacticLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("clash-tactic/name", "Level name is empty.");
  if (!Number.isInteger(level.legacyId) || level.legacyId < 1) {
    push("clash-tactic/legacy-id", "Level id must be a positive integer.");
  }
  if (!Number.isInteger(level.startElixir) || level.startElixir < 1) {
    push("clash-tactic/start-elixir", "Start elixir must be a positive integer.");
  }
  for (const key of ["playerHp", "enemyHp", "maxRounds"] as const) {
    if (!Number.isInteger(level[key]) || level[key] <= 0) {
      push(`clash-tactic/${key}`, `${key} must be a positive integer.`);
    }
  }
  if (!Number.isInteger(level.cap) || level.cap < 1 || level.cap > 6) {
    push("clash-tactic/cap", "Unit cap must be an integer between 1 and 6.");
  }
  if (level.objective.type !== "defeat") push("clash-tactic/objective", "Every stage must use the defeat objective.");
  if (!Number.isFinite(level.ai.buy) || level.ai.buy < 0 || level.ai.buy > 1) {
    push("clash-tactic/ai-buy", "AI buy chance must be between 0 and 1.");
  }
  if (!Number.isFinite(level.ai.reroll) || level.ai.reroll < 0 || level.ai.reroll > 1) {
    push("clash-tactic/ai-reroll", "AI reroll chance must be between 0 and 1.");
  }

  const checkSpawn = (spawn: ClashTacticLevelData["enemyBoard"][number], where: string): void => {
    if (!UNIT_IDS.includes(spawn.defId)) push("clash-tactic/unit", `${where}: unknown unit "${spawn.defId}".`);
    const level = spawn.level ?? 1;
    if (!Number.isInteger(level) || level < 1 || level > MAX_UNIT_LEVEL) {
      push("clash-tactic/unit-level", `${where}: unit level must be 1-${MAX_UNIT_LEVEL}.`);
    }
    if (!Number.isInteger(spawn.x) || spawn.x < 0 || spawn.x >= COLS) push("clash-tactic/unit-x", `${where}: x out of range.`);
    if (!Number.isInteger(spawn.y) || spawn.y < 0 || spawn.y >= ENEMY_ROWS) {
      push("clash-tactic/unit-y", `${where}: y must be an enemy row.`);
    }
  };

  const occupied = new Set<string>();
  level.enemyBoard.forEach((spawn, index) => {
    checkSpawn(spawn, `enemy board ${index + 1}`);
    const key = `${spawn.x},${spawn.y}`;
    if (occupied.has(key)) push("clash-tactic/overlap", `Two enemy units share cell ${key}.`);
    occupied.add(key);
  });
  level.waves.forEach((wave, waveIndex) => {
    if (!Number.isInteger(wave.round) || wave.round < 1 || wave.round > level.maxRounds) {
      push("clash-tactic/wave-round", `Wave ${waveIndex + 1} round must be within the stage rounds.`);
    }
    if (wave.units.length === 0) push("clash-tactic/wave-empty", `Wave ${waveIndex + 1} has no units.`);
    wave.units.forEach((spawn, unitIndex) => checkSpawn(spawn, `wave ${waveIndex + 1} unit ${unitIndex + 1}`));
  });

  return problems;
}

const validator: LevelValidator<ClashTacticLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isStageSolvable(level.data),
  // No countSolutions: many army compositions and merge orders can win a stage.
};

describe("clash-tactic campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(clashTacticCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    60_000,
  );

  it("keeps all 100 legacy levels in order", () => {
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(clashTacticCampaign.levels[0]?.id).toBe("clash-tactic-001");
    expect(clashTacticCampaign.levels[0]?.data.name).toBe("Goblin Scout");
    expect(clashTacticCampaign.levels[99]?.id).toBe("clash-tactic-100");
    expect(clashTacticCampaign.levels[99]?.data.name).toBe("Crown of Tactics");
    LEGACY_LEVELS.forEach((level, index) => {
      expect(level.legacyId, `level ${index + 1}`).toBe(index + 1);
    });
  });

  it("keeps the legacy unit roster on every enemy board", () => {
    for (const level of LEGACY_LEVELS) {
      for (const spawn of level.enemyBoard) {
        expect(UNIT_IDS, `level ${level.legacyId}`).toContain(spawn.defId);
        expect(unitDef(spawn.defId).name.length, `level ${level.legacyId}`).toBeGreaterThan(0);
      }
    }
  });

  it("generates deterministic, solvable endless levels past 100", () => {
    for (const index of [101, 102, 105, 110, 150, 250]) {
      const first = clashTacticCampaign.generate(index);
      const second = clashTacticCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`clash-tactic-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.legacyId).toBe(index);
      expect(isStageSolvable(first.data), first.id).toBe(true);
    }
  });

  it("serves campaign levels by index", () => {
    expect(levelConfig(1).name).toBe("Goblin Scout");
    expect(levelConfig(100).name).toBe("Crown of Tactics");
    expect(levelConfig(101).name).toContain("Endless");
    expect(levelConfig(101).legacyId).toBe(101);
  });
});
