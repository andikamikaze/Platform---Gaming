import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  BALLOON_SIZES,
  COLORS,
  LANES,
  SLOT_MS,
  maxItemLifeMs,
  targetPointsAvailable,
  turnDurationMs,
} from "./logic";
import { CAMPAIGN_LEVELS, type BalloonPopLevel, balloonPopCampaign } from "./levels";

const validator = createPuzzleValidator<BalloonPopLevel>({
  solve: (level) => {
    const data = level.data;
    if (!COLORS.includes(data.target)) return false;
    if (!Number.isFinite(data.timerMs) || data.timerMs <= 0) return false;
    if (!Number.isInteger(data.targetScore) || data.targetScore <= 0) return false;
    if (data.items.length === 0) return false;
    for (const item of data.items) {
      if (!Number.isInteger(item.lane) || item.lane < 0 || item.lane >= LANES) return false;
      if (item.rocket) continue;
      if (!item.color || !COLORS.includes(item.color)) return false;
      if (!item.size || !BALLOON_SIZES.includes(item.size)) return false;
    }
    return targetPointsAvailable(data) >= data.targetScore;
  },
});

describe("balloon-pop campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(balloonPopCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(balloonPopCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = balloonPopCampaign.levels[0];
    expect(first?.id).toBe("balloon-pop-001");
    expect(first?.data.target).toBe("red");
    expect(first?.data.timerMs).toBe(18000);
    expect(first?.data.targetScore).toBe(5);
    expect(first?.data.items).toHaveLength(7);
    const last = balloonPopCampaign.levels[99];
    expect(last?.id).toBe("balloon-pop-100");
    expect(last?.data.target).toBe("purple");
    expect(last?.data.timerMs).toBe(8000);
    expect(last?.data.targetScore).toBe(17);
    expect(last?.data.items).toHaveLength(22);
  });

  it("gives every static level enough target balloons to reach its target score", () => {
    for (const level of balloonPopCampaign.levels) {
      expect(targetPointsAvailable(level.data), level.id).toBeGreaterThanOrEqual(
        level.data.targetScore,
      );
      expect(level.data.objective.type, level.id).toBe("target-score");
      expect(level.data.limits?.timeSeconds, level.id).toBe(Math.round(level.data.timerMs / 1000));
    }
  });

  it("keeps the effective turn long enough for every balloon to spawn and live", () => {
    for (const level of balloonPopCampaign.levels) {
      const data = level.data;
      const lastSpawn = (data.items.length - 1) * SLOT_MS;
      expect(turnDurationMs(data), level.id).toBeGreaterThanOrEqual(
        lastSpawn + maxItemLifeMs(data.items),
      );
    }
  });

  it("generates deterministic, solvable endless levels from 101", () => {
    for (const index of [101, 102, 150, 500, 999]) {
      const first = balloonPopCampaign.generate(index);
      const second = balloonPopCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`balloon-pop-${index}`);
      expect(first.data.endless).toBe(true);
      expect(targetPointsAvailable(first.data), first.id).toBeGreaterThanOrEqual(
        first.data.targetScore,
      );
      expect(first.data.items.length, first.id).toBeGreaterThan(0);
    }
  });
});
