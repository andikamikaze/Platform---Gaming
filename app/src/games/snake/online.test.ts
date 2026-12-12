import { describe, expect, it } from "vitest";
import { OPPOSITE, START_LEN } from "./logic";
import {
  ONLINE_SEATS,
  createOnlineState,
  deserializeOnlineState,
  isSnakeOnlineInput,
  serializeOnlineState,
  stepOnline,
  type SnakeOnlineInput,
  type SnakeOnlineState,
} from "./online";

function playing(state: SnakeOnlineState): SnakeOnlineState {
  return { ...state, countMs: 0, accumulator: 0 };
}

function advance(state: SnakeOnlineState, totalMs: number): SnakeOnlineState {
  let next = state;
  for (let elapsed = 0; elapsed < totalMs; elapsed += 16) {
    next = stepOnline(next, [], 16);
  }
  return next;
}

describe("online snake state", () => {
  it("creates a deterministic two-snake duel", () => {
    const a = createOnlineState();
    const b = createOnlineState();
    expect(a).toEqual(b);
    expect(a.snakes).toHaveLength(ONLINE_SEATS);
    expect(a.snakes[0]).toHaveLength(START_LEN);
    expect(a.snakes[1]).toHaveLength(START_LEN);
    expect(a.over).toBe(false);
    expect(a.winner).toBeNull();
  });

  it("round-trips through serialize and deserialize", () => {
    const state = advance(createOnlineState(), 500);
    expect(deserializeOnlineState(serializeOnlineState(state))).toEqual(state);
    const json: unknown = JSON.parse(JSON.stringify(state));
    expect(json).toEqual(state);
  });

  it("falls back to a fresh state for malformed snapshots", () => {
    const fallback = createOnlineState();
    expect(deserializeOnlineState(null)).toEqual(fallback);
    expect(deserializeOnlineState("nope")).toEqual(fallback);
    expect(deserializeOnlineState({ size: 5 })).toEqual(fallback);
  });

  it("validates input payloads", () => {
    expect(isSnakeOnlineInput({ type: "dir", dir: "U" })).toBe(true);
    expect(isSnakeOnlineInput({ type: "noop" })).toBe(true);
    expect(isSnakeOnlineInput({ type: "dir", dir: "X" })).toBe(false);
    expect(isSnakeOnlineInput({ type: "dir" })).toBe(false);
    expect(isSnakeOnlineInput(null)).toBe(false);
    expect(isSnakeOnlineInput("up")).toBe(false);
  });
});

describe("online snake step", () => {
  it("ignores 180-degree turns", () => {
    const state = playing(createOnlineState());
    const start = state.dirs[0];
    const next = stepOnline(
      state,
      [{ seat: 0, input: { type: "dir", dir: OPPOSITE[start] } }],
      16,
    );
    expect(next.dirs[0]).toBe(start);
    expect(next.pending[0]).toEqual([]);
  });

  it("ignores unknown seats and malformed input", () => {
    const state = playing(createOnlineState());
    const next = stepOnline(
      state,
      [
        { seat: 7, input: { type: "dir", dir: "U" } },
        { seat: 0, input: { type: "bogus" } as unknown as SnakeOnlineInput },
      ],
      16,
    );
    expect(next.dirs).toEqual(state.dirs);
    expect(next.pending).toEqual(state.pending);
    expect(next.snakes).toEqual(state.snakes);
    expect(next.tick).toBe(state.tick);
  });

  it("never mutates the incoming state", () => {
    const state = playing(createOnlineState());
    const snapshot = serializeOnlineState(state);
    advance(state, 500);
    expect(state).toEqual(snapshot);
  });

  it("runs the countdown once, then advances whole grid ticks", () => {
    let state = advance(createOnlineState(), 3000);
    expect(state.countMs).toBe(0);
    const before = state.tick;
    const head = state.snakes[0][0];
    state = advance(state, 300);
    expect(state.tick).toBeGreaterThan(before);
    expect(state.snakes[0][0]).not.toBe(head);
  });

  it("grows and scores when a snake eats food", () => {
    const base = playing(createOnlineState());
    const head = 10 * base.size + 10;
    const rival = 15 * base.size + 15;
    const state: SnakeOnlineState = {
      ...base,
      walls: [],
      wrap: false,
      snakes: [[head], [rival]],
      alive: [true, true],
      dirs: ["R", "L"],
      pending: [[], []],
      food: head + 1,
    };
    const next = advance(state, 240);
    expect(next.snakes[0]).toHaveLength(2);
    expect(next.scores[0]).toBe(10);
    expect(next.food).not.toBe(head + 1);
    expect(next.seed).not.toBe(state.seed);
  });

  it("spawns food from the seeded RNG only", () => {
    const base = playing(createOnlineState());
    const head = 10 * base.size + 10;
    const state: SnakeOnlineState = {
      ...base,
      walls: [],
      wrap: false,
      snakes: [[head], [15 * base.size + 15]],
      alive: [true, true],
      dirs: ["R", "L"],
      pending: [[], []],
      food: head + 1,
    };
    const a = advance(state, 240);
    const b = advance(state, 240);
    expect(a.food).toBe(b.food);
    expect(a.seed).toBe(b.seed);
  });

  it("ends the match when a snake hits a wall", () => {
    const base = playing(createOnlineState());
    const state: SnakeOnlineState = {
      ...base,
      walls: [],
      wrap: false,
      snakes: [[0], [100]],
      alive: [true, true],
      dirs: ["L", "R"],
      pending: [[], []],
      food: 200,
    };
    const next = advance(state, 240);
    expect(next.over).toBe(true);
    expect(next.alive[0]).toBe(false);
    expect(next.winner).toBe(1);
  });
});
