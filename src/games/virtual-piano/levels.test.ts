import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  CAMPAIGN_LEVELS,
  HIGH,
  LOW,
  countLevelSolutions,
  isWellFormedLevel,
  noteToMidi,
} from "./logic";
import { type VirtualPianoLevel, virtualPianoCampaign } from "./levels";

const validator = createPuzzleValidator<VirtualPianoLevel>({
  solve: (level) => isWellFormedLevel(level.data),
  countSolutions: (level) => countLevelSolutions(level.data),
});

describe("virtual-piano campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(virtualPianoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in order", () => {
    expect(virtualPianoCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    virtualPianoCampaign.levels.forEach((level, position) => {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.id).toBe(`virtual-piano-${String(position + 1).padStart(3, "0")}`);
      expect(isWellFormedLevel(level.data), level.id).toBe(true);
      expect(countLevelSolutions(level.data), level.id).toBe(1);
    });
  });

  it("keeps the legacy melodies, tempo and names", () => {
    const first = virtualPianoCampaign.levels[0]?.data;
    const mid = virtualPianoCampaign.levels[49]?.data;
    const last = virtualPianoCampaign.levels[99]?.data;

    expect(first?.notes).toEqual(["C4", "D4", "E4", "F4"]);
    expect(first?.bpm).toBe(60);
    expect(first?.targetScore).toBe(55);
    expect(first?.name).toBe("First Keys");

    expect(mid?.notes).toHaveLength(14);
    expect(mid?.name).toBe("Nocturne Bit");

    expect(last?.notes).toHaveLength(24);
    expect(last?.name).toBe("Grand Finale");
    expect(last?.targetScore).toBe(100);

    for (const level of virtualPianoCampaign.levels) {
      for (const note of level.data.notes) {
        const midi = noteToMidi(note);
        expect(midi, `${level.id} ${note}`).not.toBeNull();
        expect(midi ?? -1).toBeGreaterThanOrEqual(LOW);
        expect(midi ?? 999).toBeLessThanOrEqual(HIGH);
      }
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = virtualPianoCampaign.generate(index);
      const second = virtualPianoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`virtual-piano-${index}`);
      expect(isWellFormedLevel(first.data), first.id).toBe(true);
      expect(first.data.endless).toBe(true);
      expect(first.data.notes.length).toBeGreaterThanOrEqual(24);
      expect(first.data.notes.length).toBeLessThanOrEqual(40);
    }
  });
});
