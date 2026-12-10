import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import { MAPS, WAVES, generateMap, mulberry32, type TowerGuardLevelData } from "./logic";
import {
  CAMPAIGN_LEVELS,
  generateEndlessLevel,
  levelData,
  levelLabel,
  towerGuardCampaign,
  towerGuardValidator,
  validateTowerGuardLevel,
} from "./levels";

const endlessSample = (index: number): TowerGuardLevelData => generateEndlessLevel(index);

describe("tower-guard campaign", () => {
  it("passes the shared campaign validator", async () => {
    const issues = await validateCampaign(towerGuardCampaign, towerGuardValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 240_000);

  it("keeps all 100 legacy levels first, in their original order", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(towerGuardCampaign.levels).toHaveLength(100);
    expect(towerGuardCampaign.levels[0]?.data.name).toBe("First Post");
    expect(towerGuardCampaign.levels[99]?.data.name).toBe("Grand Master");
    expect(towerGuardCampaign.levels.map((level) => level.data.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
    expect(towerGuardCampaign.levels.every((level) => level.data.wavePlan.length === WAVES)).toBe(true);
  });

  it("generates endless levels deterministically from 101", () => {
    const first = towerGuardCampaign.generate(101);
    const second = towerGuardCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("tower-guard-endless-101");
    expect(first.data.endless).toBe(true);
    expect(generateEndlessLevel(101)).toEqual(first.data);
  });

  it("maps static and endless indexes through levelData", () => {
    expect(levelData(1)).toEqual(towerGuardCampaign.levels[0]?.data);
    expect(levelData(100)).toEqual(towerGuardCampaign.levels[99]?.data);
    expect(levelData(101)).toEqual(generateEndlessLevel(101));
    expect(levelLabel(1)).toContain("First Post");
    expect(levelLabel(101)).toContain("Endless");
  });

  it("keeps generated endless levels valid deep into the campaign", () => {
    for (const index of [101, 150, 400, 999]) {
      const data = endlessSample(index);
      expect(validateTowerGuardLevel(data, index), `endless ${index}`).toEqual([]);
      expect(data.waypoints?.length ?? 0).toBeGreaterThan(1);
      expect(data.wavePlan).toHaveLength(WAVES);
    }
  });

  it("keeps the legacy map table and a deterministic map generator", () => {
    expect(MAPS).toHaveLength(16);
    expect(MAPS[0]?.name).toBe("Switchback");
    expect(MAPS[15]?.name).toBe("Citadel");
    const first = generateMap(mulberry32(12345));
    const second = generateMap(mulberry32(12345));
    expect(first).toEqual(second);
    expect(first.cells.length).toBeGreaterThanOrEqual(26);
  });

  it("flags a broken level", async () => {
    const broken = {
      id: 0,
      name: " ",
      map: 99,
      startGold: -5,
      lives: 0,
      wavePlan: [],
    } as unknown as TowerGuardLevelData;
    const problems = await towerGuardValidator.validate({ id: "broken", index: 1, data: broken });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });
});
