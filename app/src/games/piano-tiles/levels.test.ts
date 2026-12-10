import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type PianoTilesLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, pianoTilesCampaign } from "./levels";

function problemsFor(level: PianoTilesLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "piano-tiles/level",
    message,
  }));
}

const validator: LevelValidator<PianoTilesLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a rhythm chart is the solution itself.
};

describe("piano-tiles campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(pianoTilesCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in order", () => {
    expect(pianoTilesCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    pianoTilesCampaign.levels.forEach((level, position) => {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.id).toBe(`piano-tiles-${String(position + 1).padStart(3, "0")}`);
      expect(level.data.levelNum).toBe(position + 1);
      expect(level.data.song).toBe(level.data.sequence.length);
      expect(level.data.endless).toBe(false);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    });
  });

  it("keeps the legacy charts, tempo and targets", () => {
    const first = pianoTilesCampaign.levels[0]?.data;
    const mid = pianoTilesCampaign.levels[49]?.data;
    const last = pianoTilesCampaign.levels[99]?.data;

    expect(first?.sequence).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]);
    expect(first?.bpm).toBe(72);
    expect(first?.targetScore).toBe(1020);
    expect(first?.gap).toBe(220);
    expect(first?.speedMax).toBe(260);

    expect(mid?.sequence).toHaveLength(38);
    expect(mid?.bpm).toBe(125);
    expect(mid?.targetScore).toBe(3888);

    expect(last?.sequence).toHaveLength(64);
    expect(last?.bpm).toBe(180);
    expect(last?.targetScore).toBe(7680);
    expect(last?.speedMax).toBe(520);
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = pianoTilesCampaign.generate(index);
      const second = pianoTilesCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`piano-tiles-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.song).toBeGreaterThanOrEqual(64);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
    expect(pianoTilesCampaign.generate(101)).not.toEqual(pianoTilesCampaign.generate(102));
  });
});
