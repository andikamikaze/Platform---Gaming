/*
 * Arena Battle online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the shared definition and broadcasts snapshots; the guest
 * sends seat inputs and adopts snapshots. The clock is injected so every fixed
 * step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh } from "../../core/rooms/testing-mesh";
import {
  NO_ONLINE_INPUT,
  type ArenaOnlineInput,
  type ArenaOnlineState,
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
} from "./online";

interface Clock {
  now: number;
}

interface Harness {
  session: RealtimeSession<ArenaOnlineState, ArenaOnlineInput>;
  states: ArenaOnlineState[];
}

function makeSession(mesh: MeshLike, isHost: boolean, seat: number, clock: Clock): Harness {
  const states: ArenaOnlineState[] = [];
  const session = new RealtimeSession<ArenaOnlineState, ArenaOnlineInput>({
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

function playingHost(host: Harness): void {
  host.session.state.match.phase = "play";
  host.session.state.match.phaseT = 0;
}

describe("arena battle online transport", () => {
  it("host steps and the guest receives matching snapshots", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    advance(clock, host, 112);
    for (let i = 0; i < 8; i += 1) guest.session.update();

    const latest = host.states[host.states.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(serializeOnlineState(guest.session.state)).toEqual(serializeOnlineState(latest));
    expect(guest.session.state.match.players).toEqual(host.session.state.match.players);
  });

  it("applies a guest input on the next host step", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);
    playingHost(host);

    const fighter = host.session.state.match.players[1];
    if (!fighter) throw new Error("online state should have a guest fighter");
    const before = fighter.x;

    guest.session.sendInput({ ...NO_ONLINE_INPUT, mx: -1 });
    clock.now += 16;
    host.session.update();

    expect(fighter.x).toBeLessThan(before);
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    makeSession(guestMeshOf(mesh), false, 1, clock);
    playingHost(host);

    const guest = guestMeshOf(mesh);
    guest.send({ t: "input", seat: 9, seq: 1, data: { ...NO_ONLINE_INPUT, mx: -1 } });
    guest.send({ t: "input", seat: 1, seq: 2, data: { mx: "left" } });
    guest.send({ t: "input", seat: 1, seq: 3, data: null });
    clock.now += 16;
    expect(() => host.session.update()).not.toThrow();

    const fighter = host.session.state.match.players[1];
    if (!fighter) throw new Error("online state should have a guest fighter");
    expect(fighter.vx).toBe(0);
  });

  it("lets a late guest catch up from the next snapshot", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    advance(clock, host, 800);

    const late = makeSession(guestMeshOf(mesh), false, 1, clock);
    expect(serializeOnlineState(late.session.state)).toEqual(serializeOnlineState(createOnlineState()));

    advance(clock, host, 200);
    for (let i = 0; i < 8; i += 1) late.session.update();

    const latest = host.states[host.states.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(serializeOnlineState(late.session.state)).toEqual(serializeOnlineState(latest));
    expect(serializeOnlineState(late.session.state)).not.toEqual(
      serializeOnlineState(createOnlineState()),
    );
  });
});
