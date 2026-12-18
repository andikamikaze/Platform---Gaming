import { describe, expect, it } from "vitest";
import type { SeatInput } from "../../core/rooms/realtime-session";
import { NO_INPUT, cheatAction, endRun } from "./logic";
import {
  ONLINE_SEATS,
  createOnlineState,
  deserializeOnlineState,
  isZombieOnlineInput,
  serializeOnlineState,
  stepOnline,
  type ZombieOnlineInput,
  type ZombieOnlineState,
} from "./online";

function moveInput(mx: number, my: number, dash = false): ZombieOnlineInput {
  return { type: "move", mx, my, aim: null, atk: false, aimMode: "auto", dash };
}

function advance(
  state: ZombieOnlineState,
  inputs: readonly SeatInput<ZombieOnlineInput>[],
  totalMs: number,
): ZombieOnlineState {
  let next = state;
  for (let elapsed = 0; elapsed < totalMs; elapsed += 16) next = stepOnline(next, inputs, 16);
  return next;
}

describe("online zombie-survival state", () => {
  it("creates a deterministic two-survivor co-op run", () => {
    const a = createOnlineState({ levelIndex: 1, seed: 1234 });
    const b = createOnlineState({ levelIndex: 1, seed: 1234 });
    expect(a).toEqual(b);
    expect(a.run.players).toHaveLength(ONLINE_SEATS);
    expect(a.run.players.map((player) => player.owner)).toEqual([0, 1]);
    expect(a.run.players[0]?.corner).not.toBe(a.run.players[1]?.corner);
    expect(a.run.phase).toBe("fight");
    expect(a.tick).toBe(0);
  });

  it("round-trips snapshots through serialize and deserialize", () => {
    const state = advance(createOnlineState({ seed: 7 }), [{ seat: 0, input: moveInput(1, 0) }], 320);
    const wire = serializeOnlineState(state);
    const restored = deserializeOnlineState(wire);
    expect(restored.tick).toBe(state.tick);
    expect(restored.run.phase).toBe(state.run.phase);
    expect(restored.run.players).toHaveLength(ONLINE_SEATS);
    expect(restored.run.zombies.length).toBe(state.run.zombies.length);
    expect(restored.run.rngState).toBe(state.run.rngState);
    expect(JSON.stringify(restored)).toBe(JSON.stringify(state));
  });

  it("falls back to a fresh state for malformed snapshots", () => {
    const fallback = createOnlineState();
    expect(deserializeOnlineState(null)).toEqual(fallback);
    expect(deserializeOnlineState("nope")).toEqual(fallback);
    expect(deserializeOnlineState({ tick: 3 })).toEqual(fallback);
    expect(deserializeOnlineState({ tick: 1, run: { phase: "fight" } })).toEqual(fallback);
  });

  it("validates input payloads", () => {
    expect(isZombieOnlineInput(moveInput(0, 0))).toBe(true);
    expect(isZombieOnlineInput({ ...moveInput(0, 0), cast: 1 })).toBe(true);
    expect(isZombieOnlineInput({ ...moveInput(0, 0), cast: null })).toBe(true);
    expect(isZombieOnlineInput({ ...moveInput(0, 0), cast: 3 })).toBe(false);
    expect(isZombieOnlineInput({ type: "draft", skill: "power" })).toBe(true);
    expect(isZombieOnlineInput({ type: "draft", skill: "nope" })).toBe(false);
    expect(isZombieOnlineInput({ type: "move", mx: 0 })).toBe(false);
    expect(
      isZombieOnlineInput({ type: "move", mx: Number.NaN, my: 0, aim: null, atk: false, aimMode: "auto", dash: false }),
    ).toBe(false);
    expect(
      isZombieOnlineInput({ type: "move", mx: 0, my: 0, aim: "up", atk: false, aimMode: "auto", dash: false }),
    ).toBe(false);
    expect(isZombieOnlineInput(null)).toBe(false);
  });
});

