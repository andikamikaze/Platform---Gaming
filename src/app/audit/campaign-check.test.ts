import { describe, expect, it } from "vitest";
import { slidingPuzzleCampaign } from "../../engine/levels/__fixtures__/sliding-puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { checkCampaign, findCampaign, isLevelCampaign } from "./campaign-check";

describe("audit campaign check", () => {
  it("recognizes and passes a healthy campaign", () => {
    expect(isLevelCampaign(slidingPuzzleCampaign)).toBe(true);
    const check = checkCampaign(slidingPuzzleCampaign);
    expect(check.staticLevels).toBe(100);
    expect(check.levels.map((level) => level.level)).toEqual([1, 100, 101]);
    expect(check.levels.every((level) => level.ok), JSON.stringify(check.levels)).toBe(true);
  });

  it("finds a campaign among other module exports", () => {
    const module = { GAME_CSS: "", helper: () => 1, slidingPuzzleCampaign };
    expect(findCampaign(module)).toBe(slidingPuzzleCampaign);
    expect(findCampaign({ only: "data" })).toBeNull();
  });

  it("flags a non-deterministic generator", () => {
    const campaign: LevelCampaign<number> = {
      gameId: "flaky",
      levels: Array.from({ length: 100 }, (_, position) => ({
        id: `flaky-${position + 1}`,
        index: position + 1,
        data: position,
      })),
      generate(index) {
        return { id: `flaky-${index}-${Math.random()}`, index, data: index };
      },
    };
    const check = checkCampaign(campaign);
    const endless = check.levels.find((level) => level.level === 101);
    expect(endless?.ok).toBe(false);
    expect(endless?.detail).toContain("deterministik");
  });

  it("flags a generator id that collides with a static level", () => {
    const campaign: LevelCampaign<number> = {
      gameId: "collide",
      levels: Array.from({ length: 100 }, (_, position) => ({
        id: `collide-${position + 1}`,
        index: position + 1,
        data: position,
      })),
      generate(index) {
        return { id: "collide-1", index, data: index };
      },
    };
    const check = checkCampaign(campaign);
    expect(check.levels.find((level) => level.level === 101)?.detail).toContain("bentrok");
  });

  it("flags a wrong index on a static level", () => {
    const campaign: LevelCampaign<number> = {
      gameId: "shifted",
      levels: Array.from({ length: 100 }, (_, position) => ({
        id: `shifted-${position + 1}`,
        index: position + 2,
        data: position,
      })),
      generate(index) {
        return { id: `shifted-${index}`, index, data: index };
      },
    };
    const check = checkCampaign(campaign);
    expect(check.levels.find((level) => level.level === 1)?.ok).toBe(false);
  });
});
