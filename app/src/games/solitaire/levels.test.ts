import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type Deal, makeSolvableDeal, replaySolution } from "./logic";
import { type SolitaireLevelData, solitaireCampaign } from "./levels";

/* Deal generation is the expensive part; validate + isSolvable share it. */
const deals = new Map<number, Deal>();
function dealFor(seed: number): Deal {
  let deal = deals.get(seed);
  if (!deal) {
    deal = makeSolvableDeal(seed);
    deals.set(seed, deal);
  }
  return deal;
}

function cardCount(deal: Deal): number {
  return deal.cols.reduce((total, col) => total + col.length, 0) + deal.stock.length;
}

function levelProblems(data: SolitaireLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(data.seed) || data.seed < 1) push("solitaire/seed", `Invalid seed ${data.seed}.`);
  if (!data.name.trim()) push("solitaire/name", "Level name is empty.");

  const deal = dealFor(data.seed);
  if (deal.cols.length !== 7) push("solitaire/columns", `Expected 7 columns, got ${deal.cols.length}.`);
  if (cardCount(deal) !== 52) push("solitaire/cards", `Expected 52 cards, got ${cardCount(deal)}.`);
  if (!deal.solution) push("solitaire/no-solution", "Generator produced no guaranteed solution.");
  return problems;
}

const validator: LevelValidator<SolitaireLevelData> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => {
    const deal = dealFor(level.data.seed);
    return replaySolution(deal, deal.solution);
  },
  // No countSolutions: a Klondike deal has many winning lines by nature.
};

describe("solitaire campaign", () => {
  it("validates 100 legacy deals plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(solitaireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(solitaireCampaign.levels).toHaveLength(100);
    expect(solitaireCampaign.levels[0]?.id).toBe("solitaire-001");
    expect(solitaireCampaign.levels[0]?.data.seed).toBe(1);
    expect(solitaireCampaign.levels[99]?.id).toBe("solitaire-100");
    expect(solitaireCampaign.levels[99]?.data.seed).toBe(100);
    for (const [position, level] of solitaireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.seed, level.id).toBe(position + 1);
      expect(level.data.objective.type, level.id).toBe("solve");
    }
  });

  it("verifies every static deal is winnable", () => {
    for (const level of solitaireCampaign.levels) {
      const deal = dealFor(level.data.seed);
      expect(deal.solution, level.id).not.toBeNull();
      expect(replaySolution(deal, deal.solution), level.id).toBe(true);
      expect(cardCount(deal), level.id).toBe(52);
    }
  }, 120_000);

  it("generates deterministic, winnable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = solitaireCampaign.generate(index);
      const second = solitaireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`solitaire-${index}`);
      expect(first.data.endless).toBe(true);
      const deal = dealFor(first.data.seed);
      expect(deal.solution, first.id).not.toBeNull();
      expect(replaySolution(deal, deal.solution), first.id).toBe(true);
    }
  }, 120_000);
});
