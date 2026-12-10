import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { createSeededRandom, deckIsComplete, levelPairs, makeDeck } from "./logic";
import { type PairsMemoryLevel, generateLevel, pairsMemoryCampaign } from "./levels";

function deckFor(level: { data: PairsMemoryLevel }): number[] | null {
  const { cols, rows, seed } = level.data;
  const cells = cols * rows;
  if (cells < 4 || cells % 2 !== 0) return null;
  return makeDeck(levelPairs(cols, rows), createSeededRandom(seed));
}

const validator = createPuzzleValidator<PairsMemoryLevel>({
  solve: (level) => {
    const deck = deckFor(level);
    return deck !== null && deckIsComplete(deck);
  },
  // Every shape appears exactly twice, so there is exactly one way to pair them.
  countSolutions: (level) => {
    const deck = deckFor(level);
    return deck !== null && deckIsComplete(deck) ? 1 : 0;
  },
});

describe("pairs-memory campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(pairsMemoryCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level tables intact", () => {
    expect(pairsMemoryCampaign.levels).toHaveLength(100);
    for (const level of pairsMemoryCampaign.levels) {
      expect(level.data.limits?.moves, level.id).toBe(level.data.moves);
      expect(level.data.limits?.timeSeconds, level.id).toBe(level.data.time);
      expect((level.data.cols * level.data.rows) % 2, level.id).toBe(0);
      expect(level.data.objective.type, level.id).toBe("clear");
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150]) {
      const first = pairsMemoryCampaign.generate(index);
      const second = pairsMemoryCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`pairs-memory-${index}`);
      expect(deckIsComplete(makeDeck(levelPairs(first.data.cols, first.data.rows), createSeededRandom(first.data.seed)))).toBe(true);
    }
  });

  it("escalates the endless generator without breaking its budgets", () => {
    const early = generateLevel(101);
    const late = generateLevel(900);
    expect(early.moves).toBeGreaterThanOrEqual(levelPairs(early.cols, early.rows) + 8);
    expect(late.moves).toBeGreaterThanOrEqual(levelPairs(late.cols, late.rows) + 8);
    expect(late.time).toBeGreaterThanOrEqual(35);
    expect(early.time).toBeGreaterThanOrEqual(35);
  });
});
