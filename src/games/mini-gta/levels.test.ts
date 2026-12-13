import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import { MISSIONS, POI_DEFS, missionForLevel } from "./logic";
import type { MiniGtaLevelData } from "./logic";
import {
  CAMPAIGN_TOTAL,
  MINI_GTA_LEVELS,
  generateEndlessLevel,
  levelDataFor,
  miniGtaCampaign,
  miniGtaLevelValidator,
  validateMiniGtaLevel,
} from "./levels";

describe("mini-gta campaign", () => {
  it("passes the shared campaign validator", async () => {
    const issues = await validateCampaign(miniGtaCampaign, miniGtaLevelValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy campaign levels first, in their original order", () => {
    expect(CAMPAIGN_TOTAL).toBe(100);
    expect(MINI_GTA_LEVELS).toHaveLength(100);
    expect(MINI_GTA_LEVELS[0]?.name).toBe("First Contact 1");
    expect(MINI_GTA_LEVELS[0]?.base).toBe(0);
    expect(MINI_GTA_LEVELS[9]?.name).toBe("Final Job 1");
    expect(MINI_GTA_LEVELS[10]?.name).toBe("First Contact 2");
    expect(MINI_GTA_LEVELS[99]?.name).toBe("Final Job 10");
    expect(MINI_GTA_LEVELS.map((level) => level.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );

    const counts = new Map<number, number>();
    for (const level of MINI_GTA_LEVELS) {
      counts.set(level.base, (counts.get(level.base) ?? 0) + 1);
    }
    expect(counts.size).toBe(MISSIONS.length);
    expect([...counts.values()]).toEqual(Array.from({ length: MISSIONS.length }, () => 10));
  });

  it("generates endless levels deterministically from 101", () => {
    const first = miniGtaCampaign.generate(101);
    const second = miniGtaCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("mini-gta-endless-101");
    expect(generateEndlessLevel(101)).toEqual(first.data);
    expect(first.data.endless).toBe(true);
  });

  it("keeps generated levels solvable deep into endless mode", () => {
    for (const index of [101, 150, 400, 999, 5000]) {
      const level = { id: `mini-gta-endless-${index}`, index, data: generateEndlessLevel(index) };
      expect(miniGtaLevelValidator.isSolvable?.(level), `level ${index}`).toBe(true);
    }
  });

  it("expands every level into a playable mission", () => {
    for (const index of [1, 2, 6, 10, 50, 99, 100, 101, 250]) {
      const data = levelDataFor(index);
      const mission = missionForLevel(data);
      expect(mission.steps.length).toBeGreaterThan(0);
      expect(mission.reward).toBeGreaterThan(0);
      expect(mission.levelNum).toBe(index);
      for (const step of mission.steps) {
        if (step.poi) expect(Object.keys(POI_DEFS)).toContain(step.poi);
      }
    }
  });

  it("flags a broken level payload", () => {
    const broken = {
      id: 1,
      name: "",
      base: 99,
      rewardMul: 0,
      timeMul: 0,
      heatAdd: -1,
      enemyMul: 0,
    } as unknown as MiniGtaLevelData;
    const problems = validateMiniGtaLevel(broken, 1);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });
});
