import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type DominoAi, type DominoMode, SET_SIZE, dealRound } from "./logic";
import {
  CAMPAIGN_LEVELS,
  type DominoLevel,
  dominoCampaign,
  levelConfig,
  playoutForLevel,
} from "./levels";

const MODES: readonly DominoMode[] = ["draw", "block", "fives"];
const AIS: readonly DominoAi[] = ["easy", "normal", "hard"];
const MAX_HAND_PIPS = 84;

function levelProblems(level: DominoLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("domino/name", "Level name is empty.");
  if (!MODES.includes(level.mode)) push("domino/mode", `Unknown mode "${String(level.mode)}".`);
  if (!AIS.includes(level.ai)) push("domino/ai", `Unknown AI "${String(level.ai)}".`);
  if (!Number.isInteger(level.seed) || level.seed <= 0) {
    push("domino/seed", `Seed must be a positive integer, got ${String(level.seed)}.`);
  }
  if (level.turn !== 0 && level.turn !== 1) {
    push("domino/turn", `Turn must be seat 0 or 1, got ${String(level.turn)}.`);
  }
  if (level.objective.type === "win_margin") {
    const margin = level.objective.margin;
    if (!Number.isInteger(margin) || margin < 1 || margin > MAX_HAND_PIPS) {
      push("domino/margin", `Win margin must be 1-${MAX_HAND_PIPS}, got ${String(margin)}.`);
    }
  }
  if (level.objective.type === "score_round") {
    const points = level.objective.points;
    if (!Number.isInteger(points) || points <= 0 || points % 5 !== 0) {
      push("domino/points", `Score target must be a positive multiple of 5, got ${String(points)}.`);
    }
    if (level.mode !== "fives") push("domino/points-mode", "score_round only works in All Fives.");
  }

  const dealt = dealRound(level.mode, { seed: level.seed, turn: level.turn, ai: level.ai });
  const tiles = [...dealt.hands[0], ...dealt.hands[1], ...dealt.boneyard];
  if (tiles.length !== SET_SIZE) {
    push("domino/deal-size", `Seed dealt ${tiles.length} tiles, expected ${SET_SIZE}.`);
  } else if (new Set(tiles.map((tile) => `${tile.a}-${tile.b}`)).size !== SET_SIZE) {
    push("domino/deal-duplicate", "Seed dealt duplicate tiles.");
  }
  return problems;
}

const validator: LevelValidator<DominoLevel> = {
  validate: (level) => levelProblems(level.data),
  // A best-vs-best playout proves the seeded deal is legal and terminates.
  // Objective balance against the bot is tuning, not an exact search.
  isSolvable: (level) => {
    const playout = playoutForLevel(level.data);
    return (
      playout.over &&
      playout.plies > 0 &&
      playout.remaining[0] + playout.remaining[1] <= 14
    );
  },
};

describe("domino campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(dominoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(dominoCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(dominoCampaign.levels[0]?.id).toBe("domino-001");
    expect(dominoCampaign.levels[0]?.data).toMatchObject({
      name: "First Draw",
      mode: "draw",
      ai: "easy",
      seed: 1001,
      turn: 0,
      objective: { type: "win" },
    });
    expect(dominoCampaign.levels[49]?.data).toMatchObject({
      name: "Score 30",
      mode: "fives",
      objective: { type: "score_round", points: 30 },
    });
    expect(dominoCampaign.levels[99]?.id).toBe("domino-100");
    expect(dominoCampaign.levels[99]?.data).toMatchObject({
      name: "Grand Domino",
      mode: "draw",
      ai: "hard",
      seed: 12550,
      objective: { type: "win_margin", margin: 15 },
    });
    for (const level of dominoCampaign.levels) {
      expect(level.data.endless, level.id).toBeUndefined();
    }
  });

  it("plays every static level to a legal terminal position", () => {
    for (const level of dominoCampaign.levels) {
      const playout = playoutForLevel(level.data);
      expect(playout.over, level.id).toBe(true);
      expect(playout.plies, level.id).toBeLessThan(400);
    }
  });

  it("matches the legacy endless generator", () => {
    expect(dominoCampaign.generate(101).data).toMatchObject({
      name: "Endless 101",
      mode: "draw",
      ai: "hard",
      seed: 29797,
      turn: 0,
      objective: { type: "win" },
    });
    expect(dominoCampaign.generate(102).data).toMatchObject({
      mode: "block",
      ai: "normal",
      turn: 1,
      objective: { type: "win" },
    });
    expect(dominoCampaign.generate(103).data).toMatchObject({
      mode: "fives",
      ai: "hard",
      turn: 0,
      objective: { type: "win" },
    });
    expect(dominoCampaign.generate(104).data).toMatchObject({
      mode: "draw",
      ai: "normal",
      turn: 1,
      objective: { type: "win_margin", margin: 6 },
    });
    // Step 5: All Fives + score objective (step % 4 === 1).
    expect(dominoCampaign.generate(106).data).toMatchObject({
      mode: "fives",
      ai: "hard",
      turn: 1,
      objective: { type: "score_round", points: 25 },
    });
    expect(dominoCampaign.generate(118).data.objective).toEqual({ type: "score_round", points: 45 });
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = dominoCampaign.generate(index);
      const second = dominoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`domino-${index}`);
      expect(first.data.endless).toBe(true);
      expect(playoutForLevel(first.data).over, first.id).toBe(true);
      expect(levelConfig(index)).toEqual(first.data);
    }
  });
});
