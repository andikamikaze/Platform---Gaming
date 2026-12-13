import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createOnlineState,
  deserializeOnlineState,
  isPoolOnlineInput,
  serializeOnlineState,
  stepOnline,
  type PoolOnlineInput,
  type PoolOnlineState,
} from "./online";

function advance(state: PoolOnlineState, totalMs: number): PoolOnlineState {
  let next = state;
  for (let elapsed = 0; elapsed < totalMs && next.phase === "shooting"; elapsed += 16) {
    next = stepOnline(next, [], 16);
  }
  return next;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("online pool state", () => {
  it("creates a deterministic full rack with fixed seat groups", () => {
    const a = createOnlineState();
    const b = createOnlineState();
    expect(a).toEqual(b);
    expect(a.balls).toHaveLength(16);
    expect(a.balls[0]?.n).toBe(0);
    expect(a.turn).toBe(0);
    expect(a.groups).toEqual(["solids", "stripes"]);
    expect(a.remaining).toEqual([7, 7]);
    expect(a.phase).toBe("aim");
    expect(a.over).toBe(false);
    expect(a.winner).toBeNull();
  });

  it("round-trips through serialize and deserialize as plain JSON", () => {
    const state = advance(
      stepOnline(
        createOnlineState(),
        [{ seat: 0, input: { angle: Math.PI, power: 0.4 } }],
        16,
      ),
      400,
    );
    expect(deserializeOnlineState(serializeOnlineState(state))).toEqual(state);
    const json: unknown = JSON.parse(JSON.stringify(state));
    expect(json).toEqual(state);
  });

  it("falls back to a fresh rack for malformed snapshots", () => {
    const fallback = createOnlineState();
    expect(deserializeOnlineState(null)).toEqual(fallback);
    expect(deserializeOnlineState("nope")).toEqual(fallback);
    expect(deserializeOnlineState({ balls: [] })).toEqual(fallback);
    const raw = serializeOnlineState(fallback) as Record<string, unknown>;
    expect(deserializeOnlineState({ ...raw, turn: 7 })).toEqual(fallback);
  });

  it("validates shot payloads", () => {
    expect(isPoolOnlineInput({ angle: 0, power: 0.5 })).toBe(true);
    expect(isPoolOnlineInput({ angle: Number.NaN, power: 0.5 })).toBe(false);
    expect(isPoolOnlineInput({ angle: 0, power: "full" })).toBe(false);
    expect(isPoolOnlineInput({ angle: 0 })).toBe(false);
    expect(isPoolOnlineInput(null)).toBe(false);
    expect(isPoolOnlineInput("shoot")).toBe(false);
  });
});

describe("online pool step", () => {
  it("ignores unknown seats and malformed inputs", () => {
    const state = createOnlineState();
    const next = stepOnline(
      state,
      [
        { seat: 9, input: { angle: 0, power: 0.5 } },
        { seat: 0, input: { angle: Number.POSITIVE_INFINITY, power: 0.5 } },
        { seat: 0, input: null as unknown as PoolOnlineInput },
      ],
      16,
    );
    expect(next.balls).toEqual(state.balls);
    expect(next.phase).toBe("aim");
    expect(next.turn).toBe(0);
  });

  it("applies the current seat's shot and passes the turn when nothing is potted", () => {
    const shot = stepOnline(
      createOnlineState(),
      [{ seat: 0, input: { angle: Math.PI, power: 0.2 } }],
      16,
    );
    expect(shot.phase).toBe("shooting");
    const cue = shot.balls.find((ball) => ball.n === 0);
    expect(cue?.vx).toBeLessThan(0);

    const settled = advance(shot, 20000);
    expect(settled.phase).toBe("aim");
    expect(settled.turn).toBe(1);
    expect(settled.pocketed).toEqual([]);
  });

  it("keeps the shooter at the table after potting one of their own balls", () => {
    const base = createOnlineState();
    const state: PoolOnlineState = {
      ...base,
      balls: [
        { n: 0, x: 120, y: 150, vx: 0, vy: 0 },
        { n: 1, x: 20, y: 20, vx: 0, vy: 0 },
        { n: 8, x: 400, y: 150, vx: 0, vy: 0 },
      ],
      remaining: [1, 0],
    };
    const shot = stepOnline(state, [{ seat: 0, input: { angle: Math.PI, power: 0.1 } }], 16);
    const settled = advance(shot, 20000);
    expect(settled.pocketed).toContain(1);
    expect(settled.turn).toBe(0);
    expect(settled.remaining[0]).toBe(0);
    expect(settled.over).toBe(false);
  });

  it("awards the rack to the opponent when the 8-ball drops early", () => {
    const base = createOnlineState();
    const state: PoolOnlineState = {
      ...base,
      balls: [
        { n: 0, x: 120, y: 150, vx: 0, vy: 0 },
        { n: 8, x: 20, y: 20, vx: 0, vy: 0 },
        { n: 1, x: 300, y: 150, vx: 0, vy: 0 },
      ],
      remaining: [1, 0],
    };
    const shot = stepOnline(state, [{ seat: 0, input: { angle: Math.PI, power: 0.1 } }], 16);
    const settled = advance(shot, 20000);
    expect(settled.over).toBe(true);
    expect(settled.winner).toBe(1);
    expect(settled.phase).toBe("over");
  });

  it("counts a scratch as a foul and respawns the cue from the seeded RNG", () => {
    const base = createOnlineState();
    const state: PoolOnlineState = {
      ...base,
      balls: [
        { n: 0, x: 100, y: 100, vx: 0, vy: 0 },
        { n: 1, x: 300, y: 150, vx: 0, vy: 0 },
        { n: 2, x: 120, y: 150, vx: 0, vy: 0 },
      ],
      remaining: [2, 0],
    };
    const angle = Math.atan2(20 - 100, 20 - 100);
    const shot = stepOnline(state, [{ seat: 0, input: { angle, power: 0.6 } }], 16);
    const settled = advance(shot, 20000);
    expect(settled.fouls[0]).toBe(1);
    expect(settled.balls.some((ball) => ball.n === 0)).toBe(true);
    expect(settled.turn).toBe(1);
    expect(settled.seed).not.toBe(state.seed);
  });

  it("never mutates the incoming state", () => {
    const state = createOnlineState();
    const snapshot = serializeOnlineState(state);
    advance(stepOnline(state, [{ seat: 0, input: { angle: 0, power: 0.5 } }], 16), 1000);
    expect(state).toEqual(snapshot);
  });

  it("uses no Math.random anywhere in create or step", () => {
    const spy = vi.spyOn(Math, "random");
    const base = createOnlineState();
    const scratch: PoolOnlineState = {
      ...base,
      balls: [
        { n: 0, x: 100, y: 100, vx: 0, vy: 0 },
        { n: 2, x: 120, y: 150, vx: 0, vy: 0 },
      ],
    };
    const angle = Math.atan2(20 - 100, 20 - 100);
    advance(stepOnline(scratch, [{ seat: 0, input: { angle, power: 0.6 } }], 16), 20000);
    expect(spy).not.toHaveBeenCalled();
  });
});
