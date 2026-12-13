import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  DEFAULT_WEIGHTS,
  GRID,
  LVLMAX,
  analyze,
  generateLayout,
  isHallDef,
  type VillageMode,
} from "./logic";
import {
  LEGACY_MISSIONS,
  clashVillageCampaign,
  generateMission,
  type MissionDef,
} from "./levels";

function missionProblems(mission: MissionDef): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string, severity: "error" | "warning" = "error"): void => {
    problems.push({ severity, code, message });
  };
  if (!(mission.mode in GRID)) push("cv/mode", `Unknown mode "${mission.mode}".`);
  const maxHall = LVLMAX[mission.mode] ?? 0;  if (!Number.isInteger(mission.hall) || mission.hall < 1 || mission.hall > maxHall) {
    push("cv/hall", `Hall ${mission.hall} out of range 1-${maxHall} for ${mission.mode}.`);
  }
  if (!mission.name.trim()) push("cv/name", "Mission name is empty.");
  if (!mission.seed.trim()) push("cv/seed", "Mission seed is empty.");
  if (!mission.arch.trim()) push("cv/arch", "Mission arch is empty.");
  const objective = mission.objective;
  if (!objective || objective.starsMin < 1 || objective.starsMin > 3) {
    push("cv/objective-stars", "Objective star target must be 1-3.");
  }
  if (!objective || objective.pctMin < 0 || objective.pctMin > 100) {
    push("cv/objective-pct", "Objective destruction target must be 0-100.");
  }
  if (!(mission.startGold >= 0) || !(mission.startElixir >= 0)) {
    push("cv/start-resources", "Starting resources must not be negative.");
  }
  if (!(mission.lootMult > 0)) push("cv/loot", "Loot multiplier must be positive.");
  if (!(mission.enemyScale > 0)) push("cv/enemy-scale", "Enemy scale must be positive.");

  if (!(mission.mode in GRID)) return problems;
  const district = mission.mode === "cc" ? mission.district : "peak";
  const first = generateLayout(mission.mode, mission.hall, district, mission.arch, mission.seed);
  const second = generateLayout(mission.mode, mission.hall, district, mission.arch, mission.seed);
  if (JSON.stringify(first) !== JSON.stringify(second)) {
    push("cv/layout-deterministic", "Enemy layout generation is not deterministic.");
  }
  if (!first.length) push("cv/layout-empty", "Enemy layout generated no buildings.");
  if (!first.some((building) => isHallDef(building.def))) {
    push("cv/layout-hall", "Enemy layout has no hall.");
  }
  const { w: W, h: H } = GRID[mission.mode];
  for (const building of first) {
    if (building.x < 0 || building.y < 0 || building.x + building.w > W || building.y + building.h > H) {
      push("cv/layout-bounds", `Building ${building.def} is outside the ${W}x${H} grid.`);
    }
  }
  for (let i = 0; i < first.length; i += 1) {
    for (let j = i + 1; j < first.length; j += 1) {
      const a = first[i];
      const b = first[j];
      if (!a || !b) continue;
      if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) {
        push("cv/layout-overlap", `${a.def} overlaps ${b.def}.`);
      }
    }
  }
  const weights = DEFAULT_WEIGHTS[mission.mode === "hv" ? "hvWar" : mission.mode];
  if (!analyze(first, mission.mode, mission.hall, district, weights).ok) {
    push("cv/layout-analysis", "GBIS analysis could not evaluate the enemy layout.");
  }
  return problems;
}

const validator: LevelValidator<MissionDef> = {
  validate: (level) => missionProblems(level.data),
};

describe("clash-village campaign", () => {
  it("validates 100 handcrafted missions plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(clashVillageCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-mission table intact", () => {
    expect(LEGACY_MISSIONS).toHaveLength(100);
    expect(clashVillageCampaign.levels).toHaveLength(100);
    expect(clashVillageCampaign.levels[0]?.id).toBe("clash-village-001");
    expect(clashVillageCampaign.levels[99]?.id).toBe("clash-village-100");
    expect(LEGACY_MISSIONS[0]).toMatchObject({
      id: 1,
      name: "Village Scout",
      mode: "hv",
      hall: 1,
      arch: "ring",
      objective: { starsMin: 1, pctMin: 20 },
    });
    expect(LEGACY_MISSIONS[99]).toMatchObject({
      id: 100,
      name: "Eternal Siege",
      mode: "bb",
      hall: 10,
      arch: "noring",
      objective: { starsMin: 2, pctMin: 60 },
    });
    for (const [position, level] of clashVillageCampaign.levels.entries()) {
      expect(level.index).toBe(position + 1);
      expect(level.data.id).toBe(position + 1);
    }
  });

  it("generates deterministic endless missions past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = clashVillageCampaign.generate(index);
      const second = clashVillageCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`clash-village-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.id).toBe(index);
      expect(missionProblems(first.data)).toEqual([]);
      expect(generateMission(index)).toEqual(first.data);
    }
  });

  it("reports malformed mission data", () => {
    const broken: MissionDef = {
      ...(LEGACY_MISSIONS[0] as MissionDef),
      mode: "zz" as VillageMode,
      hall: 0,
      seed: "",
      arch: "",
      name: "",
      objective: { starsMin: 9, pctMin: -1 },
      startGold: -1,
      startElixir: -1,
      lootMult: 0,
      enemyScale: 0,
    };
    expect(missionProblems(broken).length).toBeGreaterThan(4);
  });
});
