/*
 * Stickman War online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the shared duel definition and broadcasts snapshots; the
 * guest sends recruit intents and adopts snapshots. The clock is injected so
 * every fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh } from "../../core/rooms/testing-mesh";
import {
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
  type StickmanOnlineInput,
  type StickmanOnlineState,
} from "./online";

interface Clock {
  now: number;
}

interface Harness {
  session: RealtimeSession<StickmanOnlineState, StickmanOnlineInput>;
  states: StickmanOnlineState[];
}

function makeSession(mesh: MeshLike, isHost: boolean, seat: number, clock: Clock): Harness {
  const states: StickmanOnlineState[] = [];
  const session = new RealtimeSession<StickmanOnlineState, StickmanOnlineInput>({
    transport: mesh,
    isHost,
    seat,
    createState: () => createOnlineState(),
    step: stepOnline,
    serialize: serializeOnlineState,
    deserialize: deserializeOnlineState,
    onState: (state) => states.push(state),
    stepMs: 16,
    snapshotEveryMs: 100,
    now: () => clock.now,
  });
  session.start();
  return { session, states };
}

/** Advances the shared clock in fixed steps and ticks the host each step. */
function advance(clock: Clock, host: Harness, ms: number): void {
  const target = clock.now + ms;
  while (clock.now < target) {
    clock.now = Math.min(target, clock.now + 16);
    host.session.update();
  }
}

function guestMeshOf(mesh: ReturnType<typeof createTestMesh>): MeshLike {
  const guest = mesh.guests[0];
  if (!guest) throw new Error("test mesh has no guest");
  return guest;
}

function latest(states: StickmanOnlineState[]): StickmanOnlineState {
  const state = states[states.length - 1];
  if (!state) throw new Error("expected at least one snapshot");
  return state;
}

describe("stickman-war online transport", () => {
  it("host steps and the guest receives snapshots matching the host state", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    host.session.sendInput({ type: "start" });
    advance(clock, host, 500);
    for (let i = 0; i < 8; i += 1) guest.session.update();

    const last = latest(host.states);
    expect(guest.session.state).toEqual(last);
    expect(guest.session.state.sim.phase).toBe("play");
    expect(guest.session.state.sim.units).toEqual(last.sim.units);
  });

  it("applies a guest recruit to the guest army on the host", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    host.session.sendInput({ type: "start" });
    advance(clock, host, 200);
    const goldBefore = host.session.state.sim.gold[1];
    const guestUnitsBefore = host.session.state.sim.units.filter((unit) => unit.army === 1).length;

    guest.session.sendInput({ type: "buy", key: "shield" });
    advance(clock, host, 16);

    expect(host.session.state.sim.gold[1]).toBeLessThan(goldBefore);
    expect(host.session.state.sim.units.filter((unit) => unit.army === 1)).toHaveLength(
      guestUnitsBefore + 1,
    );
    expect(host.session.state.sim.units.some((unit) => unit.army === 1 && unit.key === "shield")).toBe(true);
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    makeSession(guestMeshOf(mesh), false, 1, clock);

    const guest = guestMeshOf(mesh);
    guest.send({ t: "input", seat: 9, seq: 1, data: { type: "start" } });
    guest.send({ t: "input", seat: 1, seq: 2, data: { type: "buy", key: "dragon" } });
    guest.send({ t: "input", seat: 1, seq: 3, data: null });
    advance(clock, host, 300);

    expect(host.session.state.sim.phase).toBe("ready");
    expect(host.session.state.sim.units).toHaveLength(0);
    expect(host.session.state.sim.gold).toEqual([60, 60]);
  });

  it("lets a late guest catch up from the next snapshot", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    host.session.sendInput({ type: "start" });
    advance(clock, host, 800);

    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);
    expect(guest.session.state).toEqual(createOnlineState());

    advance(clock, host, 200);
    for (let i = 0; i < 8; i += 1) guest.session.update();

    expect(guest.session.state).toEqual(latest(host.states));
    expect(guest.session.state).not.toEqual(createOnlineState());
  });

  it("reconnects mid-match with the latest state and keeps playing", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);
    host.session.sendInput({ type: "start" });
    advance(clock, host, 500);
    for (let i = 0; i < 8; i += 1) guest.session.update();

    guest.session.close();
    advance(clock, host, 300);

    const reconnected = makeSession(guestMeshOf(mesh), false, 1, clock);
    advance(clock, host, 200);
    for (let i = 0; i < 8; i += 1) reconnected.session.update();

    expect(reconnected.session.state).toEqual(latest(host.states));

    const goldBefore = host.session.state.sim.gold[1];
    reconnected.session.sendInput({ type: "buy", key: "sword" });
    advance(clock, host, 16);
    expect(host.session.state.sim.gold[1]).toBeLessThan(goldBefore);
  });
});
