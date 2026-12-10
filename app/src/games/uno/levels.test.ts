import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type UnoCard, canPlay, cardKey, colorOf, generateDeal, makeDeck, playOutRound } from "./logic";
import { type UnoLevel, unoCampaign } from "./levels";

function levelProblems(level: UnoLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("uno/name", "Level name is empty.");
  if (!Number.isInteger(level.players) || level.players < 2 || level.players > 4) {
    push("uno/players", `Table size must be 2-4, got ${String(level.players)}.`);
  }
  if (!Number.isInteger(level.skill) || level.skill < 0 || level.skill > 2) {
    push("uno/skill", `Bot skill must be 0-2, got ${String(level.skill)}.`);
  }
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    push("uno/seed", `Seed must be a uint32, got ${String(level.seed)}.`);
  }

  const deal = generateDeal(level.seed, level.players);
  const cards: UnoCard[] = [...deal.hands.flat(), deal.first, ...deal.deck];
  if (cards.length !== 108) {
    push("uno/deal-size", `Seed dealt ${cards.length} cards, expected 108.`);
  } else {
    const actual = cards.map(cardKey).sort().join(";");
    const expected = makeDeck().map(cardKey).sort().join(";");
    if (actual !== expected) push("uno/deal-deck", "Seed deal is not a full standard Uno deck.");
  }
  if (deal.hands.some((hand) => hand.length !== 7)) {
    push("uno/deal-hand", "Every player must be dealt 7 cards.");
  }
  if (deal.first.kind !== "num") push("uno/deal-first", "The first discard must be a number card.");
  if (!Number.isInteger(deal.starter) || deal.starter < 0 || deal.starter >= level.players) {
    push("uno/deal-starter", `Starter must be a seat, got ${String(deal.starter)}.`);
  }
  return problems;
}

const validator: LevelValidator<UnoLevel> = {
  validate: (level) => levelProblems(level.data),
  // A deterministic all-bot playout proves the seeded deal is legal and
  // reaches a terminal position. Beating the bots is skill, not a search.
  isSolvable: (level) => {
    const playout = playOutRound(level.data);
    return playout.over && playout.steps > 0;
  },
};

describe("uno campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(unoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(unoCampaign.levels).toHaveLength(100);
    expect(unoCampaign.levels[0]?.id).toBe("uno-001");
    expect(unoCampaign.levels[0]?.data).toMatchObject({
      name: "First Shuffle",
      seed: 1015709,
      players: 2,
      skill: 0,
    });
    expect(unoCampaign.levels[99]?.id).toBe("uno-100");
    expect(unoCampaign.levels[99]?.data).toMatchObject({
      name: "Grand Finale",
      seed: 100028354,
      players: 4,
      skill: 2,
    });
    for (const level of unoCampaign.levels) {
      expect(level.data.endless, level.id).toBeUndefined();
    }
  });

  it("deals a playable opening on every static level", () => {
    for (const level of unoCampaign.levels) {
      const deal = generateDeal(level.data.seed, level.data.players);
      const counts = deal.hands.map(
        (hand) => hand.filter((entry) => canPlay(entry, deal.first, colorOf(deal.first))).length,
      );
      expect(counts[0], level.id).toBeGreaterThanOrEqual(2);
      for (const count of counts.slice(1)) expect(count, level.id).toBeGreaterThanOrEqual(1);
      const colors = new Set(
        (deal.hands[0] ?? []).filter((entry) => entry.color !== "wild").map((entry) => entry.color),
      );
      expect(colors.size, level.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("matches the legacy endless generator", () => {
    expect(unoCampaign.generate(101).data).toMatchObject({
      name: "Endless 101",
      players: 4,
      skill: 2,
      seed: 1829394571,
    });
    expect(unoCampaign.generate(102).data.seed).toBe(158178501);
    expect(unoCampaign.generate(107).data).toMatchObject({ players: 3, seed: 778478623 });
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = unoCampaign.generate(index);
      const second = unoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`uno-${index}`);
      expect(first.data.endless).toBe(true);
      const playout = playOutRound(first.data);
      expect(playout.over, first.id).toBe(true);
    }
  });
});
