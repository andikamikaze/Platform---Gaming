import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  COLLECT_KEYS,
  SEGMENT_COUNT,
  simulateLevel,
  type LuckyWheelLevelData,
} from "./logic";
import { CAMPAIGN_LEVELS, LEGACY_LEVELS, levelConfig, luckyWheelCampaign } from "./levels";

function levelProblems(data: LuckyWheelLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!data.name.trim()) push("lucky-wheel/name", "Level name is empty.");
  if (!Number.isInteger(data.modal) || data.modal < 0) {
    push("lucky-wheel/modal", `Starting balance ${String(data.modal)} must be a whole number >= 0.`);
  }
  if (!Number.isInteger(data.spinCost) || data.spinCost < 1) {
    push("lucky-wheel/spin-cost", `Spin cost ${String(data.spinCost)} must be a positive integer.`);
  }
  if (!Number.isInteger(data.maxSpins) || data.maxSpins < 1) {
    push("lucky-wheel/max-spins", `Spin limit ${String(data.maxSpins)} must be a positive integer.`);
  }
  if (!Number.isInteger(data.seed) || data.seed <= 0 || data.seed > 0xffffffff) {
    push("lucky-wheel/seed", `Seed must be a positive uint32, got ${String(data.seed)}.`);
  }
  if (data.script.length === 0 || data.script.length > data.maxSpins) {
    push(
      "lucky-wheel/script",
      `Script has ${data.script.length} wedges but the spin limit is ${data.maxSpins}.`,
    );
  }
  if (data.script.some((wedge) => !Number.isInteger(wedge) || wedge < 0 || wedge >= SEGMENT_COUNT)) {
    push("lucky-wheel/script-wedge", "Script references a wedge outside the wheel.");
  }

  const target = data.target;
  if (target.type === "balance") {
    if (!Number.isInteger(target.value) || target.value <= 0) {
      push("lucky-wheel/target", `Balance target ${String(target.value)} must be a positive integer.`);
    } else if (target.value <= data.modal) {
      push("lucky-wheel/trivial", `Balance target ${target.value} is already met by the ${data.modal} starting coins.`);
    }
  } else if (target.type === "collect") {
    if (!Number.isInteger(target.count) || target.count < 1 || target.count > COLLECT_KEYS.length) {
      push("lucky-wheel/target", `Collect target ${String(target.count)} must be 1-${COLLECT_KEYS.length}.`);
    }
  } else if (target.type !== "all" && target.type !== "jackpot") {
    push("lucky-wheel/target-type", "Unknown target type.");
  }
  return problems;
}

const validator: LevelValidator<LuckyWheelLevelData> = {
  validate: (level) => levelProblems(level.data),
  // Every level ships a scripted spin order; replaying it proves the target is
  // reachable inside the spin budget without any luck.
  isSolvable: (level) => simulateLevel(level.data).met,
};

describe("lucky-wheel campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(luckyWheelCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(luckyWheelCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(luckyWheelCampaign.levels[0]?.id).toBe("lucky-wheel-001");
    expect(LEGACY_LEVELS[0]).toMatchObject({
      name: "First Spin",
      modal: 120,
      spinCost: 10,
      maxSpins: 10,
      seed: 1101,
    });
    expect(LEGACY_LEVELS[49]).toMatchObject({ name: "Halfway Jackpot", target: { type: "jackpot" }, seed: 1410 });
    expect(luckyWheelCampaign.levels[99]?.id).toBe("lucky-wheel-100");
    expect(LEGACY_LEVELS[99]).toMatchObject({ name: "Grand Finale", target: { type: "all" }, seed: 1810 });
    for (const level of luckyWheelCampaign.levels) {
      expect(level.data.script.length).toBeLessThanOrEqual(level.data.maxSpins);
      expect(level.data.script.length).toBeGreaterThan(0);
    }
  });

  it("clears every static level with its script", () => {
    for (const level of luckyWheelCampaign.levels) {
      const simulation = simulateLevel(level.data);
      expect(simulation.met, level.id).toBe(true);
      expect(simulation.spins, level.id).toBeLessThanOrEqual(level.data.maxSpins);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = luckyWheelCampaign.generate(index);
      const second = luckyWheelCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`lucky-wheel-${index}`);
      expect(levelConfig(index)).toEqual({ ...first.data, num: index, endless: true });
      expect(simulateLevel(first.data).met, `endless ${index}`).toBe(true);
    }
  });
});
