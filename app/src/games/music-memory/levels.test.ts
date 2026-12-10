import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CAMPAIGN_LEVELS, countLevelSolutions, isWellFormedLevel } from "./logic";
import { musicMemoryCampaign, type MusicMemoryLevel } from "./levels";

const validator = createPuzzleValidator<MusicMemoryLevel>({
  solve: (level) => isWellFormedLevel(level.data),
  countSolutions: (level) => countLevelSolutions(level.data),
});

describe("music-memory campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(musicMemoryCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in order", () => {
    expect(musicMemoryCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    musicMemoryCampaign.levels.forEach((level, position) => {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.id).toBe(`music-memory-${String(position + 1).padStart(3, "0")}`);
      expect(isWellFormedLevel(level.data), level.id).toBe(true);
      expect(countLevelSolutions(level.data), level.id).toBe(1);
    });
  });

  it("keeps the legacy tunes, pacing and names", () => {
    const first = musicMemoryCampaign.levels[0]?.data;
    const mid = musicMemoryCampaign.levels[49]?.data;
    const last = musicMemoryCampaign.levels[99]?.data;

    expect(first?.sequence).toEqual([0, 1, 2]);
    expect(first?.bpm).toBe(72);
    expect(first?.windowMs).toBe(620);
    expect(first?.name).toBe("First Steps");

    expect(mid?.sequence).toHaveLength(7);
    expect(mid?.bpm).toBe(128);
    expect(mid?.name).toBe("Midpoint");

    expect(last?.sequence).toHaveLength(12);
    expect(last?.bpm).toBe(180);
    expect(last?.name).toBe("Perfect Pitch");

    for (const level of musicMemoryCampaign.levels) {
      expect(level.data.targetScore, level.id).toBe(level.data.sequence.length);
      expect(level.data.endless, level.id).toBe(false);
      expect(level.data.objective.type, level.id).toBe("clear");
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = musicMemoryCampaign.generate(index);
      const second = musicMemoryCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`music-memory-${index}`);
      expect(isWellFormedLevel(first.data), first.id).toBe(true);
      expect(first.data.endless).toBe(true);
      expect(first.data.sequence.length).toBeGreaterThanOrEqual(8);
      expect(first.data.sequence.length).toBeLessThanOrEqual(16);
    }
  });
});
