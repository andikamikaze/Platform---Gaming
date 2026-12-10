import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  MIN_BET,
  SHOE_DECKS,
  cardKey,
  makeDeck,
  playOutLevel,
  shoeFor,
  type BlackjackLevel,
  type BlackjackLevelData,
} from "./logic";
import {
  BLACKJACK_LEVELS,
  CAMPAIGN_LEVELS,
  blackjackCampaign,
  levelConfig,
} from "./levels";

function levelProblems(data: BlackjackLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(data.startBank) || data.startBank < MIN_BET) {
    push("blackjack/bank", `Start bank ${data.startBank} must be at least ${MIN_BET}.`);
  }
  if (!Number.isInteger(data.target) || data.target <= data.startBank) {
    push("blackjack/target", `Target ${data.target} must be above the start bank ${data.startBank}.`);
  }
  if (!Number.isInteger(data.maxRounds) || data.maxRounds < 1) {
    push("blackjack/rounds", `Round limit ${data.maxRounds} must be a positive integer.`);
  }
  if (!Number.isInteger(data.seed) || data.seed <= 0 || data.seed > 0xffffffff) {
    push("blackjack/seed", `Seed must be a positive uint32, got ${String(data.seed)}.`);
  }
  // Fairness ceiling: no hand can win more than double the stake, so a target
  // that needs more than doubling the bank every round is impossible.
  const ceiling = data.startBank + Math.max(1, data.maxRounds) * data.startBank * 2;
  if (data.target > ceiling) {
    push("blackjack/unreachable", `Target ${data.target} exceeds the ${ceiling} ceiling for this bankroll.`);
  }

  const shoe = shoeFor(data.seed);
  if (shoe.length !== SHOE_DECKS * 52) {
    push("blackjack/shoe-size", `Seed ${data.seed} built ${shoe.length} cards, expected ${SHOE_DECKS * 52}.`);
  } else {
    const counts = new Map<string, number>();
    for (const card of shoe) counts.set(cardKey(card), (counts.get(cardKey(card)) ?? 0) + 1);
    const expected = new Set(makeDeck().map(cardKey));
    if (counts.size !== expected.size || [...expected].some((key) => counts.get(key) !== SHOE_DECKS)) {
      push("blackjack/shoe-deck", `Seed ${data.seed} did not build ${SHOE_DECKS} complete decks.`);
    }
  }
  return problems;
}

function toPlayable(data: BlackjackLevelData, index: number): BlackjackLevel {
  return { num: index, ...data, endless: index > CAMPAIGN_LEVELS };
}

const validator: LevelValidator<BlackjackLevelData> = {
  validate: (level) => levelProblems(level.data),
  // A deterministic basic-strategy playout proves the seeded shoe is legal
  // and the level runs to a terminal state. Reaching the target is luck plus
  // bet sizing, not an exact search (same stance as poker/uno).
  isSolvable: (level) => {
    const playout = playOutLevel(toPlayable(level.data, level.index));
    return playout.over && playout.rounds <= level.data.maxRounds && playout.finalBank >= 0;
  },
};

describe("blackjack campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(blackjackCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(blackjackCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(BLACKJACK_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(blackjackCampaign.levels[0]?.id).toBe("blackjack-001");
    expect(BLACKJACK_LEVELS[0]).toEqual({ startBank: 200, target: 222, maxRounds: 12, seed: 7137 });
    expect(blackjackCampaign.levels[49]?.data).toEqual({
      startBank: 160,
      target: 275,
      maxRounds: 9,
      seed: 13850,
    });
    expect(blackjackCampaign.levels[99]?.id).toBe("blackjack-100");
    expect(BLACKJACK_LEVELS[99]).toEqual({ startBank: 140, target: 380, maxRounds: 7, seed: 20700 });
    for (const level of blackjackCampaign.levels) {
      expect(level.data.startBank).toBeGreaterThanOrEqual(MIN_BET);
      expect(level.data.target).toBeGreaterThan(level.data.startBank);
    }
  });

  it("plays every static level to a legal terminal position", () => {
    for (const level of blackjackCampaign.levels) {
      const playout = playOutLevel(toPlayable(level.data, level.index));
      expect(playout.over, level.id).toBe(true);
      expect(playout.rounds, level.id).toBeLessThanOrEqual(level.data.maxRounds);
      expect(playout.finalBank, level.id).toBeGreaterThanOrEqual(0);
    }
  });

  it("matches the legacy endless generator", () => {
    expect(blackjackCampaign.generate(101).data).toEqual({
      startBank: 160,
      target: 374,
      maxRounds: 8,
      seed: 67560,
    });
    expect(blackjackCampaign.generate(102).data).toEqual({
      startBank: 160,
      target: 379,
      maxRounds: 8,
      seed: 67762,
    });
    expect(blackjackCampaign.generate(113).data).toEqual({
      startBank: 155,
      target: 431,
      maxRounds: 8,
      seed: 69578,
    });
    expect(blackjackCampaign.generate(126).data).toEqual({
      startBank: 150,
      target: 497,
      maxRounds: 7,
      seed: 71798,
    });
  });

  it("keeps deep endless levels within a reachable bankroll band", () => {
    for (const index of [150, 500, 5000]) {
      const level = levelConfig(index);
      expect(level.target, String(index)).toBeGreaterThan(level.startBank);
      expect(level.target, String(index)).toBeLessThanOrEqual(
        level.startBank + level.maxRounds * level.startBank * 2,
      );
    }
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = blackjackCampaign.generate(index);
      const second = blackjackCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`blackjack-${index}`);
      expect(levelConfig(index)).toEqual({ num: index, ...first.data, endless: true });
      expect(playOutLevel(levelConfig(index)).over).toBe(true);
    }
  });
});
