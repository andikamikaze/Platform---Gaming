import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DECOY_POINTS,
  HIT_POINTS,
  hitWindow,
  waveDuration,
  type WaveEvent,
} from "./logic";
import {
  createOnlineState,
  deserializeOnline,
  isWhackInput,
  serializeOnline,
  stepOnline,
  type WhackInput,
  type WhackOnlineState,
} from "./online";

afterEach(() => {
  vi.restoreAllMocks();
});

function requireEvent(event: WaveEvent | undefined): WaveEvent {
  if (!event) throw new Error("expected a wave event");
  return event;
}

function firstMole(state: WhackOnlineState): WaveEvent {
  return requireEvent(state.board.wave.events.find((event) => event.kind === "m"));
}

function advanceTo(state: WhackOnlineState, seconds: number): WhackOnlineState {
  let current = state;
  let guard = 0;
  while (current.board.elapsed < seconds && guard < 5000) {
    current = stepOnline(current, [], 16);
    guard += 1;
  }
  if (current.board.elapsed < seconds) throw new Error("wave clock did not reach the target");
  return current;
}

function advanceUntilOver(state: WhackOnlineState): WhackOnlineState {
  let current = state;
  let guard = 0;
  while (!current.over && guard < 5000) {
    current = stepOnline(current, [], 16);
    guard += 1;
  }
  return current;
}