describe("online zombie-survival step", () => {
  it("routes each seat's input to its own survivor", () => {
    const withInput = createOnlineState({ seed: 99 });
    const control = createOnlineState({ seed: 99 });
    const player = withInput.run.players[1];
    if (!player) throw new Error("missing second survivor");
    const dx = Math.sign(300 - player.x) || 1;
    const dy = Math.sign(240 - player.y) || 1;

    stepOnline(withInput, [{ seat: 1, input: moveInput(dx, dy) }], 16);
    stepOnline(control, [], 16);

    expect(withInput.run.players[1]?.x).not.toBe(control.run.players[1]?.x);
    expect(withInput.run.players[0]).toEqual(control.run.players[0]);
  });

  it("casts a drafted ability from a seat input", () => {
    const state = createOnlineState({ seed: 17 });
    const player = state.run.players[0];
    if (!player) throw new Error("missing first survivor");
    player.abilities = ["ground-slam"];
    const input: ZombieOnlineInput = {
      type: "move",
      mx: 0,
      my: 0,
      aim: null,
      atk: false,
      aimMode: "auto",
      dash: false,
      cast: 0,
    };
    stepOnline(state, [{ seat: 0, input }], 16);
    expect(state.run.players[0]?.abilityCd["ground-slam"] ?? 0).toBeGreaterThan(0);
  });

  it("ignores unknown seats and malformed input", () => {
    const state = createOnlineState({ seed: 5 });
    const before = state.tick;
    stepOnline(
      state,
      [
        { seat: 9, input: moveInput(1, 0) },
        { seat: 0, input: { type: "bogus" } as unknown as ZombieOnlineInput },
        { seat: 1, input: { type: "move", mx: "fast" } as unknown as ZombieOnlineInput },
      ],
      16,
    );
    expect(state.run.players[0]?.input).toEqual(NO_INPUT);
    expect(state.run.players[1]?.input).toEqual(NO_INPUT);
    expect(state.tick).toBe(before + 1);
  });

  it("collects one draft pick per seat before applying them", () => {
    const state = createOnlineState({ seed: 3 });
    expect(cheatAction(state.run, "skip")).toBe(true);
    stepOnline(state, [], 16);
    expect(state.run.phase).toBe("draft");
    const first = state.run.draft?.options[0];
    const second = state.run.draft?.options[1];
    if (!first || !second) throw new Error("draft should offer three skills");

    stepOnline(state, [{ seat: 0, input: { type: "draft", skill: first } }], 16);
    expect(state.run.phase).toBe("draft");
    expect(state.run.players[0]?.skills[first] ?? 0).toBe(0);

    stepOnline(state, [{ seat: 1, input: { type: "draft", skill: second } }], 16);
    expect(state.run.phase).toBe("fight");
    expect(state.run.players[0]?.skills[first] ?? 0).toBe(1);
    expect(state.run.players[1]?.skills[second] ?? 0).toBe(1);
  });

  it("hands a cleared level to the next one after both picks", () => {
    const state = createOnlineState({ seed: 11 });
    stepOnline(state, [], 16);
    state.run.waveIndex = state.run.levelDef.waves.length - 1;
    state.run.zombies = [];
    state.run.spawnQueue = [];
    stepOnline(state, [], 16);
    expect(state.run.phase).toBe("draft");
    expect(state.run.clearedLevel).toBe(1);
    const first = state.run.draft?.options[0];
    const second = state.run.draft?.options[1];
    if (!first || !second) throw new Error("draft should offer three skills");

    stepOnline(state, [{ seat: 0, input: { type: "draft", skill: first } }], 16);
    stepOnline(state, [{ seat: 1, input: { type: "draft", skill: second } }], 16);

    expect(state.run.levelNum).toBe(2);
    expect(state.run.waveIndex).toBe(0);
    expect(state.run.phase).toBe("fight");
  });

  it("steps deterministically from the host's seeded RNG", () => {
    const a = createOnlineState({ seed: 42 });
    const b = createOnlineState({ seed: 42 });
    const perSeat: readonly SeatInput<ZombieOnlineInput>[] = [
      { seat: 0, input: moveInput(0.5, 0.2) },
      { seat: 1, input: moveInput(-0.3, 0.7) },
    ];
    for (let frame = 0; frame < 180; frame += 1) {
      stepOnline(a, perSeat, 16);
      stepOnline(b, perSeat, 16);
    }
    expect(a).toEqual(b);
    expect(a.run.zombies.length).toBeGreaterThan(0);
  });

  it("stops stepping once the run is over", () => {
    const state = createOnlineState({ seed: 4 });
    endRun(state.run, false, "test");
    const tick = state.tick;
    const score = state.run.score;
    stepOnline(state, [{ seat: 0, input: moveInput(1, 0) }], 16);
    expect(state.tick).toBe(tick);
    expect(state.run.score).toBe(score);
  });
});
