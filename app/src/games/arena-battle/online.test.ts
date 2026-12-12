import { describe, expect, it, vi } from "vitest";
import { NO_COMMAND } from "./logic";
import {
  NO_ONLINE_INPUT,
  type ArenaOnlineInput,
  type ArenaOnlineState,
  createOnlineState,
  deserializeOnlineState,
  fromCommand,
  isArenaOnlineInput,
  serializeOnlineState,
  stepOnline,
  toCommand,
} from "./online";

function playing(seed = 123): ArenaOnlineState {
  const state = createOnlineState(seed);
  state.match.phase = "play";
  state.match.phaseT = 0;
  return state;
}

describe("online arena state", () => {
  it("creates a deterministic two-fighter duel without Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    try {
      const a = createOnlineState(99);
      const b = createOnlineState(99);
      expect(a.match.players).toHaveLength(2);
      expect(a.match.players.map((player) => player.team)).toEqual([0, 1]);
      expect(a.match.players.every((player) => !player.bot)).toBe(true);
      expect(a.tick).toBe(0);
      expect(a.over).toBe(false);
      expect(a.winner).toBeNull();
      expect(serializeOnlineState(a)).toEqual(serializeOnlineState(b));
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it("round-trips JSON-safe snapshots", () => {
    const state = playing();
    stepOnline(state, [{ seat: 0, input: { ...NO_ONLINE_INPUT, mx: 1 } }], 16);
    const data = serializeOnlineState(state);
    const json: unknown = JSON.parse(JSON.stringify(data));
    expect(json).toEqual(data);
    const restored = deserializeOnlineState(json);
    expect(typeof restored.match.random).toBe("function");
    expect(serializeOnlineState(restored)).toEqual(data);
  });

  it("falls back safely for malformed snapshots", () => {
    const fallback = serializeOnlineState(createOnlineState());
    expect(serializeOnlineState(deserializeOnlineState(null))).toEqual(fallback);
    expect(serializeOnlineState(deserializeOnlineState("nope"))).toEqual(fallback);
    expect(
      serializeOnlineState(deserializeOnlineState({ match: { players: [] }, seed: 1, tick: 0 })),
    ).toEqual(fallback);
    expect(
      serializeOnlineState(
        deserializeOnlineState({ ...(serializeOnlineState(createOnlineState()) as object), seed: 2 }),
      ),
    ).not.toEqual(fallback);
  });

  it("validates seat input payloads", () => {
    expect(isArenaOnlineInput(NO_ONLINE_INPUT)).toBe(true);
    expect(isArenaOnlineInput({ ...NO_ONLINE_INPUT, ax: 12, ay: -4 })).toBe(true);
    expect(isArenaOnlineInput({ ...NO_ONLINE_INPUT, mx: Number.NaN })).toBe(false);
    expect(isArenaOnlineInput({ ...NO_ONLINE_INPUT, atk: "yes" })).toBe(false);
    expect(isArenaOnlineInput({ ...NO_ONLINE_INPUT, ax: "far" })).toBe(false);
    expect(isArenaOnlineInput(null)).toBe(false);
    expect(isArenaOnlineInput("move")).toBe(false);
  });

  it("maps wire input onto the command struct and back", () => {
    const input: ArenaOnlineInput = { ...NO_ONLINE_INPUT, mx: -1, my: 0.5, atk: true };
    const command = toCommand(input);
    expect(command).toEqual({ ...NO_COMMAND, mx: -1, my: 0.5, atk: true });
    expect(fromCommand(command)).toEqual(input);
  });
});

describe("online arena step", () => {
  it("steps one fixed tick and applies both seat commands", () => {
    const state = playing();
    const left = state.match.players[0];
    const right = state.match.players[1];
    if (!left || !right) throw new Error("online state should have two fighters");
    const leftX = left.x;
    const rightX = right.x;

    stepOnline(
      state,
      [
        { seat: 0, input: { ...NO_ONLINE_INPUT, mx: 1 } },
        { seat: 1, input: { ...NO_ONLINE_INPUT, mx: -1 } },
      ],
      16,
    );

    expect(state.tick).toBe(1);
    expect(left.x).toBeGreaterThan(leftX);
    expect(right.x).toBeLessThan(rightX);
  });

  it("ignores unknown seats and malformed inputs", () => {
    const withBad = playing();
    const control = playing();
    stepOnline(
      withBad,
      [
        { seat: 7, input: { ...NO_ONLINE_INPUT, mx: 1 } },
        { seat: 0, input: { mx: "fast" } as unknown as ArenaOnlineInput },
        { seat: 1, input: null as unknown as ArenaOnlineInput },
      ],
      16,
    );
    stepOnline(control, [], 16);
    expect(serializeOnlineState(withBad)).toEqual(serializeOnlineState(control));
  });

  it("never uses Math.random while stepping", () => {
    const spy = vi.spyOn(Math, "random");
    try {
      const state = playing();
      stepOnline(state, [{ seat: 0, input: NO_ONLINE_INPUT }], 16);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it("settles the winner once the match is done and then freezes", () => {
    const state = playing();
    state.match.phase = "done";
    state.match.wins = [2, 0];

    stepOnline(state, [], 16);
    expect(state.over).toBe(true);
    expect(state.winner).toBe(0);

    const tick = state.tick;
    stepOnline(state, [{ seat: 0, input: { ...NO_ONLINE_INPUT, mx: 1 } }], 16);
    expect(state.tick).toBe(tick);
  });
});
