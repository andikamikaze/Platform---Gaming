import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  WHEEL_ORDER,
  isFairLevel,
  playOutLevel,
  type RouletteLevelData,
} from "./logic";
import {
  CAMPAIGN_LEVELS,
  ROULETTE_LEVELS,
  levelConfig,
  rouletteCampaign,
} from "./levels";

function levelProblems(data: RouletteLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(data.start) || data.start <= 0) {
    push("roulette/start", `Start bankroll ${data.start} must be a positive integer.`);
  }
  if (!Number.isInteger(data.target) || data.target <= data.start) {
    push("roulette/target", `Target ${data.target} must be above the start bankroll ${data.start}.`);
  }
  if (data.target > data.start * 3) {
    push("roulette/target-ceiling", `Target ${data.target} exceeds 3x the bankroll ${data.start}.`);
  }
  if (!Number.isInteger(data.limit) || data.limit < 1) {
    push("roulette/limit", `Spin limit ${data.limit} must be a positive integer.`);
  }
  if (!Number.isInteger(data.minBet) || data.minBet <= 0 || data.minBet > data.start / 10) {
    push("roulette/min-bet", `Minimum bet ${data.minBet} must be positive and at most 10% of ${data.start}.`);
  }
  if (!data.chips.includes(data.minBet)) {
    push("roulette/min-bet-chip", `Chip set ${data.chips.join(",")} does not include the minimum bet ${data.minBet}.`);
  }
  if (data.chips.length === 0) {
    push("roulette/chips", "Chip set is empty.");
  }
  data.chips.forEach((chip, index) => {
    if (!Number.isInteger(chip) || chip <= 0) {
      push("roulette/chip", `Chip ${chip} must be a positive integer.`);
    }
    const previous = data.chips[index - 1];
    if (previous !== undefined && chip <= previous) {
      push("roulette/chip-order", `Chips must be strictly ascending, got ${previous} then ${chip}.`);
    }
  });
  if (!Number.isInteger(data.seed) || data.seed <= 0 || data.seed > 0xffffffff) {
    push("roulette/seed", `Seed must be a positive uint32, got ${String(data.seed)}.`);
  }
  if (WHEEL_ORDER.length !== 37 || new Set(WHEEL_ORDER).size !== 37) {
    push("roulette/wheel", "The wheel must contain each pocket 0-36 exactly once.");
  }
  if (!isFairLevel(data)) {
    push("roulette/unfair", `Level ${data.seed} breaks the legacy fairness contract.`);
  }
  return problems;
}

const validator: LevelValidator<RouletteLevelData> = {
  validate: (level) => levelProblems(level.data),
  // The legacy generator guarantees fairness analytically; the playout also
  // proves the seeded table runs legally to a terminal state.
  isSolvable: (level) => {
    const playable = {
      num: level.index,
      ...level.data,
      endless: level.index > CAMPAIGN_LEVELS,
    };
    return isFairLevel(level.data) && playOutLevel(playable).over;
  },
};

describe("roulette campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(rouletteCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(rouletteCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(ROULETTE_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(rouletteCampaign.levels[0]?.id).toBe("roulette-001");
    expect(ROULETTE_LEVELS[0]).toEqual({
      start: 200,
      target: 300,
      limit: 14,
      minBet: 5,
      chips: [5, 10, 25],
      seed: 1001,
    });
    expect(ROULETTE_LEVELS[49]).toEqual({
      start: 250,
      target: 625,
      limit: 9,
      minBet: 5,
      chips: [5, 10, 25, 50],
      seed: 1050,
    });
    expect(rouletteCampaign.levels[99]?.id).toBe("roulette-100");
    expect(ROULETTE_LEVELS[99]).toEqual({
      start: 250,
      target: 750,
      limit: 7,
      minBet: 25,
      chips: [25, 50, 100],
      seed: 1100,
    });
  });

  it("matches the legacy endless generator", () => {
    expect(rouletteCampaign.generate(101).data).toEqual({
      start: 250,
      target: 625,
      limit: 14,
      minBet: 5,
      chips: [5, 10, 25],
      seed: 1810048144,
    });
    expect(rouletteCampaign.generate(102).data).toEqual({
      start: 300,
      target: 600,
      limit: 12,
      minBet: 5,
      chips: [5, 10, 25, 50, 100],
      seed: 169499168,
    });
    expect(rouletteCampaign.generate(150).data).toEqual({
      start: 200,
      target: 600,
      limit: 14,
      minBet: 5,
      chips: [5, 10, 25],
      seed: 3028383072,
    });
  });

  it("keeps every static and endless level fair", () => {
    for (const data of ROULETTE_LEVELS) {
      expect(isFairLevel(data), `level seed ${data.seed}`).toBe(true);
    }
    for (const index of [101, 102, 105, 150, 500, 5000]) {
      expect(isFairLevel(levelConfig(index)), `endless ${index}`).toBe(true);
    }
  });

  it("plays every static level to a legal terminal position", () => {
    for (const level of rouletteCampaign.levels) {
      const playout = playOutLevel({ num: level.index, ...level.data, endless: false });
      expect(playout.over, level.id).toBe(true);
      expect(playout.spins, level.id).toBeLessThanOrEqual(level.data.limit);
      expect(playout.finalBank, level.id).toBeGreaterThanOrEqual(0);
    }
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = rouletteCampaign.generate(index);
      const second = rouletteCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`roulette-${index}`);
      expect(levelConfig(index)).toEqual({ num: index, ...first.data, endless: true });
      expect(playOutLevel(levelConfig(index)).over).toBe(true);
    }
  });
});