describe("WhackAMole online state", () => {
  it("creates a nine-hole grid, per-seat scores and a round timer", () => {
    const state = createOnlineState({ seats: 3, roundMs: 5000, seed: 7 });
    expect(state.grid).toHaveLength(9);
    expect(state.scores).toEqual([0, 0, 0]);
    expect(state.roundMs).toBe(5000);
    expect(state.elapsedMs).toBe(0);
    expect(state.over).toBe(false);
    expect(state.winner).toBeNull();
    expect(state.board.status).toBe("playing");
    expect(state.board.wave.events.length).toBeGreaterThan(0);
  });

  it("scores a mole whack for the whacking seat only", () => {
    const state = createOnlineState({ seats: 2, seed: 11 });
    const mole = firstMole(state);
    advanceTo(state, hitWindow(mole).start + 0.01);
    const misses = state.board.waveMisses;
    stepOnline(state, [{ seat: 1, input: { hole: mole.hole } }], 16);
    expect(state.scores).toEqual([0, HIT_POINTS]);
    expect(state.board.waveHits).toBe(1);
    expect(state.board.waveMisses).toBe(misses);
  });

  it("charges decoys to the seat and keeps scores non-negative", () => {
    const state = createOnlineState({ seats: 2, seed: 13 });
    const decoy = requireEvent(state.board.wave.events.find((event) => event.kind === "d"));
    advanceTo(state, hitWindow(decoy).start + 0.01);
    stepOnline(state, [{ seat: 1, input: { hole: decoy.hole } }], 16);
    expect(state.scores[1]).toBe(Math.max(0, DECOY_POINTS));
    expect(state.board.waveDecoys).toBe(1);
  });

  it("lets only the first whack on a shared mole score", () => {
    const state = createOnlineState({ seats: 2, seed: 17 });
    const mole = firstMole(state);
    advanceTo(state, hitWindow(mole).start + 0.01);
    stepOnline(
      state,
      [
        { seat: 0, input: { hole: mole.hole } },
        { seat: 1, input: { hole: mole.hole } },
      ],
      16,
    );
    expect(state.scores).toEqual([HIT_POINTS, 0]);
    expect(state.board.waveMisses).toBe(1);
  });

  it("ignores unknown seats and malformed whacks", () => {
    const state = createOnlineState({ seats: 2, seed: 19 });
    const mole = firstMole(state);
    advanceTo(state, hitWindow(mole).start + 0.01);
    const scores = [...state.scores];
    const misses = state.board.waveMisses;
    stepOnline(
      state,
      [
        { seat: 9, input: { hole: mole.hole } },
        { seat: -1, input: { hole: mole.hole } },
        { seat: 1, input: { hole: 99 } },
        { seat: 1, input: { hole: -1 } },
        { seat: 1, input: "nope" as unknown as WhackInput },
        { seat: 1, input: null as unknown as WhackInput },
      ],
      16,
    );
    expect(state.scores).toEqual(scores);
    expect(state.board.waveMisses).toBe(misses);
  });

  it("validates whack payloads", () => {
    expect(isWhackInput({ hole: 0 })).toBe(true);
    expect(isWhackInput({ hole: 8 })).toBe(true);
    for (const bad of [null, 3, "x", {}, { hole: -1 }, { hole: 9 }, { hole: 1.5 }, { hole: "1" }]) {
      expect(isWhackInput(bad)).toBe(false);
    }
  });

  it("ends the round on the timer and picks the top seat", () => {
    const state = createOnlineState({ seats: 3, roundMs: 3000, seed: 23 });
    const mole = firstMole(state);
    advanceTo(state, hitWindow(mole).start + 0.01);
    stepOnline(state, [{ seat: 1, input: { hole: mole.hole } }], 16);
    const finished = advanceUntilOver(state);
    expect(finished.over).toBe(true);
    expect(finished.winner).toBe(1);
  });

  it("reports a draw when the top score is shared", () => {
    const state = createOnlineState({ seats: 2, roundMs: 32, seed: 29 });
    stepOnline(state, [], 16);
    expect(state.over).toBe(false);
    stepOnline(state, [], 16);
    expect(state.over).toBe(true);
    expect(state.winner).toBeNull();
  });

  it("is deterministic and never uses Math.random", () => {
    const random = vi.spyOn(Math, "random");
    const first = createOnlineState({ seats: 2, seed: 31 });
    const second = createOnlineState({ seats: 2, seed: 31 });
    advanceTo(first, 2);
    advanceTo(second, 2);
    expect(serializeOnline(first)).toEqual(serializeOnline(second));
    expect(random).not.toHaveBeenCalled();
  });

  it("rolls a fresh shared wave when the board ends", () => {
    const state = createOnlineState({ seats: 2, roundMs: 120_000, seed: 37 });
    const before = waveDuration(state.board.wave);
    let guard = 0;
    while (state.waveIndex === 0 && guard < 5000) {
      stepOnline(state, [], 16);
      guard += 1;
    }
    expect(state.waveIndex).toBe(1);
    expect(state.board.status).toBe("playing");
    expect(state.board.elapsed).toBeLessThan(before);
  });

  it("serializes to plain JSON and round-trips the full state", () => {
    const state = createOnlineState({ seats: 3, seed: 41 });
    const mole = firstMole(state);
    advanceTo(state, hitWindow(mole).start + 0.01);
    stepOnline(state, [{ seat: 2, input: { hole: mole.hole } }], 16);
    const data = serializeOnline(state);
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
    const copy = deserializeOnline(data);
    expect(copy).toEqual(state);
    expect(copy).not.toBe(state);
    expect(copy.board).not.toBe(state.board);
    expect(copy.grid).toEqual(state.grid);
  });

  it("clamps deserialized scores and drops invalid winners", () => {
    const state = createOnlineState({ seats: 2, seed: 43 });
    const copy = deserializeOnline(
      serializeOnline({ ...state, scores: [-5, 12], over: true, winner: 7 }),
    );
    expect(copy.scores).toEqual([0, 12]);
    expect(copy.winner).toBeNull();
  });

  it("falls back to a fresh state for malformed snapshots", () => {
    for (const data of [null, 42, "x", {}, { board: {} }, { board: { wave: {} }, scores: [] }]) {
      const state = deserializeOnline(data);
      expect(state.grid).toHaveLength(9);
      expect(state.scores.length).toBeGreaterThan(0);
      expect(state.over).toBe(false);
      expect(state.board.status).toBe("playing");
    }
  });
});
