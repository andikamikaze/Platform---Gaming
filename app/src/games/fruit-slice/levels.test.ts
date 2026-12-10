import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { FRUIT_KINDS, FRUITS } from "./logic";
import { CAMPAIGN_LEVELS, type FruitSliceLevel, fruitSliceCampaign } from "./levels";

/** Structural checks plus a conservative "can this level reach its target" bound. */
function isPlayable(level: FruitSliceLevel): boolean {
  if (!Number.isFinite(level.target) || level.target <= 0) return false;
  if (!Number.isFinite(level.interval) || level.interval <= 0) return false;
  if (!Number.isFinite(level.jitter) || level.jitter < 0) return false;
  if (!Number.isInteger(level.burstMin) || level.burstMin < 1) return false;
  if (!Number.isInteger(level.burstMax) || level.burstMax < level.burstMin) return false;
  if (!Number.isFinite(level.bombChance) || level.bombChance < 0 || level.bombChance > 1) return false;
  if (!Number.isFinite(level.bombDelay) || level.bombDelay < 0) return false;
  if (!Number.isFinite(level.speed) || level.speed <= 0) return false;
  if (!Number.isInteger(level.lives) || level.lives < 1) return false;
  if (level.pool.length === 0) return false;
  if (level.pool.some((kind) => !FRUIT_KINDS.includes(kind))) return false;

  const slowestFruit = Math.min(...level.pool.map((kind) => FRUITS[kind].points));
  const fruitPerWave = level.burstMin * (1 - level.bombChance);
  const pointsPerSecond = (fruitPerWave * slowestFruit) / (level.interval + level.jitter);
  // Endless levels grow their target forever, so they get a longer horizon.
  const horizonSeconds = level.endless ? 3600 : 180;
  return pointsPerSecond * horizonSeconds >= level.target;
}

const validator = createPuzzleValidator<FruitSliceLevel>({
  solve: (level) => isPlayable(level.data),
});

describe("fruit-slice campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(fruitSliceCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(fruitSliceCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = fruitSliceCampaign.levels[0];
    expect(first?.id).toBe("fruit-slice-001");
    expect(first?.data.name).toBe("First Slice");
    expect(first?.data.target).toBe(60);
    expect(first?.data.interval).toBe(1.5);
    expect(first?.data.pool).toEqual(["apple", "apple", "apple", "apple"]);
    const last = fruitSliceCampaign.levels[99];
    expect(last?.id).toBe("fruit-slice-100");
    expect(last?.data.name).toBe("Fruit Legend");
    expect(last?.data.target).toBe(1350);
    expect(last?.data.bombChance).toBe(0.23);
    expect(last?.data.lives).toBe(3);
  });

  it("keeps every static level playable and serialisable", () => {
    for (const level of fruitSliceCampaign.levels) {
      const data = level.data;
      expect(isPlayable(data), level.id).toBe(true);
      expect(data.objective.type, level.id).toBe("target-score");
      expect(data.objective.type === "target-score" ? data.objective.target : 0, level.id).toBe(
        data.target,
      );
      expect(level.difficulty, level.id).toBeGreaterThanOrEqual(1);
      expect(level.difficulty, level.id).toBeLessThanOrEqual(10);
      expect(JSON.parse(JSON.stringify(data)), level.id).toEqual(data);
    }
  });

  it("generates deterministic, playable endless levels from 101", () => {
    for (const index of [101, 102, 150, 500, 999]) {
      const first = fruitSliceCampaign.generate(index);
      const second = fruitSliceCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`fruit-slice-${index}`);
      expect(first.data.endless).toBe(true);
      expect(isPlayable(first.data), first.id).toBe(true);
    }
  });
});
