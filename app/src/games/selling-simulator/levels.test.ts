import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, type SellingLevelData, type Weather } from "./logic";
import { SELLING_LEVELS, sellingSimulatorCampaign } from "./levels";

const WEATHERS: readonly Weather[] = ["Cerah", "Berawan", "Hujan"];
const EVENT_TYPES = ["big", "blackout", "rain", "thief", "shower"];

function levelProblems(level: SellingLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("selling/name", "Level name is empty.");
  if (!Number.isFinite(level.target.profit) || level.target.profit <= 0) {
    push("selling/target-profit", `Profit target ${level.target.profit} must be positive.`);
  }
  if (!Number.isInteger(level.target.served) || level.target.served < 0) {
    push("selling/target-served", `Served target ${level.target.served} must be a non-negative integer.`);
  }
  const { open, close } = level.time;
  if (!Number.isFinite(open) || !Number.isFinite(close) || open < 0 || close > 24 * 60 || open >= close) {
    push("selling/window", `Opening window ${open}-${close} must sit inside one day and be non-empty.`);
  }
  if (!WEATHERS.includes(level.weather)) push("selling/weather", `Unknown weather "${level.weather}".`);
  for (const key of ["stockMul", "ingMul"] as const) {
    const value = level.start[key];
    if (!Number.isFinite(value) || value < 0.1 || value > 5) {
      push("selling/start-mul", `${key} ${value} must be 0.1-5.`);
    }
  }
  if (!Number.isFinite(level.start.money) || level.start.money < 0) push("selling/start-money", "Start money must be >= 0.");
  if (!Number.isFinite(level.start.rep) || level.start.rep < 0 || level.start.rep > 100) {
    push("selling/start-rep", "Start reputation must be 0-100.");
  }
  for (const key of ["spawnMul", "patienceMul", "priceMul"] as const) {
    const value = level.mod[key];
    if (!Number.isFinite(value) || value <= 0 || value > 3) push("selling/mod", `${key} ${value} must be > 0 and <= 3.`);
  }
  if (!Array.isArray(level.events)) {
    push("selling/events", "Event script must be an array.");
  } else {
    for (const event of level.events) {
      if (!Number.isFinite(event.atMin) || event.atMin < open || event.atMin > close) {
        push("selling/event-time", `Event at ${event.atMin} is outside the opening window.`);
      }
      if (!EVENT_TYPES.includes(event.type)) push("selling/event-type", `Unknown event type "${event.type}".`);
    }
  }
  return problems;
}

const validator: LevelValidator<SellingLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("selling-simulator campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(sellingSimulatorCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(SELLING_LEVELS).toBe(100);
    expect(sellingSimulatorCampaign.levels).toHaveLength(SELLING_LEVELS);
    expect(sellingSimulatorCampaign.levels[0]?.id).toBe("selling-simulator-001");
    expect(sellingSimulatorCampaign.levels[0]?.data.name).toBe("Warung Pertama");
    expect(sellingSimulatorCampaign.levels[0]?.data.target).toEqual({ profit: 120000, served: 2 });
    expect(sellingSimulatorCampaign.levels[0]?.data.start.money).toBe(300000);
    expect(sellingSimulatorCampaign.levels[99]?.id).toBe("selling-simulator-100");
    expect(sellingSimulatorCampaign.levels[99]?.data.name).toBe("Festival Sumber Rasa");
    expect(sellingSimulatorCampaign.levels[99]?.data.target).toEqual({ profit: 6000000, served: 75 });
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = sellingSimulatorCampaign.generate(index);
      const second = sellingSimulatorCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`selling-simulator-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.target.profit).toBeGreaterThan(6000000);
      expect(first.data.time.open).toBeGreaterThanOrEqual(300);
      expect(first.data.time.close).toBeLessThanOrEqual(1440);
      expect(first.data.events.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("reports malformed level data", () => {
    const broken: SellingLevelData = {
      name: " ",
      target: { profit: 0, served: -1 },
      time: { open: 900, close: 300 },
      weather: "Salju" as Weather,
      start: { money: -5, rep: 200, energy: 100, stockMul: 0, ingMul: 9 },
      mod: { spawnMul: 0, patienceMul: -1, priceMul: 9 },
      events: [{ atMin: 2000, type: "meteor" as SellingLevelData["events"][number]["type"] }],
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
