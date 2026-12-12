import { describe, expect, it, vi } from "vitest";
import { TOWERS, type TowerGuardAction } from "./logic";
import {
  ONLINE_STEP_MS,
  applyOnlineAction,
  createOnlineState,
  deserializeOnlineState,
  isOnlineAction,
  isOnlineState,
  serializeOnlineState,
  stepOnline,
  type TowerGuardOnlineState,
} from "./online";

function stateAtTurn(turn: 0 | 1): TowerGuardOnlineState {
  const state = createOnlineState(1);
  state.match.turn = turn;
  state.match.firstSeat = turn;
  return state;
}

function startWave(state: TowerGuardOnlineState): TowerGuardOnlineState {
  return stepOnline(
    state,
    [
      { seat: 0, input: { type: "ready" } },
      { seat: 1, input: { type: "ready" } },
    ],
    ONLINE_STEP_MS,
  );
}

describe("online tower-guard state", () => {
  it("creates the same deterministic room match twice", () => {
    const a = createOnlineState(1);
    const b = createOnlineState(1);
    expect(a).toEqual(b);
    expect(a.tick).toBe(0);
    expect(a.match.levelNum).toBe(1);
    expect(a.match.phase).toBe("build");
  });

  it("never falls back to Math.random", () => {
    const spy = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random is not allowed in online Tower Guard");
    });
    try {
      let state = createOnlineState(101);
      for (let tick = 0; tick < 30; tick += 1) state = stepOnline(state, [], ONLINE_STEP_MS);
      state = applyOnlineAction(state, 0, { type: "shuffle" });
      expect(state.match.endless).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it("round-trips JSON snapshots", () => {
    let state = startWave(createOnlineState(1));
    for (let tick = 0; tick < 50; tick += 1) state = stepOnline(state, [], ONLINE_STEP_MS);
    const data = serializeOnlineState(state);
    const json: unknown = JSON.parse(JSON.stringify(data));
    expect(isOnlineState(json)).toBe(true);
    expect(deserializeOnlineState(json)).toEqual(state);
  });

  it("rejects malformed snapshots", () => {
    expect(() => deserializeOnlineState(null)).toThrow();
    expect(() => deserializeOnlineState("nope")).toThrow();
    expect(() => deserializeOnlineState({ tick: 0 })).toThrow();
    expect(() => deserializeOnlineState({ tick: 0, match: {} })).toThrow();
    expect(isOnlineState({ tick: -1, match: createOnlineState().match })).toBe(false);
  });

  it("validates wire actions and keeps cheats offline", () => {
    expect(isOnlineAction({ type: "build", c: 2, r: 0, t: "arrow" })).toBe(true);
    expect(isOnlineAction({ type: "ready" })).toBe(true);
    expect(isOnlineAction({ type: "sell", id: 1 })).toBe(true);
    expect(isOnlineAction({ type: "shuffle" })).toBe(true);
    expect(isOnlineAction({ type: "build", c: 2, r: 0, t: "laser" })).toBe(false);
    expect(isOnlineAction({ type: "build", c: -1, r: 0, t: "arrow" })).toBe(false);
    expect(isOnlineAction({ type: "build", c: 1.5, r: 0, t: "arrow" })).toBe(false);
    expect(isOnlineAction({ type: "sell", id: 0 })).toBe(false);
    expect(isOnlineAction({ type: "cheat", kind: "gold" })).toBe(false);
    expect(isOnlineAction(null)).toBe(false);
    expect(isOnlineAction("ready")).toBe(false);
  });

  it("applies a seat's build without mutating the input", () => {
    const state = stateAtTurn(0);
    const gold = state.match.gold[0];
    const next = applyOnlineAction(state, 0, { type: "build", c: 2, r: 0, t: "arrow" });
    expect(next.match.towers).toHaveLength(1);
    expect(next.match.towers[0]?.owner).toBe(0);
    expect(next.match.gold[0]).toBe(gold - TOWERS.arrow.cost);
    expect(state.match.towers).toHaveLength(0);
    expect(state.match.gold[0]).toBe(gold);
    expect(next.match).not.toBe(state.match);
  });

  it("ignores a build from the seat that is not on turn", () => {
    const state = stateAtTurn(1);
    const next = applyOnlineAction(state, 0, { type: "build", c: 2, r: 0, t: "arrow" });
    expect(next.match.towers).toHaveLength(0);
  });

  it("ignores unknown seats and malformed input", () => {
    const state = stateAtTurn(0);
    const gold: [number, number] = [state.match.gold[0], state.match.gold[1]];
    const next = stepOnline(
      state,
      [
        { seat: 7, input: { type: "build", c: 2, r: 0, t: "arrow" } as TowerGuardAction },
        { seat: 0, input: { type: "cheat", kind: "gold" } as TowerGuardAction },
        { seat: 1, input: null as unknown as TowerGuardAction },
      ],
      ONLINE_STEP_MS,
    );
    expect(next.match.towers).toHaveLength(0);
    expect(next.match.gold).toEqual(gold);
    expect(next.tick).toBe(state.tick + 1);
  });

  it("runs a wave on the host clock and returns to the build phase", () => {
    let state = startWave(createOnlineState(1));
    expect(state.match.phase).toBe("wave");
    expect(state.match.wave).toBe(1);
    for (let tick = 0; tick < 4000 && state.match.phase === "wave" && !state.match.over; tick += 1) {
      state = stepOnline(state, [], ONLINE_STEP_MS);
    }
    expect(state.match.over).toBe(false);
    expect(state.match.phase).toBe("build");
    expect(state.match.ready).toEqual([false, false]);
  });

  it("ends the match after the last wave", () => {
    const state = createOnlineState(1);
    state.match.wave = 8;
    state.match.phase = "wave";
    state.match.spawned = state.match.waveCount;
    state.match.enemies = [];
    state.match.earned = [30, 10];
    const next = stepOnline(state, [], ONLINE_STEP_MS);
    expect(next.match.over).toBe(true);
    expect(next.match.won).toBe(true);
    expect(next.match.winner).toBe(0);
  });

  it("stops stepping once the match is over", () => {
    const state = createOnlineState(1);
    state.match.over = true;
    expect(stepOnline(state, [], ONLINE_STEP_MS)).toBe(state);
  });

  it("ignores non-positive or non-finite ticks", () => {
    const state = createOnlineState(1);
    expect(stepOnline(state, [], 0)).toBe(state);
    expect(stepOnline(state, [], -16)).toBe(state);
    expect(stepOnline(state, [], Number.NaN)).toBe(state);
  });

  it("never mutates the incoming state", () => {
    const state = startWave(createOnlineState(1));
    const snapshot = serializeOnlineState(state);
    for (let tick = 0; tick < 100; tick += 1) stepOnline(state, [], ONLINE_STEP_MS);
    expect(state).toEqual(snapshot);
  });
});
