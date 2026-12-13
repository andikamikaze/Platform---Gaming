import { describe, expect, it } from "vitest";
import { RealtimeSession } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import { HIT_POINTS, hitWindow, type WaveEvent } from "./logic";
import {
  createOnlineState,
  deserializeOnline,
  serializeOnline,
  stepOnline,
  type WhackInput,
  type WhackOnlineState,
} from "./online";

interface Clock {
  now: number;
}

type Loop = RealtimeSession<WhackOnlineState, WhackInput>;

function guestMesh(hub: TestMeshHub) {
  const mesh = hub.guests[0];
  if (!mesh) throw new Error("expected one guest mesh");
  return mesh;
}

function makeHost(clock: Clock, hub: TestMeshHub, states: WhackOnlineState[]): Loop {
  return new RealtimeSession<WhackOnlineState, WhackInput>({
    transport: hub.host,
    isHost: true,
    seat: 0,
    createState: () => createOnlineState({ seats: 2 }),
    step: stepOnline,
    serialize: serializeOnline,
    deserialize: deserializeOnline,
    onState: (state) => states.push(state),
    now: () => clock.now,
    stepMs: 16,
    snapshotEveryMs: 100,
  });
}

function makeGuest(clock: Clock, hub: TestMeshHub, states: WhackOnlineState[]): Loop {
  return new RealtimeSession<WhackOnlineState, WhackInput>({
    transport: guestMesh(hub),
    isHost: false,
    seat: 1,
    createState: () => createOnlineState({ seats: 2 }),
    step: stepOnline,
    serialize: serializeOnline,
    deserialize: deserializeOnline,
    onState: (state) => states.push(state),
    now: () => clock.now,
    stepMs: 16,
    snapshotEveryMs: 100,
  });
}

function setup(clock: Clock) {
  const hub = createTestMesh(1);
  const hostStates: WhackOnlineState[] = [];
  const guestStates: WhackOnlineState[] = [];
  return {
    hub,
    hostStates,
    guestStates,
    host: makeHost(clock, hub, hostStates),
    guest: makeGuest(clock, hub, guestStates),
  };
}

function tick(clock: Clock, host: Loop, guest: Loop, ms = 16): void {
  clock.now += ms;
  host.update();
  guest.update();
}

function hostTick(clock: Clock, host: Loop, ms = 16): void {
  clock.now += ms;
  host.update();
}

function tickUntil(
  clock: Clock,
  host: Loop,
  guest: Loop,
  predicate: () => boolean,
  limit = 2000,
): void {
  let guard = 0;
  while (!predicate() && guard < limit) {
    tick(clock, host, guest);
    guard += 1;
  }
  if (!predicate()) throw new Error("condition not reached");
}

function requireEvent(event: WaveEvent | undefined): WaveEvent {
  if (!event) throw new Error("expected a wave event");
  return event;
}

describe("WhackAMole realtime transport", () => {
  it("host steps and the guest receives matching snapshots", () => {
    const clock: Clock = { now: 0 };
    const { host, guest, hostStates, guestStates } = setup(clock);
    host.start();
    guest.start();

    tick(clock, host, guest, 100);

    expect(host.state.tick).toBe(6);
    expect(hostStates).toHaveLength(1);
    expect(guestStates).toHaveLength(1);
    expect(guest.state).toEqual(host.state);
    expect(guest.state).not.toBe(host.state);
  });

  it("applies a guest whack on the next host step and scores the guest seat", () => {
    const clock: Clock = { now: 0 };
    const { host, guest } = setup(clock);
    host.start();
    guest.start();

    const mole = requireEvent(host.state.board.wave.events.find((event) => event.kind === "m"));
    const window = hitWindow(mole);
    tickUntil(clock, host, guest, () => host.state.board.elapsed >= window.start + 0.01);

    guest.sendInput({ hole: mole.hole });
    tick(clock, host, guest);

    expect(host.state.scores[1]).toBe(HIT_POINTS);
    expect(host.state.scores[0]).toBe(0);

    tickUntil(clock, host, guest, () => guest.state.scores[1] === HIT_POINTS);
    expect(guest.state).toEqual(host.state);
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const clock: Clock = { now: 0 };
    const { hub, host, guest } = setup(clock);
    host.start();
    guest.start();

    const mole = requireEvent(host.state.board.wave.events.find((event) => event.kind === "m"));
    const window = hitWindow(mole);
    tickUntil(clock, host, guest, () => host.state.board.elapsed >= window.start + 0.01);

    const scores = [...host.state.scores];
    const misses = host.state.board.waveMisses;
    const mesh = guestMesh(hub);
    mesh.send({ t: "input", seat: 7, seq: 1, data: { hole: mole.hole } });
    mesh.send({ t: "input", seat: 1, seq: 2, data: { hole: 99 } });
    mesh.send({ t: "input", seat: 1, seq: 3, data: "nope" });
    mesh.send({ t: "input", seat: 1, seq: 4, data: null });
    tick(clock, host, guest);

    expect(host.state.scores).toEqual(scores);
    expect(host.state.board.waveMisses).toBe(misses);
  });

  it("lets a late guest catch up from the next snapshot", () => {
    const clock: Clock = { now: 0 };
    const { hub, host } = setup(clock);
    host.start();

    hostTick(clock, host, 100);
    hostTick(clock, host, 100);

    const guestStates: WhackOnlineState[] = [];
    const late = makeGuest(clock, hub, guestStates);
    late.start();

    tick(clock, host, late, 100);

    expect(guestStates).toHaveLength(1);
    expect(late.state.tick).toBe(host.state.tick);
    expect(late.state.tick).toBeGreaterThan(6);
    expect(late.state).toEqual(host.state);
  });
});
