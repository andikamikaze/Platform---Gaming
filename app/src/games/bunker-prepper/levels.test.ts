import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { EVENT_KINDS, RES, type BunkerLevelData, isLevelSolvable } from "./logic";
import { BUNKER_LEVELS, bunkerPrepperCampaign } from "./levels";

function levelProblems(level: BunkerLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("bunker/name", "Level name is empty.");
  if (!Number.isInteger(level.days) || level.days < 1 || level.days > 30) {
    push("bunker/days", `Days ${level.days} must be an integer between 1 and 30.`);
  }
  if (!Number.isInteger(level.dig) || level.dig < 1 || level.dig > 20) {
    push("bunker/dig", `Dig target ${level.dig} must be an integer between 1 and 20.`);
  }
  for (const resource of RES) {
    const target = level.targets[resource];
    if (!Number.isInteger(target) || target < 1 || target > 40) {
      push("bunker/target", `${resource} target ${target} must be 1-40.`);
    }
    const stock = level.startInv[resource];
    if (!Number.isInteger(stock) || stock < 0 || stock > 20) {
      push("bunker/start-inv", `${resource} starting stock ${stock} must be 0-20.`);
    }
  }
  const { hunger, energy, health } = level.start;
  if (!Number.isFinite(hunger) || hunger < 0 || hunger > 100) push("bunker/hunger", "Hunger must be 0-100.");
  if (!Number.isFinite(energy) || energy < 1 || energy > 100) push("bunker/energy", "Energy must be 1-100.");
  if (!Number.isFinite(health) || health < 1 || health > 100) push("bunker/health", "Health must be 1-100.");
  if (!Number.isFinite(level.nodeMul) || level.nodeMul < 0.5 || level.nodeMul > 2) {
    push("bunker/node-mul", `nodeMul ${level.nodeMul} must be 0.5-2.`);
  }
  if (!Array.isArray(level.events) || level.events.length < 1 || level.events.length > level.days) {
    push("bunker/events", "Event script must have 1..days entries.");
  } else {
    for (const event of level.events) {
      if (!EVENT_KINDS.includes(event)) push("bunker/event-kind", `Unknown event "${event}".`);
    }
  }
  if (!Number.isInteger(level.seed)) push("bunker/seed", `Seed ${level.seed} must be an integer.`);
  return problems;
}

const validator: LevelValidator<BunkerLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data, level.index, level.index * 7919 + 13),
};

describe("bunker-prepper campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(bunkerPrepperCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(bunkerPrepperCampaign.levels).toHaveLength(BUNKER_LEVELS);
    expect(bunkerPrepperCampaign.levels[0]?.id).toBe("bunker-prepper-001");
    expect(bunkerPrepperCampaign.levels[0]?.data.name).toBe("First Shovel");
    expect(bunkerPrepperCampaign.levels[0]?.data.days).toBe(9);
    expect(bunkerPrepperCampaign.levels[99]?.id).toBe("bunker-prepper-100");
    expect(bunkerPrepperCampaign.levels[99]?.data.name).toBe("The Final Shelter");
    expect(bunkerPrepperCampaign.levels[99]?.data.targets.food).toBe(20);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = bunkerPrepperCampaign.generate(index);
      const second = bunkerPrepperCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`bunker-prepper-${index}`);
      expect(first.data.days).toBeGreaterThanOrEqual(6);
      expect(first.data.days).toBeLessThanOrEqual(7);
      expect(first.data.events.length).toBe(first.data.days);
    }
  });

  it("reports malformed level data", () => {
    const broken: BunkerLevelData = {
      name: " ",
      days: 0,
      dig: 0,
      targets: { food: 0, wood: 0, metal: 0, stone: 0 },
      startInv: { food: -1, wood: 0, metal: 0, stone: 0 },
      start: { hunger: 101, energy: 0, health: 0 },
      nodeMul: 9,
      events: [],
      seed: 1.5,
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
