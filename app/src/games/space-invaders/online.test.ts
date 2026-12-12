import { describe, expect, it, vi } from "vitest";
import { NO_INPUT, cellX, cellY } from "./logic";
import {
  SHIELD_HP,
  type InvaderInput,
  createOnlineState,
  createShields,
  deserializeOnlineState,
  isInvaderInput,
  serializeOnlineState,
  stepOnline,
  toInvaderInput,
} from "./online";

function playing(seed = 1234) {
  const state = createOnlineState({ levelIndex: 1, seed });
  state.match.phase = "play";
  state.match.msgT = 0;
  state.match.first = 0;
  state.match.active = 0;
  state.match.turnIdx = 0;
  state.match.turnT = 999;
  state.match.slots[0].invuln = 0;
  state.match.slots[1].invuln = 0;
  return state;
}

describe("space-invaders online state", () => {
  it("creates the same seeded room state twice", () => {
    const a = createOnlineState({ levelIndex: 1, seed: 42 });
    const b = createOnlineState({ levelIndex: 1, seed: 42 });
    expect(a).toEqual(b);
    expect(a.match.mode).toBe("duel");
    expect(a.shields).toHaveLength(4);
  });

  it("never falls back to Math.random", () => {
    const spy = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random is not allowed in online play");
    });
    try {
      const state = playing(7);
      state.match.cheats.nobombs = true;
      for (let tick = 0; tick < 180; tick += 1) {
        stepOnline(state, [{ seat: 0, input: { move: tick % 2 === 0 ? 1 : -1, fire: true } }], 16);
      }
      expect(state.tick).toBe(180);
    } finally {
      spy.mockRestore();
    }
  });

  it("moves and fires the active ship from seat input", () => {
    const state = playing();
    state.match.slots[0].cd = 0;
    const startX = state.match.slots[0].x;
    stepOnline(state, [{ seat: 0, input: { move: 1, fire: true } }], 16);
    expect(state.match.slots[0].x).toBeGreaterThan(startX);
    expect(state.match.bullets).toHaveLength(1);
    expect(state.tick).toBe(1);
  });

  it("ignores input from the inactive seat", () => {
    const state = playing();
    state.match.active = 0;
    const startX = state.match.slots[1].x;
    stepOnline(state, [{ seat: 1, input: { move: 1, fire: true } }], 16);
    expect(state.match.slots[1].x).toBe(startX);
    expect(state.match.bullets).toHaveLength(0);
  });

  it("ignores unknown seats and malformed input", () => {
    const state = playing();
    state.match.slots[0].cd = 0;
    const startX = state.match.slots[0].x;
    const malformed: unknown[] = [null, 7, "fire", { move: 5, fire: true }, { move: 1, fire: "yes" }, { move: 1 }];
    for (const input of malformed) {
      stepOnline(state, [{ seat: 0, input: input as InvaderInput }], 16);
    }
    stepOnline(state, [{ seat: 9, input: { move: 1, fire: true } }], 16);
    stepOnline(state, [{ seat: -1, input: { move: -1, fire: true } }], 16);
    expect(state.match.slots[0].x).toBe(startX);
    expect(state.match.bullets).toHaveLength(0);
  });

  it("validates wire input", () => {
    expect(isInvaderInput({ move: 1, fire: true })).toBe(true);
    expect(isInvaderInput({ move: 0, fire: false })).toBe(true);
    expect(isInvaderInput({ move: 2, fire: true })).toBe(false);
    expect(isInvaderInput({ move: 1 })).toBe(false);
    expect(isInvaderInput(null)).toBe(false);
  });

  it("converts scene input to the wire format", () => {
    expect(toInvaderInput(NO_INPUT)).toEqual({ move: 0, fire: false });
    expect(toInvaderInput({ left: true, right: false, fire: true, tx: null })).toEqual({
      move: -1,
      fire: true,
    });
    expect(toInvaderInput({ left: false, right: true, fire: false, tx: 120 })).toEqual({
      move: 1,
      fire: false,
    });
  });

  it("clamps dt to a fixed maximum and ignores non-positive ticks", () => {
    const capped = playing();
    const half = playing();
    stepOnline(capped, [], 1000);
    stepOnline(half, [], 50);
    expect(capped.match.ox).toBeCloseTo(half.match.ox);

    const tick = capped.tick;
    stepOnline(capped, [], 0);
    stepOnline(capped, [], -16);
    stepOnline(capped, [], Number.NaN);
    expect(capped.tick).toBe(tick);
    expect(capped.match.ox).toBeCloseTo(half.match.ox);
  });

  it("round-trips snapshots and keeps guest copies independent", () => {
    const state = playing();
    stepOnline(state, [{ seat: 0, input: { move: -1, fire: true } }], 16);
    const data = serializeOnlineState(state);
    expect(data).not.toBe(state);
    const copy = deserializeOnlineState(data);
    expect(copy).toEqual(state);

    copy.match.slots[0].x += 100;
    const shield = copy.shields[0];
    if (!shield) throw new Error("Missing shield in snapshot copy.");
    shield.hp = 1;
    expect(state.match.slots[0].x).not.toBe(copy.match.slots[0].x);
    expect(state.shields[0]?.hp).toBe(SHIELD_HP);
  });

  it("rejects malformed snapshots", () => {
    expect(() => deserializeOnlineState(null)).toThrow();
    expect(() => deserializeOnlineState({ tick: 0 })).toThrow();
    expect(() =>
      deserializeOnlineState({ tick: 0, over: false, winner: -1, shields: [], match: {} }),
    ).toThrow();
  });

  it("freezes an over match and keeps the winner", () => {
    const state = playing();
    state.match.phase = "over";
    state.match.winner = 2;
    state.over = true;
    state.winner = 2;
    const ox = state.match.ox;
    stepOnline(state, [{ seat: 0, input: { move: 1, fire: true } }], 16);
    expect(state.match.ox).toBe(ox);
    expect(state.tick).toBe(0);
    expect(state.winner).toBe(2);
  });

  it("marks the state over when the match finishes", () => {
    const state = playing();
    state.match.phase = "over";
    state.match.winner = 1;
    stepOnline(state, [], 16);
    expect(state.over).toBe(true);
    expect(state.winner).toBe(1);
  });

  it("damages shields with bullets and drops destroyed ones", () => {
    const state = playing();
    state.match.cheats.nobombs = true;
    const shield = state.shields[0];
    if (!shield) throw new Error("Missing shield.");
    for (let hit = 0; hit < SHIELD_HP; hit += 1) {
      state.match.bullets.push({ x: shield.x, y: shield.y + 10, owner: 0 });
      stepOnline(state, [], 16);
    }
    expect(state.shields).toHaveLength(createShields().length - 1);
    expect(state.shields.some((entry) => entry.x === shield.x)).toBe(false);
  });

  it("damages shields with invader bombs", () => {
    const state = playing();
    state.match.bombT = 999;
    const shield = state.shields[1];
    if (!shield) throw new Error("Missing shield.");
    const hp = shield.hp;
    state.match.bombs.push({ x: shield.x, y: shield.y - 1 });
    stepOnline(state, [], 16);
    expect(state.match.bombs).toHaveLength(0);
    expect(state.shields.find((entry) => entry.x === shield.x)?.hp).toBe(hp - 1);
  });

  it("rebuilds the formation after a cleared level", () => {
    const state = playing();
    state.match.cheats.nobombs = true;
    state.match.lvl.cells.fill(0);
    state.match.lvl.cells[0] = 1;
    state.match.aliveN = 1;
    const level = state.match.level;
    const cx = cellX(state.match.lvl, 0, state.match.ox);
    const cy = cellY(state.match.lvl, 0, state.match.oy);
    state.match.bullets.push({ x: cx, y: cy + 10, owner: 0 });
    stepOnline(state, [], 16);
    expect(state.match.level).toBe(level + 1);
    expect(state.match.aliveN).toBe(state.match.lvl.count);
    expect(state.match.cleared).toBe(false);
  });
});
