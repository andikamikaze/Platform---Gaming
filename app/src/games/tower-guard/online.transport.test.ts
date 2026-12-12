/*
 * Tower Guard online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the authoritative match and broadcasts snapshots; the guest
 * sends build/sell/ready intents and adopts snapshots. The clock is injected so
 * every fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import { TOWERS, type TowerGuardAction } from "./logic";
import {
  ONLINE_SNAPSHOT_MS,
  ONLINE_STEP_MS,
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
  type TowerGuardOnlineState,
} from "./online";

interface Clock {
  now: number;
}

function makeSession(
  mesh: MeshLike,
  isHost: boolean,
  seat: number,
  clock: Clock,
): RealtimeSession<TowerGuardOnlineState, TowerGuardAction> {
  return new RealtimeSession<TowerGuardOnlineState, TowerGuardAction>({
    transport: mesh,
    isHost,
    seat,
    createState: () => createOnlineState(1),
    step: stepOnline,
    serialize: serializeOnlineState,
    deserialize: deserializeOnlineState,
    onState: () => undefined,
    now: () => clock.now,
    stepMs: ONLINE_STEP_MS,
    snapshotEveryMs: ONLINE_SNAPSHOT_MS,
  });
}

interface Harness {
  hub: TestMeshHub;
  clock: Clock;
  host: RealtimeSession<TowerGuardOnlineState, TowerGuardAction>;
  guest: RealtimeSession<TowerGuardOnlineState, TowerGuardAction>;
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

describe("tower-guard online transport", () => {
  it("replicates host state to the guest through snapshots", () => {
    const { clock, host, guest } = makeHarness();
    host.start();
    guest.start();
    for (let at = ONLINE_STEP_MS; at <= 240; at += ONLINE_STEP_MS) {
      clock.now = at;
      host.update();
      guest.update();
    }
    expect(host.state.tick).toBeGreaterThan(0);
    expect(guest.state).toEqual(host.state);
  });

  it("applies a guest build on the next host step", () => {
    const { clock, host, guest } = makeHarness();
    host.state.match.turn = 1;
    host.state.match.firstSeat = 1;
    host.start();
    guest.start();
    const gold = host.state.match.gold[1];
    guest.sendInput({ type: "build", c: 2, r: 0, t: "arrow" });
    expect(host.state.match.towers).toHaveLength(0);
    clock.now = ONLINE_STEP_MS;
    host.update();
    expect(host.state.match.towers).toHaveLength(1);
    expect(host.state.match.towers[0]?.owner).toBe(1);
    expect(host.state.match.gold[1]).toBe(gold - TOWERS.arrow.cost);
  });

  it("applies the host's own build locally on the next step", () => {
    const { clock, host } = makeHarness();
    host.state.match.turn = 0;
    host.state.match.firstSeat = 0;
    host.start();
    host.sendInput({ type: "build", c: 2, r: 0, t: "arrow" });
    clock.now = ONLINE_STEP_MS;
    host.update();
    expect(host.state.match.towers).toHaveLength(1);
    expect(host.state.match.towers[0]?.owner).toBe(0);
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const { hub, clock, host } = makeHarness();
    host.start();
    const gold: [number, number] = [host.state.match.gold[0], host.state.match.gold[1]];
    const guestMesh = hub.guests[0];
    if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
    guestMesh.send({
      t: "input",
      seat: 7,
      seq: 1,
      data: { type: "build", c: 2, r: 0, t: "arrow" },
    });
    guestMesh.send({ t: "input", seat: 0, seq: 2, data: { type: "cheat", kind: "gold" } });
    guestMesh.send({ t: "input", seat: 0, seq: 3, data: null });
    guestMesh.send({ t: "event", name: "unknown-event" });
    clock.now = ONLINE_STEP_MS;
    host.update();
    expect(host.state.match.towers).toHaveLength(0);
    expect(host.state.match.gold).toEqual(gold);
  });

  it("keeps the guest on its last snapshot until a new one arrives", () => {
    const { clock, host, guest } = makeHarness();
    host.start();
    guest.start();
    clock.now = ONLINE_STEP_MS;
    host.update();
    guest.update();
    expect(guest.state.tick).toBe(0);
    clock.now = ONLINE_SNAPSHOT_MS + ONLINE_STEP_MS;
    host.update();
    guest.update();
    expect(guest.state).toEqual(host.state);
  });

  it("reconnects a late guest from the next snapshot", () => {
    const { hub, clock, host, guest } = makeHarness();
    host.start();
    guest.start();
    for (let at = ONLINE_STEP_MS; at <= 200; at += ONLINE_STEP_MS) {
      clock.now = at;
      host.update();
      guest.update();
    }

    const guestMesh = hub.guests[0];
    if (!guestMesh) throw new Error("Test mesh is missing its guest peer.");
    const late = makeSession(guestMesh, false, 1, clock);
    late.start();
    expect(late.state.tick).toBe(0);

    for (let at = 240; at <= 400; at += ONLINE_STEP_MS) {
      clock.now = at;
      host.update();
      late.update();
      if (late.state.tick === host.state.tick) break;
    }
    expect(late.state.tick).toBeGreaterThan(0);
    expect(late.state).toEqual(host.state);
  });
});
