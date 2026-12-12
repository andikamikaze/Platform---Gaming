import { afterEach, describe, expect, it, vi } from "vitest";
import type { SeatInput } from "../../core/rooms/realtime-session";
import {
  ONLINE_STEP_MS,
  ONLINE_TARGET_GAMES,
  cloneOnlineState,
  createOnlineState,
  deserializeOnlineState,
  isOnlineInput,
  serializeOnlineState,
  stepOnline,
  type TennisOnlineInput,
  type TennisOnlineState,
} from "./online";

function advance(
  state: TennisOnlineState,
  steps: number,
  inputs: readonly SeatInput<TennisOnlineInput>[] = [],
): TennisOnlineState {
  let current = state;
  for (let index = 0; index < steps; index += 1) {
    current = stepOnline(current, inputs, ONLINE_STEP_MS);
  }
  return current;
}

function badInput(value: unknown): TennisOnlineInput {
  return value as TennisOnlineInput;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("tennis online state", () => {
  it("starts deterministically from a seed and serves from the drawn seat", () => {
    const a = createOnlineState(1234);
    const b = createOnlineState(1234);
    expect(a).toEqual(b);
    expect(a.phase).toBe("serve");
    expect(a.over).toBe(false);
    expect(a.winner).toBe(-1);
    expect(a.target).toBe(ONLINE_TARGET_GAMES);
    expect([0, 1]).toContain(a.server);
  });

  it("turns a serve input into a toss and then launches the ball", () => {
    const state = createOnlineState(7);
    const toss = stepOnline(
      state,
      [{ seat: state.server, input: { type: "serve", power: 0.65, aim: 0.2 } }],
      ONLINE_STEP_MS,
    );
    expect(toss.phase).toBe("toss");
    expect(toss.plan?.p).toBeCloseTo(0.65);
    expect(toss.plan?.aim).toBeCloseTo(0.2);

    const launched = advance(toss, 20);
    expect(launched.phase).toBe("rally");
    expect(launched.ball).not.toBeNull();
    expect(launched.lastHitter).toBe(state.server);
  });

  it("moves the receiving seat and keeps its intent across steps", () => {
    const state = createOnlineState(11);
    const receiver = state.server === 0 ? 1 : 0;
    const startX = state.players[receiver].x;

    const moved = stepOnline(
      state,
      [{ seat: receiver, input: { type: "move", dx: 1, dy: 0 } }],
      ONLINE_STEP_MS,
    );
    expect(moved.players[receiver].x).toBeGreaterThan(startX);

    const kept = stepOnline(moved, [], ONLINE_STEP_MS);
    expect(kept.players[receiver].x).toBeGreaterThan(moved.players[receiver].x);
  });

  it("keeps the serving seat planted during the serve", () => {
    const state = createOnlineState(3);
    const server = state.server;
    const startX = state.players[server].x;
    const next = stepOnline(
      state,
      [{ seat: server, input: { type: "move", dx: 1, dy: 0 } }],
      ONLINE_STEP_MS,
    );
    expect(next.players[server].x).toBe(startX);
  });

  it("swings at a reachable ball and credits the hitter", () => {
    const base = createOnlineState(5);
    const state: TennisOnlineState = {
      ...base,
      phase: "rally",
      ball: { x: 300, y: 620, z: 20, vx: 0, vy: -120, vz: 60 },
      lastHitter: 1,
      serveFlight: false,
      bounces: 0,
      players: [
        { ...base.players[0], x: 300, y: 640, aim: 0.4 },
        { ...base.players[1], x: 300, y: 160 },
      ],
    };
    const next = stepOnline(state, [{ seat: 0, input: { type: "swing", mod: null } }], ONLINE_STEP_MS);
    expect(next.lastHitter).toBe(0);
    expect(next.hits).toBe(1);
    expect(next.ball).not.toEqual(state.ball);
  });

  it("ignores unknown seats and malformed inputs", () => {
    const state = createOnlineState(9);
    const next = stepOnline(
      state,
      [
        { seat: 9, input: { type: "move", dx: 1, dy: 0 } },
        { seat: 0, input: badInput(null) },
        { seat: 1, input: badInput({ type: "bogus" }) },
      ],
      ONLINE_STEP_MS,
    );
    expect(next.players[0].dx).toBe(0);
    expect(next.players[1].dx).toBe(0);
    expect(next.players[0].x).toBe(state.players[0].x);
    expect(next.players[1].x).toBe(state.players[1].x);
  });

  it("validates each input shape", () => {
    expect(isOnlineInput({ type: "move", dx: 1, dy: -1 })).toBe(true);
    expect(isOnlineInput({ type: "aim", aim: 0.5 })).toBe(true);
    expect(isOnlineInput({ type: "swing", mod: "lob" })).toBe(true);
    expect(isOnlineInput({ type: "swing", mod: null })).toBe(true);
    expect(isOnlineInput({ type: "serve", power: 0.5, aim: 0 })).toBe(true);
    expect(isOnlineInput({ type: "swing", mod: "slice" })).toBe(false);
    expect(isOnlineInput({ type: "move", dx: "1", dy: 0 })).toBe(false);
    expect(isOnlineInput({ type: "aim" })).toBe(false);
    expect(isOnlineInput(null)).toBe(false);
  });

  it("round-trips through JSON and rejects malformed snapshots", () => {
    const state = advance(
      createOnlineState(21),
      3,
      [{ seat: 0, input: { type: "aim", aim: 0.3 } }],
    );
    const encoded: unknown = JSON.parse(JSON.stringify(serializeOnlineState(state)));
    const decoded = deserializeOnlineState(encoded);
    expect(decoded).toEqual(state);

    const isolated = cloneOnlineState(decoded);
    isolated.players[0].x = 1;
    expect(decoded.players[0].x).not.toBe(1);

    const raw = serializeOnlineState(state) as Record<string, unknown>;
    const fallback = deserializeOnlineState({ ...raw, tick: "nope" });
    expect(fallback.phase).toBe("serve");
    expect(fallback.over).toBe(false);
    expect(fallback.target).toBe(ONLINE_TARGET_GAMES);
  });

  it("never mutates the incoming state", () => {
    const state = createOnlineState(4);
    const snapshot = cloneOnlineState(state);
    stepOnline(
      state,
      [{ seat: state.server, input: { type: "serve", power: 0.9, aim: 0.1 } }],
      ONLINE_STEP_MS,
    );
    expect(state).toEqual(snapshot);
  });

  it("never calls Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    const state = createOnlineState();
    const next = stepOnline(
      state,
      [{ seat: state.server, input: { type: "serve", power: 0.9, aim: 0.2 } }],
      ONLINE_STEP_MS,
    );
    deserializeOnlineState(serializeOnlineState(next));
    expect(spy).not.toHaveBeenCalled();
  });
});
