import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { deckSteps, reachable } from "./logic";
import {
  CAMPAIGN_LEVELS,
  type SorryLevelData,
  levelConfig,
  levelLabel,
  sorryCampaign,
} from "./levels";

function levelProblems(level: SorryLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("sorry/name", "Level name is empty.");
  if (!level.scenario.trim()) push("sorry/scenario", "Level scenario is empty.");
  if (level.objective !== "race_home") push("sorry/objective", `Unknown objective "${String(level.objective)}".`);
  if (!Number.isInteger(level.seed) || level.seed < 1) push("sorry/seed", "Seed must be a positive integer.");

  if (level.starts.length !== 2) push("sorry/starts", `Expected 2 seats, got ${level.starts.length}.`);
  level.starts.forEach((pawns, seat) => {
    if (pawns.length !== 3) push("sorry/starts", `Seat ${seat} needs 3 pawns, got ${pawns.length}.`);
    for (const progress of pawns) {
      if (!Number.isInteger(progress) || progress < -1 || progress > 41) {
        push("sorry/pawn", `Seat ${seat} start out of range: ${String(progress)}.`);
      }
    }
  });

  if (level.deck.length === 0) push("sorry/deck", "Deck is empty.");
  for (const card of level.deck as readonly { t: string; v?: number }[]) {
    if (card.t === "n") {
      if (!Number.isInteger(card.v) || (card.v ?? 0) < 1 || (card.v ?? 0) > 4) push("sorry/card", `Bad number card: ${String(card.v)}.`);
    } else if (card.t !== "swipe" && card.t !== "sorry" && card.t !== "split") {
      push("sorry/card", `Unknown card type: ${String(card.t)}.`);
    }
  }
  if (deckSteps(level.deck).length === 0) push("sorry/deck-steps", "Deck cannot move a pawn.");

  if (level.first !== 0 && level.first !== 1) push("sorry/first", "First seat must be 0 or 1.");
  if (!(level.ai.skill >= 0 && level.ai.skill <= 1)) push("sorry/ai-skill", "AI skill must be 0-1.");
  if (!(level.ai.jitter >= 0) || !Number.isFinite(level.ai.jitter)) push("sorry/ai-jitter", "AI jitter must be >= 0.");
  return problems;
}

const validator: LevelValidator<SorryLevelData> = {
  validate: (level) => levelProblems(level.data),
  // Every pawn must be able to reach HOME with the step values the deck offers.
  isSolvable: (level) => {
    const steps = deckSteps(level.data.deck);
    return level.data.starts.every((pawns) => pawns.every((progress) => reachable(progress, steps)));
  },
  // Race boards have no unique solution to count.
};

describe("sorry campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(sorryCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(sorryCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(sorryCampaign.levels[0]?.id).toBe("sorry-001");
    expect(sorryCampaign.levels[0]?.data.name).toBe("Opening Bell");
    expect(sorryCampaign.levels[0]?.data.deck).toHaveLength(11);
    expect(sorryCampaign.levels[0]?.data.first).toBe(0);
    expect(sorryCampaign.levels[44]?.data.starts).toEqual([
      [34, 22, 10],
      [32, 20, 8],
    ]);
    expect(sorryCampaign.levels[99]?.id).toBe("sorry-100");
    expect(sorryCampaign.levels[99]?.data.name).toBe("Endgame");
    expect(sorryCampaign.levels[99]?.data.ai).toEqual({ skill: 0.96, jitter: 0.3 });
    expect(sorryCampaign.levels[99]?.data.deck).toHaveLength(14);
  });

  it("keeps every static level solvable and populated", () => {
    for (const level of sorryCampaign.levels) {
      expect(level.data.deck.length, level.id).toBeGreaterThan(0);
      expect(level.data.starts[0], level.id).toHaveLength(3);
      expect(level.data.starts[1], level.id).toHaveLength(3);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = sorryCampaign.generate(index);
      const second = sorryCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`sorry-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelConfig(index)).toEqual(first.data);
    }
  });

  it("ports the legacy endless generator", () => {
    // Expected values produced by generateEndlessLevel() in Gaming/sorry.js.
    expect(sorryCampaign.generate(101).data).toEqual({
      name: "Endless 1",
      scenario: "classic",
      starts: [
        [-1, -1, -1],
        [-1, -1, -1],
      ],
      deck: [
        { t: "n", v: 4 },
        { t: "sorry" },
        { t: "swipe" },
        { t: "n", v: 4 },
        { t: "n", v: 3 },
        { t: "n", v: 3 },
        { t: "split" },
        { t: "n", v: 3 },
        { t: "n", v: 3 },
        { t: "split" },
        { t: "swipe" },
        { t: "n", v: 2 },
        { t: "n", v: 1 },
        { t: "n", v: 2 },
        { t: "n", v: 4 },
        { t: "n", v: 1 },
        { t: "split" },
        { t: "n", v: 2 },
      ],
      first: 0,
      ai: { skill: 0.72, jitter: 1.2 },
      objective: "race_home",
      seed: 1810039509,
      endless: true,
    });
    expect(sorryCampaign.generate(150).data.ai).toEqual({
      skill: 0.885375,
      jitter: 0.5874999999999999,
    });
    expect(sorryCampaign.generate(500).data.starts).toEqual([
      [9, 19, -1],
      [9, 19, -1],
    ]);
  });

  it("labels campaign and endless levels", () => {
    expect(levelLabel(1)).toBe("1/100");
    expect(levelLabel(100)).toBe("100/100");
    expect(levelLabel(101)).toBe("101+");
  });
});
