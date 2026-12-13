import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { MAX_EVENTS, PADS, PHASE_CYCLES, STEPS, judgeEcho, perfectEcho } from "./logic";
import { type EdmPadLevel, edmPadCampaign } from "./levels";

function levelProblems(level: EdmPadLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isFinite(level.bpm) || level.bpm < 60 || level.bpm > 220) {
    push("edm-pad/bpm", `BPM ${level.bpm} is outside 60-220.`);
  }
  if (!Number.isInteger(level.tol) || level.tol < 0 || level.tol > 3) {
    push("edm-pad/tol", `Tolerance ${level.tol} is outside 0-3.`);
  }
  if (!Array.isArray(level.events) || level.events.length === 0) {
    push("edm-pad/events", "A level needs at least one pattern event.");
  } else {
    if (level.events.length > MAX_EVENTS) {
      push("edm-pad/events-size", `Pattern has ${level.events.length} events, expected at most ${MAX_EVENTS}.`);
    }
    const seen = new Set<string>();
    for (const event of level.events) {
      if (!Number.isInteger(event.step) || event.step < 0 || event.step >= STEPS) {
        push("edm-pad/step", `Invalid step ${event.step}.`);
      }
      if (!Number.isInteger(event.pad) || event.pad < 0 || event.pad >= PADS) {
        push("edm-pad/pad", `Invalid pad ${event.pad}.`);
      }
      const key = `${event.step}:${event.pad}`;
      if (seen.has(key)) push("edm-pad/duplicate", `Duplicate event at step ${event.step}, pad ${event.pad}.`);
      seen.add(key);
    }
  }
  if (!Number.isInteger(level.targetScore) || level.targetScore < 1 || level.targetScore > Math.max(1, level.events.length)) {
    push("edm-pad/target", `Target score ${level.targetScore} is outside 1-${Math.max(1, level.events.length)}.`);
  }

  return problems;
}

const validator: LevelValidator<EdmPadLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => {
    const events = level.data.events;
    const result = judgeEcho(
      perfectEcho(events),
      events,
      Math.max(1, level.data.tol),
      PHASE_CYCLES.input,
      level.data.targetScore,
    );
    return result.ok;
  },
};

describe("edm-pad campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(edmPadCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(edmPadCampaign.levels).toHaveLength(100);
    const first = edmPadCampaign.levels[0];
    expect(first?.id).toBe("edm-pad-001");
    expect(first?.data.bpm).toBe(80);
    expect(first?.data.targetScore).toBe(2);
    expect(first?.data.events).toEqual([
      { step: 1, pad: 0 },
      { step: 7, pad: 0 },
    ]);
    const last = edmPadCampaign.levels[99];
    expect(last?.id).toBe("edm-pad-100");
    expect(last?.data.bpm).toBe(166);
    expect(last?.data.events).toHaveLength(8);
  });

  it("clears every static level with a perfect echo", () => {
    for (const level of edmPadCampaign.levels) {
      const result = judgeEcho(
        perfectEcho(level.data.events),
        level.data.events,
        Math.max(1, level.data.tol),
        PHASE_CYCLES.input,
        level.data.targetScore,
      );
      expect(result.ok, level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 130, 180, 500]) {
      const first = edmPadCampaign.generate(index);
      const second = edmPadCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`edm-pad-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.events.length).toBeGreaterThan(0);
    }
  });
});
