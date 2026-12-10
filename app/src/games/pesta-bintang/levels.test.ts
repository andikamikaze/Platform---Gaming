import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { BOARD, MINIGAMES, type PestaLevelData } from "./logic";
import { CAMPAIGN_LEVELS, LEVEL_NAMES, levelConfig, pestaBintangCampaign } from "./levels";
import { playOutLevel } from "./session";

function levelProblems(level: PestaLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("pesta/name", "Level name is empty.");
  if (!Number.isInteger(level.turns) || level.turns < 5 || level.turns > 60) {
    push("pesta/turns", `Turns must be 5-60, got ${String(level.turns)}.`);
  }
  if (!Number.isInteger(level.players) || level.players < 2 || level.players > 4) {
    push("pesta/players", `Players must be 2-4, got ${String(level.players)}.`);
  }
  if (!Number.isFinite(level.startCoins) || level.startCoins < 0 || level.startCoins > 200) {
    push("pesta/start-coins", `Start coins out of range: ${String(level.startCoins)}.`);
  }
  if (!Number.isFinite(level.starPrice) || level.starPrice < 1) {
    push("pesta/star-price", "Star price must be at least 1.");
  }
  const target = level.target;
  if (!Number.isFinite(target.stars) || target.stars < 0) push("pesta/target-stars", "Target stars must be >= 0.");
  if (!Number.isFinite(target.coins) || target.coins < 0) push("pesta/target-coins", "Target coins must be >= 0.");
  if (!Number.isInteger(target.rank) || target.rank < 1 || target.rank > 4) {
    push("pesta/target-rank", `Target rank must be 1-4, got ${String(target.rank)}.`);
  }
  if (!Number.isFinite(level.ai.skill) || level.ai.skill < 0 || level.ai.skill > 1) {
    push("pesta/ai-skill", `AI skill must be 0-1, got ${String(level.ai.skill)}.`);
  }
  if (!Number.isFinite(level.ai.handicapCoins) || level.ai.handicapCoins < 0) {
    push("pesta/ai-handicap", "AI handicap must be >= 0.");
  }
  if (!level.minigamePool.length) push("pesta/pool", "Minigame pool is empty.");
  if (new Set(level.minigamePool).size !== level.minigamePool.length) {
    push("pesta/pool-duplicate", "Minigame pool has duplicates.");
  }
  for (const id of level.minigamePool) {
    if (!MINIGAMES.some((game) => game.id === id)) push("pesta/pool-unknown", `Unknown minigame "${String(id)}".`);
  }
  if (!Number.isFinite(level.bonusCoins.first) || level.bonusCoins.first < 0) {
    push("pesta/bonus-first", "First-place bonus must be >= 0.");
  }
  if (!Number.isFinite(level.bonusCoins.second) || level.bonusCoins.second < 0) {
    push("pesta/bonus-second", "Second-place bonus must be >= 0.");
  }
  if (
    !Number.isInteger(level.board.startStar) ||
    level.board.startStar < 0 ||
    level.board.startStar >= BOARD.length
  ) {
    push("pesta/start-star", `Star start must be a board index, got ${String(level.board.startStar)}.`);
  }
  return problems;
}

const validator: LevelValidator<PestaLevelData> = {
  validate: (level) => levelProblems(level.data),
  // A seeded all-CPU playout proves the scenario starts, runs its minigames
  // and reaches a final result inside the time budget.
  isSolvable: (level) => playOutLevel(level.index, 0x1d0d).finished,
};

describe("pesta-bintang campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(pestaBintangCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(pestaBintangCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    // The legacy table carries five extra names past the 100 predefined levels.
    expect(LEVEL_NAMES.length).toBeGreaterThanOrEqual(CAMPAIGN_LEVELS);
    expect(pestaBintangCampaign.levels[0]?.id).toBe("pesta-bintang-001");
    expect(pestaBintangCampaign.levels[0]?.data.name).toBe("Pemanasan Pesta");
    expect(pestaBintangCampaign.levels[0]?.data.players).toBe(2);
    expect(pestaBintangCampaign.levels[0]?.data.turns).toBe(10);
    expect(pestaBintangCampaign.levels[24]?.data.target.stars).toBe(3);
    expect(pestaBintangCampaign.levels[24]?.data.turns).toBe(17);
    expect(pestaBintangCampaign.levels[99]?.id).toBe("pesta-bintang-100");
    // The legacy table has 105 names, so level 100 uses index 99.
    expect(pestaBintangCampaign.levels[99]?.data.name).toBe("Bintang Sembilan");
    expect(pestaBintangCampaign.levels[99]?.data.ai.skill).toBeCloseTo(0.92, 5);
    expect(pestaBintangCampaign.levels[99]?.data.target).toEqual({ stars: 7, coins: 50, rank: 1 });
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = pestaBintangCampaign.generate(index);
      const second = pestaBintangCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`pesta-bintang-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.minigamePool.length).toBeGreaterThanOrEqual(6);
      expect(first.data.minigamePool).toContain("coin-catch");
      expect(first.data.minigamePool).toContain("button-dash");
      expect(levelConfig(index)).toEqual(first.data);
    }
  });

  it("plays level 1 to completion headlessly", () => {
    const playout = playOutLevel(1, 0x1d0d);
    expect(playout.finished).toBe(true);
    expect(playout.ranking).toHaveLength(2);
    expect(playout.winner).not.toBeNull();
    expect(playout.campaign).not.toBeNull();
  });

  it("plays a late endless level to completion headlessly", () => {
    const playout = playOutLevel(101, 0x2b2b);
    expect(playout.finished).toBe(true);
    expect(playout.ranking).toHaveLength(4);
  });
});
