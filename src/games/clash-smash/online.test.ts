/*
 * Pure online state/step tests for Clash Smash: deterministic seeded opening,
 * JSON round-trip, host-only RNG cursor, seat validation, cooldown rejection
 * and the ended-run guard. No room transport is involved here.
 */
import { describe, expect, it } from "vitest";
import { createRun, makeRng } from "./logic";
import { levelConfig } from "./levels";
import {
  type ClashOnlineState,
  applyClashInput,
  createClashOnlineState,
  createRngCursor,
  deserializeClashOnline,
  serializeClashOnline,
  stepClashOnline,
} from "./online";

function opening(seed = 123, levelNum = 1): ClashOnlineState {
  return createClashOnlineState(levelNum, seed);
}

function stepMany(state: ClashOnlineState, steps: number): ClashOnlineState {
  let next = state;
  for (let index = 0; index < steps; index += 1) next = stepClashOnline(next, [], 16);
  return next;
}

describe("clash-smash online state", () => {
  it("creates the same opening state for the same seed", () => {
    expect(opening(42)).toEqual(opening(42));
    expect(opening(42).rng).toBe(opening(42).rng);
    expect(opening(42).run.enemies).toHaveLength(3);
    expect(opening(42).run.hero.hp).toBe(100);
    expect(createRngCursor(0)).toBe(1);
    expect(opening(7)).not.toEqual(opening(8));
  });

  it("keeps the same RNG stream as logic.ts makeRng", () => {
    const seed = 99;
    const ours = createClashOnlineState(1, seed);
    const reference = createRun(levelConfig(1), { random: makeRng(seed) });
    const pick = (run: ClashOnlineState["run"]): number[][] =>
      run.enemies.map((enemy) => [enemy.x, enemy.y, enemy.wobble, enemy.atkCd]);
    expect(pick(ours.run)).toEqual(pick(reference));
  });

  it("serialises to plain JSON and round-trips", () => {
    const state = opening(7);
    const text = serializeClashOnline(state);
    expect(typeof text).toBe("string");
    expect(text).not.toContain("function");
    expect(deserializeClashOnline(text)).toEqual(state);
    expect(deserializeClashOnline(state)).toEqual(state);
  });

  it("rejects corrupted snapshots", () => {
    const state = opening(7);
    expect(() => deserializeClashOnline({ nope: true })).toThrow();
    expect(() => deserializeClashOnline("{oops")).toThrow();
    expect(() =>
      deserializeClashOnline({
        ...state,
        run: { ...state.run, hero: { ...state.run.hero, hp: "nope" } },
      }),
    ).toThrow();
    expect(() => deserializeClashOnline({ ...state, run: { ...state.run, enemies: [1] } })).toThrow();
  });

  it("applies a dash from either seat and rejects it while the hero is busy", () => {
    const state = opening(5);
    const first = applyClashInput(state, 1, { dx: 0, dy: -1, power: 1 });
    expect(first.accepted).toBe(true);
    expect(first.state.run.hero.dashing).toBe(true);
    expect(first.state.rng).not.toBe(state.rng);

    const second = applyClashInput(first.state, 0, { dx: 0, dy: -1, power: 1 });
    expect(second.accepted).toBe(false);
    expect(second.state).toBe(first.state);
  });

  it("clamps dash power to the rules range", () => {
    const result = applyClashInput(opening(5), 0, { dx: 1, dy: 0, power: 99 });
    expect(result.accepted).toBe(true);
    const speed = Math.hypot(result.state.run.hero.vx, result.state.run.hero.vy);
    expect(speed).toBeLessThanOrEqual(980 + 1e-6);
    expect(speed).toBeGreaterThan(500);
  });

  it("ignores unknown seats and malformed input", () => {
    const state = opening(5);
    const unknownSeat = applyClashInput(state, 7, { dx: 0, dy: -1, power: 1 });
    expect(unknownSeat).toEqual({ state, accepted: false });
    const nan = applyClashInput(state, 0, { dx: Number.NaN, dy: 0, power: 1 });
    expect(nan).toEqual({ state, accepted: false });
    const zero = applyClashInput(state, 0, { dx: 0, dy: 0, power: 1 });
    expect(zero).toEqual({ state, accepted: false });
  });

  it("steps deterministically without mutating the input state", () => {
    const state = opening(11);
    const before = serializeClashOnline(state);
    const inputs = [{ seat: 0, input: { dx: 1, dy: 0, power: 0.5 } }];
    const first = stepClashOnline(state, inputs, 16);
    const second = stepClashOnline(state, inputs, 16);
    expect(first).toEqual(second);
    expect(serializeClashOnline(state)).toBe(before);
    expect(first.tick).toBe(1);
    expect(first.run.time).toBeGreaterThan(0);
    expect(first).not.toBe(state);
  });

  it("keeps a long run deterministic from the same seed", () => {
    const first = stepMany(opening(3), 120);
    const second = stepMany(opening(3), 120);
    expect(first).toEqual(second);
    expect(first.run.time).toBeCloseTo(120 * 0.016, 6);
    expect(first.over).toBe(false);
  });

  it("stops stepping and applying once the run is over", () => {
    const state = opening(3);
    const over: ClashOnlineState = { ...state, over: true };
    expect(stepClashOnline(over, [], 16)).toBe(over);
    expect(applyClashInput(over, 0, { dx: 0, dy: -1, power: 1 })).toEqual({
      state: over,
      accepted: false,
    });
  });

  it("never uses Math.random to create, apply or step", () => {
    const original = Math.random;
    Math.random = () => {
      throw new Error("Math.random() must not be used by the online run");
    };
    try {
      let state = createClashOnlineState(1, 77);
      state = applyClashInput(state, 0, { dx: 0, dy: -1, power: 1 }).state;
      for (let index = 0; index < 30; index += 1) {
        state = stepClashOnline(state, [{ seat: 1, input: { dx: 1, dy: 0, power: 1 } }], 16);
      }
      expect(state.tick).toBe(30);
    } finally {
      Math.random = original;
    }
  });
});
