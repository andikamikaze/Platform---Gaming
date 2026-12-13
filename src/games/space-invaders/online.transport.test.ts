import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import {
  type InvaderInput,
  type InvaderOnlineState,
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
} from "./online";

interface Clock {
  now: number;
}

function makeSession(
  mesh: MeshLike,
  isHost: boolean,
  seat: number,
  clock: Clock,
  seed: number,
): RealtimeSession<InvaderOnlineState, InvaderInput> {
  return new RealtimeSession<InvaderOnlineState, InvaderInput>({
    transport: mesh,
    isHost,
    seat,
    createState: () => createOnlineState({ levelIndex: 1, seed }),
    step: stepOnline,
    serialize: serializeOnlineState,
    deserialize: deserializeOnlineState,
    onState: () => undefined,
    now: () => clock.now,
    stepMs: 16,
    snapshotEveryMs: 100,
  });
}

interface Harness {
  hub: TestMeshHub;
  clock: Clock;
  host: RealtimeSession<InvaderOnlineState, InvaderInput>;
  guest: RealtimeSession<InvaderOnlineState, InvaderInput>;
}

function makeHarness(seed = 1234): Harness {
  const hub = createTestMesh(1);
  const guestMesh = hub.guests[0];
  if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
  const clock: Clock = { now: 0 };
  return {
    hub,
    clock,
    host: makeSession(hub.host, true, 0, clock, seed),
    guest: makeSession(guestMesh, false, 1, clock, seed),
  };
}

describe("space-invaders online transport", () => {
  it("steps on the host and mirrors snapshots to the guest", () => {
    const { clock, host, guest } = makeHarness();
    host.start();
    guest.start();
    for (let at = 16; at <= 448; at += 16) {
      clock.now = at;
      host.update();
      guest.update();
    }
    expect(host.state.tick).toBeGreaterThan(0);
    expect(guest.state).toEqual(host.state);
  });

  it("applies guest move and fire input on the next host step", () => {
    const { clock, host, guest } = makeHarness();
    const match = host.state.match;
    match.phase = "play";
    match.msgT = 0;
    match.first = 1;
    match.active = 1;
    match.turnIdx = 0;
    match.turnT = 999;
    match.slots[1].invuln = 0;
    match.slots[1].cd = 0;
    const startX = match.slots[1].x;

    host.start();
    guest.start();
    guest.sendInput({ move: 1, fire: true });
    expect(host.state.match.slots[1].x).toBe(startX);

    clock.now = 16;
    host.update();
    expect(host.state.match.slots[1].x).toBeGreaterThan(startX);
    expect(host.state.match.bullets.length).toBeGreaterThan(0);
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const { hub, clock, host } = makeHarness();
    const match = host.state.match;
    match.phase = "play";
    match.msgT = 0;
    match.active = 0;
    match.turnT = 999;
    match.slots[0].cd = 0;
    const startX = match.slots[0].x;
    host.start();

    const guestMesh = hub.guests[0];
    if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
    guestMesh.send({ t: "input", seat: 7, seq: 1, data: { move: 1, fire: true } });
    guestMesh.send({ t: "input", seat: 0, seq: 2, data: { move: 5, fire: "yes" } });
    guestMesh.send({ t: "input", seat: 0, seq: 3, data: null });
    guestMesh.send({ t: "input", seat: -1, seq: 4, data: { move: -1, fire: true } });

    clock.now = 16;
    host.update();
    expect(host.state.match.slots[0].x).toBe(startX);
    expect(host.state.match.bullets).toHaveLength(0);
  });

  it("catches a late guest up from the next snapshot", () => {
    const { hub, clock, host, guest } = makeHarness();
    host.start();
    guest.start();
    for (let at = 16; at <= 320; at += 16) {
      clock.now = at;
      host.update();
      guest.update();
    }

    const guestMesh = hub.guests[0];
    if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
    const late = makeSession(guestMesh, false, 1, clock, 1234);
    late.start();
    expect(late.state.tick).toBe(0);

    for (let at = 336; at <= 480; at += 16) {
      clock.now = at;
      host.update();
      late.update();
      if (late.state.tick === host.state.tick) break;
    }
    expect(late.state.tick).toBeGreaterThan(0);
    expect(late.state).toEqual(host.state);
  });
});
