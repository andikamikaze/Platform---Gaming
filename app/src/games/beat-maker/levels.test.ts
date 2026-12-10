import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { ROWS, STEPS, calcCampaignScore, cellKey } from "./logic";
import { CAMPAIGN_LEVELS, type BeatMakerLevel, beatMakerCampaign } from "./levels";

const validator = createPuzzleValidator<BeatMakerLevel>({
  solve: (level) => {
    const data = level.data;
    if (!Number.isFinite(data.bpm) || data.bpm < 40 || data.bpm > 240) return false;
    if (!Number.isFinite(data.windowMs) || data.windowMs <= 0) return false;
    if (!Number.isInteger(data.targetScore) || data.targetScore < 1 || data.targetScore > 100) return false;
    if (data.seq.length === 0) return false;
    const seen = new Set<number>();
    for (const cell of data.seq) {
      if (!Number.isInteger(cell.r) || cell.r < 0 || cell.r >= ROWS) return false;
      if (!Number.isInteger(cell.s) || cell.s < 0 || cell.s >= STEPS) return false;
      const key = cellKey(cell.r, cell.s);
      if (seen.has(key)) return false;
      seen.add(key);
    }
    // Generated levels keep the legacy playable minimum.
    if (level.index > CAMPAIGN_LEVELS && data.seq.length < 6) return false;
    return true;
  },
});

describe("beat-maker campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(beatMakerCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(beatMakerCampaign.levels).toHaveLength(100);
    const first = beatMakerCampaign.levels[0];
    expect(first?.id).toBe("beat-maker-001");
    expect(first?.data.name).toBe("First Pulse");
    expect(first?.data.bpm).toBe(84);
    expect(first?.data.targetScore).toBe(60);
    expect(first?.data.seq).toEqual([
      { r: 0, s: 0 },
      { r: 1, s: 4 },
      { r: 0, s: 8 },
      { r: 1, s: 12 },
    ]);

    const last = beatMakerCampaign.levels[99];
    expect(last?.id).toBe("beat-maker-100");
    expect(last?.data.name).toBe("Beat Master");
    expect(last?.data.bpm).toBe(200);

    for (const level of beatMakerCampaign.levels) {
      expect(level.data.objective, level.id).toEqual({
        type: "target-score",
        target: level.data.targetScore,
      });
    }
  });

  it("keeps every level clearable by recreating its target", () => {
    for (const level of beatMakerCampaign.levels) {
      expect(calcCampaignScore(level.data.seq, level.data.seq), level.id).toBe(100);
      expect(calcCampaignScore(level.data.seq, level.data.seq), level.id).toBeGreaterThanOrEqual(
        level.data.targetScore,
      );
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 150, 500, 999]) {
      const first = beatMakerCampaign.generate(index);
      const second = beatMakerCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`beat-maker-${index}`);
      expect(first.data.generated).toBe(true);
      expect(first.data.seq.length).toBeGreaterThanOrEqual(6);
      expect(calcCampaignScore(first.data.seq, first.data.seq)).toBe(100);
      expect(calcCampaignScore(first.data.seq, first.data.seq)).toBeGreaterThanOrEqual(first.data.targetScore);
    }
  });

  it("keeps generated difficulty rising but bounded", () => {
    const early = beatMakerCampaign.generate(101).data;
    const late = beatMakerCampaign.generate(400).data;
    expect(late.bpm).toBeGreaterThanOrEqual(early.bpm);
    expect(early.targetScore).toBeGreaterThanOrEqual(85);
    expect(late.targetScore).toBeLessThanOrEqual(100);
    expect(late.windowMs).toBeGreaterThanOrEqual(40);
  });
});
