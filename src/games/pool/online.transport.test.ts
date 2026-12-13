/*
 * Pool online transport: RealtimeSession over the in-memory star mesh.
 * The host runs the shared fixed-step physics and broadcasts snapshots; the
 * guest sends shots and adopts snapshots. The clock is injected so every
 * fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import {
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
  type PoolOnlineInput,
  type PoolOnlineState,
} from "./online";

interface Clock {
  now: number;
}

interface Harness {
  session: RealtimeSession<PoolOnlineState, PoolOnlineInput>;
  states: PoolOnlineState[];
}

function makeSession(
  mesh: MeshLike,
  isHost: boolean,
  seat: 0 | 1,
  clock: Clock,
  initial?: PoolOnlineState,
): Harness {
  const states: PoolOnlineState[] = [];
  const session = new RealtimeSession<PoolOnlineState, PoolOnlineInput>({
    transport: mesh,
    isHost,
    seat,
    createState: () =>
      initial ? deserializeOnlineState(serializeOnlineState(initial)) : createOnlineState(),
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

function guestMeshOf(mesh: TestMeshHub): MeshLike {
  const guest = mesh.guests[0];
  if (!guest) throw new Error("test mesh has no guest");
  return guest;
}

/** Drains the snapshot queue (RealtimeSession keeps at most eight). */
function drain(guest: Harness): void {
  for (let index = 0; index < 8; index += 1) guest.session.update();
}

describe("online pool transport", () => {
  it("host steps and the guest receives a matching snapshot", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    advance(clock, host, 500);
    drain(guest);

    const latest = host.states[host.states.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(guest.states.length).toBeGreaterThan(0);
    expect(guest.session.state).toEqual(latest);
  });

  it("applies a guest shot on the next host step", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const initial: PoolOnlineState = { ...createOnlineState(), turn: 1 };
    const host = makeSession(mesh.host, true, 0, clock, initial);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock, initial);

    guest.session.sendInput({ angle: Math.PI, power: 0.3 });
    advance(clock, host, 16);

    expect(host.session.state.phase).toBe("shooting");
    const cue = host.session.state.balls.find((ball) => ball.n === 0);
    expect(cue?.vx).toBeLessThan(0);
  });

  it("ignores malformed and unknown-seat input without throwing", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const initial: PoolOnlineState = { ...createOnlineState(), turn: 1 };
    const host = makeSession(mesh.host, true, 0, clock, initial);
    makeSession(guestMeshOf(mesh), false, 1, clock, initial);

    const before = serializeOnlineState(host.session.state);
    const guest = guestMeshOf(mesh);
    expect(() => {
      guest.send({ t: "input", seat: 9, seq: 1, data: { angle: 0, power: 0.5 } });
      guest.send({ t: "input", seat: 1, seq: 2, data: null });
      guest.send({ t: "input", seat: 1, seq: 3, data: { angle: Number.NaN, power: 0.5 } });
      guest.send({ t: "event", name: "unknown-event" });
      advance(clock, host, 16);
    }).not.toThrow();

    expect(serializeOnlineState(host.session.state)).toEqual(before);
  });

  it("brings a late guest up to date with the next snapshot", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);

    host.session.sendInput({ angle: Math.PI, power: 0.4 });
    advance(clock, host, 800);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);
    expect(guest.session.state).toEqual(createOnlineState());

    advance(clock, host, 200);
    drain(guest);

    const latest = host.states[host.states.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(guest.session.state).toEqual(latest);
    expect(guest.session.state).not.toEqual(createOnlineState());
  });
});
