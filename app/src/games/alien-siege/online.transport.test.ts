/*
 * Alien Siege online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the shared room state and broadcasts JSON snapshots; the
 * guest sends PlayerActions and adopts snapshots. The clock is injected so
 * every fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import type { PlayerAction } from "./logic";
import {
  type AlienOnlineState,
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
): RealtimeSession<AlienOnlineState, PlayerAction> {
  return new RealtimeSession<AlienOnlineState, PlayerAction>({
    transport: mesh,
    isHost,
    seat,
    createState: () => createOnlineState(1),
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
  host: RealtimeSession<AlienOnlineState, PlayerAction>;
  guest: RealtimeSession<AlienOnlineState, PlayerAction>;
}

function makeHarness(): Harness {
  const hub = createTestMesh(1);
  const guestMesh = hub.guests[0];
  if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
  const clock: Clock = { now: 0 };
  return {
    hub,
    clock,
    host: makeSession(hub.host, true, 0, clock),
    guest: makeSession(guestMesh, false, 1, clock),
  };
}

describe("alien-siege online transport", () => {
  it("steps on the host and mirrors snapshots to the guest", () => {
    const { clock, host, guest } = makeHarness();
    host.start();
    guest.start();
    for (let at = 16; at <= 448; at += 16) {
      clock.now = at;
      host.update();
      guest.update();
    }
    expect(host.state.game.tick).toBeGreaterThan(0);
    expect(serializeOnlineState(guest.state)).toBe(serializeOnlineState(host.state));
  });

  it("applies a guest action on the next host step", () => {
    const { clock, host, guest } = makeHarness();
    host.start();
    guest.start();

    guest.sendInput({ t: "chat", m: 0 });
    expect(host.state.game.msg.text).not.toContain("P2:");

    clock.now = 16;
    host.update();
    expect(host.state.game.msg.text).toContain("P2:");

    for (let at = 32; at <= 112; at += 16) {
      clock.now = at;
      host.update();
      guest.update();
    }
    expect(guest.state.game.msg.text).toContain("P2:");
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const { hub, clock, host } = makeHarness();
    host.start();
    const guestMesh = hub.guests[0];
    if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
    const message = host.state.game.msg.id;

    guestMesh.send({ t: "input", seat: 9, seq: 1, data: { t: "chat", m: 0 } });
    guestMesh.send({ t: "input", seat: 0, seq: 2, data: null });
    guestMesh.send({ t: "input", seat: 0, seq: 3, data: { t: "cheat", c: "res" } });
    guestMesh.send({ t: "input", seat: -1, seq: 4, data: { t: "order", ids: 5 } });
    guestMesh.send({ t: "event", name: "unknown-event" });

    expect(() => {
      clock.now = 16;
      host.update();
    }).not.toThrow();
    expect(host.state.game.msg.id).toBe(message);
    expect(host.state.game.cheated).toBe(0);
  });

  it("never advances the simulation on the guest", () => {
    const { clock, guest } = makeHarness();
    guest.start();
    const before = serializeOnlineState(guest.state);
    clock.now = 16;
    guest.update();
    expect(serializeOnlineState(guest.state)).toBe(before);
  });

  it("catches a reconnecting guest up from the next snapshot", () => {
    const { hub, clock, host, guest } = makeHarness();
    host.start();
    guest.start();
    for (let at = 16; at <= 320; at += 16) {
      clock.now = at;
      host.update();
      guest.update();
    }
    guest.close();

    const guestMesh = hub.guests[0];
    if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
    const late = makeSession(guestMesh, false, 1, clock);
    late.start();
    expect(late.state.game.tick).toBe(0);

    for (let at = 336; at <= 480; at += 16) {
      clock.now = at;
      host.update();
      late.update();
      if (serializeOnlineState(late.state) === serializeOnlineState(host.state)) break;
    }
    expect(late.state.game.tick).toBeGreaterThan(0);
    expect(serializeOnlineState(late.state)).toBe(serializeOnlineState(host.state));
  });
});
