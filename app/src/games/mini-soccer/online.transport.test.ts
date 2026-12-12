/*
 * Mini Soccer online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the shared game definition and broadcasts snapshots; the
 * guest sends inputs and adopts snapshots. The clock is injected so every
 * fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh } from "../../core/rooms/testing-mesh";
import {
  createOnlineState,
  deserializeOnlineState,
  seatPlayerIndex,
  serializeOnlineState,
  stepOnline,
  type SoccerOnlineInput,
  type SoccerOnlineState,
} from "./online";

interface Clock {
  now: number;
}

interface Harness {
  session: RealtimeSession<SoccerOnlineState, SoccerOnlineInput>;
  states: SoccerOnlineState[];
}

function makeSession(mesh: MeshLike, isHost: boolean, seat: number, clock: Clock): Harness {
  const states: SoccerOnlineState[] = [];
  const session = new RealtimeSession<SoccerOnlineState, SoccerOnlineInput>({
    transport: mesh,
    isHost,
    seat,
    createState: () => createOnlineState(2),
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

function latest(harness: Harness): SoccerOnlineState {
  const state = harness.states[harness.states.length - 1];
  if (!state) throw new Error("host has not emitted a snapshot");
  return state;
}

describe("online mini-soccer transport", () => {
  it("host steps and the guest snapshot matches the host state", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    advance(clock, host, 500);
    for (let i = 0; i < 8; i += 1) guest.session.update();

    expect(guest.states.length).toBeGreaterThan(0);
    expect(guest.session.state).toEqual(latest(host));
    expect(guest.session.state.match.players).toEqual(host.session.state.match.players);
  });

  it("applies a guest input on the next host step", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    advance(clock, host, 3000);
    expect(host.session.state.match.phase).toBe("play");

    const index = seatPlayerIndex(host.session.state.match, 1);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(host.session.state.match.players[index]?.stun).toBe(0);

    guest.session.sendInput({ type: "move", x: 0, y: 1 });
    advance(clock, host, 16);

    const player = host.session.state.match.players[index];
    expect(player?.fx).toBeCloseTo(0);
    expect(player?.fy).toBeCloseTo(1);
  });

  it("ignores unknown seats and malformed input without throwing", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    makeSession(guestMeshOf(mesh), false, 1, clock);
    const guestMesh = guestMeshOf(mesh);
    const before = host.session.state.match.players.map((player) => ({ ...player }));

    expect(() => {
      guestMesh.send({ t: "input", seat: 9, seq: 1, data: { type: "move", x: 1, y: 0 } });
      guestMesh.send({ t: "input", seat: 1, seq: 2, data: { type: "kick", charge: Number.NaN } });
      guestMesh.send({ t: "input", seat: 1, seq: 3, data: null });
      guestMesh.send({ t: "input", seat: 1, seq: 4, data: "slide" });
      advance(clock, host, 16);
    }).not.toThrow();

    expect(host.session.state.match.players).toEqual(before);
    expect(host.session.state.over).toBe(false);
  });

  it("brings a late guest up to date with the next snapshot", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);

    advance(clock, host, 800);
    const late = makeSession(guestMeshOf(mesh), false, 1, clock);
    expect(late.session.state).toEqual(createOnlineState(2));

    advance(clock, host, 200);
    for (let i = 0; i < 8; i += 1) late.session.update();

    expect(late.session.state).toEqual(latest(host));
    expect(late.session.state).not.toEqual(createOnlineState(2));
  });
});
