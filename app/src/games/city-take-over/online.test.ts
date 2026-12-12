import { describe, expect, it } from "vitest";
import type { SeatInput } from "../../core/rooms/realtime-session";
import { RECRUIT_CD, type CityLevelData } from "./logic";
import {
  NO_INPUT,
  applyOnlineInput,
  createOnlineState,
  deserializeOnlineState,
  isOnlineCityInput,
  serializeOnlineState,
  stepOnline,
  type OnlineCityInput,
  type OnlineCityState,
} from "./online";

const TEST_LEVEL: CityLevelData = {
  id: 1,
  name: "Online Field",
  hq: [2, 60, 2, 60],
  center: [1, -1, 6],
  pairs: [
    [200, 200, 0, -1, 8],
    [300, 300, 1, -1, 7],
  ],
  ai: { d: 1, j: 0, a: 0.5, ub: 0.5, sm: 0.5 },
  objective: { type: "conquer_all" },
};

function fresh(): OnlineCityState {
  return createOnlineState(TEST_LEVEL, 1234);
}

function advance(
  state: OnlineCityState,
  totalMs: number,
  inputs: readonly SeatInput<OnlineCityInput>[] = [],
): OnlineCityState {
  let next = state;
  let first = true;
  for (let elapsed = 0; elapsed < totalMs; elapsed += 16) {
    next = stepOnline(next, first ? inputs : [], 16);
    first = false;
  }
  return next;
}

function city(state: OnlineCityState, index: number): OnlineCityState["game"]["b"][number] {
  const node = state.game.b[index];
  if (!node) throw new Error(`missing city ${index}`);
  return node;
}

describe("online city state", () => {
  it("creates a deterministic two-seat state with the bot disabled", () => {
    const a = createOnlineState(TEST_LEVEL, 7);
    const b = createOnlineState(TEST_LEVEL, 7);
    expect(a).toEqual(b);
    expect(a.tick).toBe(0);
    expect(a.game.over).toBe(false);
    expect(a.game.aiOn).toBe(false);
    expect(a.game.boost).toBe(1);
    expect(a.game.b.some((node) => node.owner === 0)).toBe(true);
    expect(a.game.b.some((node) => node.owner === 1)).toBe(true);
  });

  it("round-trips through serialize and deserialize", () => {
    const state = advance(fresh(), 500);
    expect(deserializeOnlineState(serializeOnlineState(state))).toEqual(state);
    const json: unknown = JSON.parse(JSON.stringify(state));
    expect(json).toEqual(state);
  });

  it("falls back to a fresh state for malformed snapshots", () => {
    const fallback = createOnlineState();
    expect(deserializeOnlineState(null)).toEqual(fallback);
    expect(deserializeOnlineState("nope")).toEqual(fallback);
    expect(deserializeOnlineState({ tick: 3 })).toEqual(fallback);
    expect(deserializeOnlineState({ tick: 3, game: { b: [] } })).toEqual(fallback);
  });

  it("validates input payloads", () => {
    expect(isOnlineCityInput(NO_INPUT)).toBe(true);
    expect(isOnlineCityInput({ type: "send", from: 0, to: 1, frac: 0.5 })).toBe(true);
    expect(isOnlineCityInput({ type: "recruit", index: 0 })).toBe(true);
    expect(isOnlineCityInput({ type: "upgrade", index: 2 })).toBe(true);
    expect(isOnlineCityInput({ type: "send", from: 0, to: 1 })).toBe(false);
    expect(isOnlineCityInput({ type: "send", from: 0.5, to: 1, frac: 0.5 })).toBe(false);
    expect(isOnlineCityInput({ type: "recruit", index: 1.5 })).toBe(false);
    expect(isOnlineCityInput({ type: "dir", dir: "U" })).toBe(false);
    expect(isOnlineCityInput(null)).toBe(false);
    expect(isOnlineCityInput("send")).toBe(false);
  });
});

describe("online city apply", () => {
  it("applies one seat intent without advancing the clock", () => {
    const state = fresh();
    const next = applyOnlineInput(state, 0, { type: "recruit", index: 0 });
    expect(city(next, 0).rc).toBe(RECRUIT_CD);
    expect(next.game.t).toBe(state.game.t);
    expect(next.tick).toBe(state.tick);
    expect(city(state, 0).rc).toBe(0);
  });

  it("ignores the wrong seat, malformed input and finished matches", () => {
    const state = fresh();
    expect(applyOnlineInput(state, 7, { type: "recruit", index: 0 })).toBe(state);
    expect(applyOnlineInput(state, 1, { type: "recruit", index: 0 })).toEqual(state);
    expect(city(state, 0).rc).toBe(0);
    expect(applyOnlineInput(state, 0, { type: "bogus" } as unknown as OnlineCityInput)).toBe(
      state,
    );
    const done: OnlineCityState = { ...state, game: { ...state.game, over: true } };
    expect(applyOnlineInput(done, 0, { type: "recruit", index: 0 })).toBe(done);
  });
});

describe("online city step", () => {  it("ignores unknown seats and malformed input", () => {
    const state = fresh();
    const next = stepOnline(
      state,
      [
        { seat: 7, input: { type: "recruit", index: 0 } },
        { seat: 1, input: { type: "bogus" } as unknown as OnlineCityInput },
      ],
      16,
    );
    expect(next.game.troops).toHaveLength(0);
    expect(city(next, 0).rc).toBe(0);
    expect(next.tick).toBe(1);
  });

  it("never mutates the incoming state", () => {
    const state = fresh();
    const snapshot = serializeOnlineState(state);
    advance(state, 500, [{ seat: 0, input: { type: "recruit", index: 0 } }]);
    expect(state).toEqual(snapshot);
  });

  it("applies actions only for the seat that owns the city", () => {
    const state = fresh();
    const wrong = stepOnline(
      state,
      [{ seat: 1, input: { type: "send", from: 0, to: 2, frac: 0.5 } }],
      16,
    );
    expect(wrong.game.troops).toHaveLength(0);

    const mine = stepOnline(
      state,
      [{ seat: 0, input: { type: "send", from: 0, to: 2, frac: 0.5 } }],
      16,
    );
    expect(mine.game.troops).toHaveLength(1);
    expect(mine.game.troops[0]?.owner).toBe(0);

    const rival = stepOnline(
      state,
      [{ seat: 1, input: { type: "send", from: 1, to: 2, frac: 0.5 } }],
      16,
    );
    expect(rival.game.troops).toHaveLength(1);
    expect(rival.game.troops[0]?.owner).toBe(1);
  });

  it("produces troops deterministically from the seeded state", () => {
    const state = fresh();
    const before = city(state, 0).u;
    const a = advance(state, 1000);
    const b = advance(state, 1000);
    expect(a).toEqual(b);
    expect(city(a, 0).u).toBeGreaterThan(before);
    expect(a.game.t).toBeGreaterThan(0.9);
    expect(a.game.t).toBeLessThan(1.01);
  });

  it("rejects an upgrade the seat cannot afford", () => {
    const state = fresh();
    city(state, 0).u = 3;
    const next = stepOnline(state, [{ seat: 0, input: { type: "upgrade", index: 0 } }], 16);
    expect(city(next, 0).s).toBe(city(state, 0).s);
  });

  it("ends the match when one side owns the whole map", () => {
    const state = fresh();
    for (const node of state.game.b) node.owner = 0;
    state.game.troops = [];
    const next = stepOnline(state, [], 16);
    expect(next.game.over).toBe(true);
    expect(next.game.winner).toBe(0);
    expect(stepOnline(next, [], 16)).toBe(next);
  });
});
