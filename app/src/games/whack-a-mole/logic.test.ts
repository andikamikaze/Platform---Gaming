import { describe, expect, it } from "vitest";
import {
  HIT_K,
  HIT_POINTS,
  RISE,
  SINK,
  WAVE_TAIL,
  buildAutoPlan,
  createWaveState,
  eventRiseK,
  fallbackWave,
  findHint,
  generateWave,
  goalPoints,
  hitWindow,
  maxConcurrent,
  mulberry32,
  simulatePerfect,
  tickWave,
  waveDuration,
  whackEvent,
  type WaveEvent,
  type WhackLevelRules,
} from "./logic";

const RULES: WhackLevelRules = { diff: 3, missLimit: 3, goalPct: 55, seed: 123456 };

function requireEvent(event: WaveEvent | undefined): WaveEvent {
  if (!event) throw new Error("expected a wave event");
  return event;
}

describe("whack-a-mole rules", () => {
  it("uses a deterministic RNG", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("generates the same wave for the same level and seed", () => {
    const first = generateWave(RULES, 0);
    const second = generateWave(RULES, 0);
    expect(first).toEqual(second);
    expect(first.events.length).toBeGreaterThan(0);
    expect(first.events[0]?.kind).toBe("m");
    expect(first.moleCount + first.decoyCount).toBe(first.events.length);
  });

  it("changes the layout for a different wave attempt", () => {
    const first = generateWave(RULES, 0);
    const second = generateWave(RULES, 1);
    expect(second.events).not.toEqual(first.events);
  });

  it("caps concurrency so waves are humanly clearable", () => {
    for (const diff of [1, 3, 6, 10]) {
      const wave = generateWave({ ...RULES, diff }, 0);
      expect(maxConcurrent(wave.events), `diff ${diff}`).toBeLessThanOrEqual(2);
    }
  });

  it("keeps the fallback wave finishable", () => {
    const wave = fallbackWave(6);
    expect(wave.events.length).toBeGreaterThan(0);
    expect(maxConcurrent(wave.events)).toBeLessThanOrEqual(2);
    expect(simulatePerfect(wave.events)).toBe(wave.moleCount);
    const last = requireEvent(wave.events[wave.events.length - 1]);
    expect(wave.duration).toBeCloseTo(last.t + RISE + last.up + SINK + WAVE_TAIL, 5);
  });

  it("rises, holds and sinks on the legacy clock", () => {
    const event: WaveEvent = { id: 0, t: 2, hole: 0, kind: "m", up: 1 };
    expect(eventRiseK(event, 1.9)).toBe(0);
    expect(eventRiseK(event, 2 + RISE / 2)).toBeCloseTo(0.5, 5);
    expect(eventRiseK(event, 2 + RISE + 0.5)).toBe(1);
    expect(eventRiseK(event, 2 + RISE + 1 + SINK / 2)).toBeCloseTo(0.5, 5);
    expect(eventRiseK(event, 4)).toBe(0);
  });

  it("accepts whacks only inside the hit window", () => {
    const wave = fallbackWave(1);
    const event = requireEvent(wave.events[0]);
    const state = createWaveState(1, wave, 5);
    const window = hitWindow(event);
    expect(window.start).toBeCloseTo(event.t + RISE * HIT_K, 6);
    expect(whackEvent(state, event.hole, window.start - 0.01).kind).toBe("miss");
    const hit = whackEvent(state, event.hole, window.start + 0.01);
    expect(hit.kind).toBe("mole");
    expect(state.waveGain).toBe(HIT_POINTS);
    expect(state.waveHits).toBe(1);
  });

  it("scores decoys, shields them and ends on the miss limit", () => {
    const wave = fallbackWave(2);
    const decoy = requireEvent(wave.events.find((event) => event.kind === "d"));
    const state = createWaveState(1, wave, 2);
    const shielded = whackEvent(state, decoy.hole, hitWindow(decoy).start + 0.01, { shield: true });
    expect(shielded.kind).toBe("shield");
    expect(state.waveGain).toBe(0);
    expect(whackEvent(state, 0, 999).kind).toBe("miss");
    expect(whackEvent(state, 0, 999).kind).toBe("miss");
    expect(state.status).toBe("ended");
    expect(state.endReason).toBe("misses");
  });

  it("keeps the wave alive through the grace period and then ends it", () => {
    const wave = fallbackWave(3);
    const state = createWaveState(1, wave, 5);
    tickWave(state, waveDuration(wave) + 0.01);
    expect(state.status).toBe("playing");
    tickWave(state, waveDuration(wave) + 0.35);
    expect(state.status).toBe("ended");
    expect(state.endReason).toBe("time");
  });

  it("computes goals from the mole count and picks the next mole for hints", () => {
    const wave = fallbackWave(2);
    expect(goalPoints(wave, 50)).toBe(Math.ceil((wave.moleCount * HIT_POINTS * 50) / 100));
    const state = createWaveState(1, wave, 3);
    const hint = findHint(state);
    expect(hint?.kind).toBe("m");
    expect(hint?.id).toBe(wave.events.find((event) => event.kind === "m")?.id);
  });

  it("plans auto-whacks in chronological order", () => {
    const wave = fallbackWave(3);
    const plan = buildAutoPlan(wave, 0);
    expect(plan).toHaveLength(wave.moleCount);
    expect(plan.every((entry, index) => index === 0 || entry.at >= (plan[index - 1]?.at ?? 0))).toBe(
      true,
    );
  });
});
