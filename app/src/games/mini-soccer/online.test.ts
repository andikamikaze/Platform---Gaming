import { afterEach, describe, expect, it, vi } from "vitest";
import type { SeatInput } from "../../core/rooms/realtime-session";
import {
  ONLINE_MAX_SEATS,
  createOnlineState,
  deserializeOnlineState,
  isSoccerOnlineInput,
  seatPlayerIndex,
  serializeOnlineState,
  stepOnline,
  type SoccerOnlineInput,
  type SoccerOnlineState,
} from "./online";

function playing(base: SoccerOnlineState): SoccerOnlineState {
  return {
    ...base,
    match: { ...base.match, phase: "play", phaseT: 0, msg: null },
  };
}

function advance(
  state: SoccerOnlineState,
  totalMs: number,
  inputs: readonly SeatInput<SoccerOnlineInput>[] = [],
): SoccerOnlineState {
  let next = state;
  for (let elapsed = 0; elapsed < totalMs; elapsed += 16) {
    next = stepOnline(next, inputs, 16);
  }
  return next;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("online mini-soccer state", () => {
  it("builds deterministic 1v1 and 2v2 lineups from the seed", () => {
    const duel = createOnlineState(2);
    expect(duel).toEqual(createOnlineState(2));
    expect(duel.match.players).toHaveLength(4);
    expect(duel.match.players[seatPlayerIndex(duel.match, 0)]?.team).toBe(0);
    expect(duel.match.players[seatPlayerIndex(duel.match, 1)]?.team).toBe(1);

    const doubles = createOnlineState(4);
    expect(doubles.match.players).toHaveLength(6);
    expect(seatPlayerIndex(doubles.match, 0)).not.toBe(seatPlayerIndex(doubles.match, 2));
    expect(seatPlayerIndex(doubles.match, 1)).not.toBe(seatPlayerIndex(doubles.match, 3));
    expect(seatPlayerIndex(doubles.match, ONLINE_MAX_SEATS)).toBe(-1);
  });

  it("round-trips through serialize and deserialize", () => {
    const state = advance(createOnlineState(2), 320);
    expect(deserializeOnlineState(serializeOnlineState(state))).toEqual(state);
    const json: unknown = JSON.parse(JSON.stringify(state));
    expect(json).toEqual(state);
  });

  it("falls back to a fresh state for malformed snapshots", () => {
    const fallback = createOnlineState();
    expect(deserializeOnlineState(null)).toEqual(fallback);
    expect(deserializeOnlineState("nope")).toEqual(fallback);
    expect(deserializeOnlineState({ match: {} })).toEqual(fallback);
    expect(
      deserializeOnlineState({ ...fallback, match: { ...fallback.match, ball: null } }),
    ).toEqual(fallback);
  });

  it("validates input payloads", () => {
    expect(isSoccerOnlineInput({ type: "move", x: 0.5, y: -1 })).toBe(true);
    expect(isSoccerOnlineInput({ type: "move", x: 0, y: 0, aimX: 10, aimY: 20, hold: true })).toBe(
      true,
    );
    expect(isSoccerOnlineInput({ type: "kick", charge: 0.4 })).toBe(true);
    expect(isSoccerOnlineInput({ type: "slide" })).toBe(true);
    expect(isSoccerOnlineInput({ type: "noop" })).toBe(true);
    expect(isSoccerOnlineInput({ type: "move", x: "left", y: 0 })).toBe(false);
    expect(isSoccerOnlineInput({ type: "kick", charge: Number.NaN })).toBe(false);
    expect(isSoccerOnlineInput({ type: "dash" })).toBe(false);
    expect(isSoccerOnlineInput(null)).toBe(false);
    expect(isSoccerOnlineInput("move")).toBe(false);
  });
});

describe("online mini-soccer step", () => {
  it("ignores unknown seats and malformed input", () => {
    const state = createOnlineState(2);
    const before = state.match.players.map((player) => ({ ...player }));
    const next = stepOnline(
      state,
      [
        { seat: 9, input: { type: "move", x: 1, y: 0 } },
        { seat: 0, input: { type: "kick", charge: Number.NaN } },
        { seat: 1, input: { type: "bogus" } as unknown as SoccerOnlineInput },
        { seat: 1, input: null as unknown as SoccerOnlineInput },
      ],
      16,
    );
    expect(next.match.players).toEqual(before);
    expect(next.match.phaseT).toBeLessThan(state.match.phaseT);
  });

  it("never mutates the incoming state", () => {
    const state = createOnlineState(2);
    const snapshot = serializeOnlineState(state);
    stepOnline(state, [{ seat: 0, input: { type: "slide" } }], 16);
    expect(state).toEqual(snapshot);
  });

  it("moves the seat's outfield player along the input", () => {
    const state = playing(createOnlineState(2));
    const index = seatPlayerIndex(state.match, 0);
    expect(index).toBeGreaterThanOrEqual(0);
    const before = state.match.players[index]?.x ?? 0;
    const next = advance(state, 160, [{ seat: 0, input: { type: "move", x: 1, y: 0 } }]);
    expect(next.match.players[index]?.x ?? 0).toBeGreaterThan(before);
    expect(next.tick).toBeGreaterThan(state.tick);
  });

  it("uses only the seeded RNG (no Math.random)", () => {
    const spy = vi.spyOn(Math, "random");
    let state = createOnlineState(4);
    state = stepOnline(
      state,
      [
        { seat: 0, input: { type: "move", x: 1, y: 0 } },
        { seat: 2, input: { type: "move", x: -1, y: 0 } },
      ],
      16,
    );
    state = advance(playing(state), 160);
    expect(state.match.players.length).toBe(6);
    expect(spy).not.toHaveBeenCalled();
  });
});
