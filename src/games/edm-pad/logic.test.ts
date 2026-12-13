import { describe, expect, it } from "vitest";
import {
  PHASE_CYCLES,
  circDiff,
  createLegacyRng,
  judgeEcho,
  levelStepMs,
  levelTarget,
  levelTol,
  matchEvents,
  perfectEcho,
} from "./logic";
import { generateEndlessLevel, makeEndlessEvents } from "./levels";

describe("edm-pad rules", () => {
  it("measures distance around the 16-step ring", () => {
    expect(circDiff(0, 0)).toBe(0);
    expect(circDiff(0, 15)).toBe(1);
    expect(circDiff(2, 14)).toBe(4);
    expect(circDiff(15, 1)).toBe(2);
  });

  it("matches echoes one-to-one by pad and timing tolerance", () => {
    const target = [
      { step: 1, pad: 0 },
      { step: 7, pad: 0 },
    ];
    expect(matchEvents([{ step: 1, pad: 0 }, { step: 8, pad: 0 }], target, 1).matched).toBe(2);
    expect(matchEvents([{ step: 1, pad: 1 }], target, 1).matched).toBe(0);
    // One hit can only answer one target event.
    expect(matchEvents([{ step: 1, pad: 0 }, { step: 1, pad: 0 }], target, 1).matched).toBe(1);
    // Outside the tolerance window.
    expect(matchEvents([{ step: 3, pad: 0 }], target, 1).matched).toBe(0);
    expect(matchEvents([{ step: 3, pad: 0 }], target, 2).matched).toBe(1);
  });

  it("judges the best input cycle against the target score", () => {
    const target = [
      { step: 0, pad: 0 },
      { step: 4, pad: 1 },
    ];
    const hits = [
      { step: 0, pad: 0, cycle: 0 },
      { step: 4, pad: 1, cycle: 0 },
    ];
    const result = judgeEcho(hits, target, 1, PHASE_CYCLES.input, 2);
    expect(result.ok).toBe(true);
    expect(result.matched).toBe(2);
    expect(result.target).toBe(2);

    const partial = judgeEcho(hits.slice(0, 1), target, 1, PHASE_CYCLES.input, 2);
    expect(partial.ok).toBe(false);
    expect(partial.matched).toBe(1);

    // A later cycle can still be the best one.
    const late = [
      { step: 0, pad: 0, cycle: 1 },
      { step: 4, pad: 1, cycle: 1 },
    ];
    expect(judgeEcho(late, target, 1, PHASE_CYCLES.input, 2).ok).toBe(true);
  });

  it("clamps the legacy level parameters", () => {
    expect(levelStepMs(80)).toBe(188);
    expect(levelStepMs(10)).toBe(levelStepMs(60));
    expect(levelStepMs(400)).toBe(levelStepMs(220));
    expect(levelTol(2)).toBe(2);
    expect(levelTol(9)).toBe(3);
    expect(levelTol(-2)).toBe(0);
    expect(levelTarget(4, 6)).toBe(4);
    expect(levelTarget(9, 6)).toBe(6);
    expect(levelTarget(0, 6)).toBe(1);
  });

  it("keeps the legacy LCG deterministic", () => {
    const first = createLegacyRng(12345);
    const second = createLegacyRng(12345);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("generates the same endless pattern for the same level", () => {
    for (const index of [101, 102, 140, 200, 500]) {
      expect(makeEndlessEvents(index)).toEqual(makeEndlessEvents(index));
      const level = generateEndlessLevel(index);
      expect(level.events.length).toBeGreaterThanOrEqual(4);
      expect(level.events.length).toBeLessThanOrEqual(8);
      expect(level.bpm).toBeGreaterThanOrEqual(150);
      expect(level.bpm).toBeLessThanOrEqual(190);
      for (const event of level.events) {
        expect(event.step).toBeGreaterThanOrEqual(0);
        expect(event.step).toBeLessThan(16);
        expect(event.pad).toBeGreaterThanOrEqual(0);
        expect(event.pad).toBeLessThan(8);
      }
      // The perfect echo always clears the generated target.
      const echo = judgeEcho(perfectEcho(level.events), level.events, Math.max(1, level.tol), PHASE_CYCLES.input, level.targetScore);
      expect(echo.ok).toBe(true);
    }
  });
});
