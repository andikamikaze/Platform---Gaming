import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh } from "../../core/rooms/testing-mesh";
import type { Dir } from "./logic";
import {
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
  type SnakeOnlineInput,
  type SnakeOnlineState,
} from "./online";

interface Clock {
  now: number;
}

interface Harness {
  session: RealtimeSession<SnakeOnlineState, SnakeOnlineInput>;
  states: SnakeOnlineState[];
}

function makeSession(mesh: MeshLike, isHost: boolean, seat: number, clock: Clock): Harness {
  const states: SnakeOnlineState[] = [];
  const session = new RealtimeSession<SnakeOnlineState, SnakeOnlineInput>({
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

function perpendicular(dir: Dir): Dir {
  return dir === "U" || dir === "D" ? "L" : "U";
}

function guestMeshOf(mesh: ReturnType<typeof createTestMesh>): MeshLike {
  const guest = mesh.guests[0];
  if (!guest) throw new Error("test mesh has no guest");
  return guest;
}

describe("online snake transport", () => {
  it("host steps and the guest receives snapshots matching the host state", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    advance(clock, host, 500);
    for (let i = 0; i < 8; i += 1) guest.session.update();

    const latest = host.states[host.states.length - 1];
    expect(guest.states.length).toBeGreaterThan(0);
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(guest.session.state).toEqual(latest);
    expect(guest.session.state.snakes).toEqual(host.session.state.snakes);
  });

  it("applies guest input on the next host step", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);

    advance(clock, host, 3200);
    const turn = perpendicular(host.session.state.dirs[1]);
    guest.session.sendInput({ type: "dir", dir: turn });
    advance(clock, host, 300);

    expect(host.session.state.dirs[1]).toBe(turn);
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);
    makeSession(guestMeshOf(mesh), false, 1, clock);

    advance(clock, host, 3200);
    const guest = guestMeshOf(mesh);
    const before = host.session.state.dirs[1];
    guest.send({ t: "input", seat: 9, seq: 1, data: { type: "dir", dir: "U" } });
    guest.send({ t: "input", seat: 1, seq: 2, data: { type: "dir", dir: "X" } });
    guest.send({ t: "input", seat: 1, seq: 3, data: null });
    advance(clock, host, 300);

    expect(host.session.state.dirs[1]).toBe(before);
    expect(host.session.state.over).toBe(false);
  });

  it("lets a late guest catch up from the next snapshot", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeSession(mesh.host, true, 0, clock);

    advance(clock, host, 800);
    const guest = makeSession(guestMeshOf(mesh), false, 1, clock);
    expect(guest.session.state).toEqual(createOnlineState());

    advance(clock, host, 200);
    for (let i = 0; i < 8; i += 1) guest.session.update();

    const latest = host.states[host.states.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(guest.session.state).toEqual(latest);
    expect(guest.session.state).not.toEqual(createOnlineState());
  });
});
