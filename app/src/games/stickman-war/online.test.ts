import { describe, expect, it } from "vitest";
import type { SeatInput } from "../../core/rooms/realtime-session";
import { CAP, NO_BOT, UNITS } from "./logic";
import {
  createOnlineState,
  deserializeOnlineState,
  isStickmanOnlineInput,
  serializeOnlineState,
  stepOnline,
  type StickmanOnlineInput,
  type StickmanOnlineState,
} from "./online";

const TICK = 16;

function start(seed = 1): StickmanOnlineState {
  return stepOnline(createOnlineState(seed), [{ seat: 0, input: { type: "start" } }], TICK);
}

function run(state: StickmanOnlineState, ticks: number): StickmanOnlineState {
  let next = state;
  for (let i = 0; i < ticks; i += 1) next = stepOnline(next, [], TICK);
  return next;
}

describe("stickman-war online state", () => {
  it("creates a deterministic, JSON-safe duel with symmetric bases and gold", () => {
    const a = createOnlineState(123);
    const b = createOnlineState(123);

    expect(a).toEqual(b);
    expect(a.sim.bot).toBe(NO_BOT);
    expect(a.sim.phase).toBe("ready");
    expect(a.sim.bases.map((base) => base.max)).toEqual([300, 300]);
    expect(a.sim.gold).toEqual([60, 60]);
    expect(deserializeOnlineState(serializeOnlineState(a))).toEqual(a);
  });

  it("starts the duel on the first intent with one free swordman per seat", () => {
    const state = start(7);

    expect(state.sim.phase).toBe("play");
    expect(state.sim.units).toHaveLength(2);
    expect(state.sim.units.map((unit) => unit.army).sort()).toEqual([0, 1]);
    expect(state.sim.units.every((unit) => unit.key === "sword")).toBe(true);
  });

  it("keeps both armies human: income flows to both and no bot recruits", () => {
    const state = run(start(8), 100);

    expect(state.sim.units).toHaveLength(2);
    expect(state.sim.gold[0]).toBeGreaterThan(60);
    expect(state.sim.gold[1]).toBeGreaterThan(60);
  });

  it("is pure and deterministic for the same state and input", () => {
    const state = run(start(9), 10);
    const before = serializeOnlineState(state);
    const input = [{ seat: 1, input: { type: "buy", key: "sword" } }] as const;

    const first = stepOnline(state, input, TICK);
    const second = stepOnline(state, input, TICK);

    expect(serializeOnlineState(state)).toEqual(before);
    expect(first).toEqual(second);
  });

  it("charges the buying seat and spawns for that seat's army", () => {
    const state = start(10);
    const guestGold = state.sim.gold[1];
    const hostGold = state.sim.gold[0];

    const next = stepOnline(state, [{ seat: 1, input: { type: "buy", key: "archer" } }], TICK);

    expect(next.sim.gold[1]).toBe(guestGold - UNITS.archer.cost);
    expect(next.sim.gold[0]).toBe(hostGold);
    expect(next.sim.units.some((unit) => unit.army === 1 && unit.key === "archer")).toBe(true);
    expect(next.sim.units.some((unit) => unit.army === 0 && unit.key === "archer")).toBe(false);
  });

  it("rejects a recruit the seat cannot afford and respects the army cap", () => {
    const state = start(11);
    const broke: StickmanOnlineState = {
      ...state,
      sim: { ...state.sim, gold: [0, 0] },
    };

    const next = stepOnline(broke, [{ seat: 0, input: { type: "buy", key: "medic" } }], TICK);
    expect(next.sim.units.some((unit) => unit.key === "medic")).toBe(false);

    let full = state;
    full.sim.gold[0] = 9999;
    for (let i = 0; i < CAP; i += 1) {
      full = stepOnline(full, [{ seat: 0, input: { type: "buy", key: "sword" } }], TICK);
    }
    expect(full.sim.units.filter((unit) => unit.army === 0)).toHaveLength(CAP);
    const overflow = stepOnline(full, [{ seat: 0, input: { type: "buy", key: "sword" } }], TICK);
    expect(overflow.sim.units.filter((unit) => unit.army === 0)).toHaveLength(CAP);
  });

  it("ignores unknown seats and malformed intents", () => {
    const ready = createOnlineState(12);
    const unknownSeat = stepOnline(ready, [{ seat: 7, input: { type: "start" } }], TICK);
    expect(unknownSeat.sim).toEqual(ready.sim);

    const malformed = { type: "buy", key: "dragon" } as unknown as StickmanOnlineInput;
    const bad = stepOnline(ready, [{ seat: 0, input: malformed }], TICK);
    expect(bad.sim.phase).toBe("ready");
    expect(bad.sim.units).toHaveLength(0);

    expect(isStickmanOnlineInput({ type: "start" })).toBe(true);
    expect(isStickmanOnlineInput({ type: "buy", key: "shield" })).toBe(true);
    expect(isStickmanOnlineInput({ type: "buy", key: "dragon" })).toBe(false);
    expect(isStickmanOnlineInput(null)).toBe(false);
  });

  it("stops stepping once the battle is over", () => {
    const state = createOnlineState(13);
    state.sim.phase = "ended";

    expect(stepOnline(state, [], TICK)).toBe(state);
  });

  it("continues the exact RNG sequence after a snapshot round-trip", () => {
    const state = run(start(14), 200);
    const resumed = deserializeOnlineState(serializeOnlineState(state));

    expect(stepOnline(resumed, [], TICK)).toEqual(stepOnline(state, [], TICK));
  });

  it("runs a long two-seat battle deterministically and stays serialisable", () => {
    const battle = (): StickmanOnlineState => {
      let state = start(15);
      for (let i = 0; i < 2000 && state.sim.phase !== "ended"; i += 1) {
        const inputs: SeatInput<StickmanOnlineInput>[] =
          i % 40 === 0
            ? [
                { seat: 0, input: { type: "buy", key: "sword" } },
                { seat: 1, input: { type: "buy", key: "archer" } },
              ]
            : [];
        state = stepOnline(state, inputs, TICK);
      }
      return state;
    };

    const first = battle();
    const second = battle();
    expect(first).toEqual(second);
    expect(deserializeOnlineState(serializeOnlineState(first))).toEqual(first);
    expect(Number.isFinite(first.sim.time)).toBe(true);
    expect(first.sim.units.length).toBeLessThanOrEqual(CAP * 2);
  });
});
