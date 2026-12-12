/*
 * Transport-level test: two CityOnline controllers drive the real
 * RealtimeSession over the in-memory star mesh. The host steps the shared
 * simulation and broadcasts snapshots; the guest sends intents and adopts
 * snapshots. The clock is injected so every fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import type { MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh } from "../../core/rooms/testing-mesh";
import { CityOnline, type OnlineCityState } from "./online";

interface Clock {
  now: number;
}

function makeOnline(
  mesh: MeshLike,
  seat: 0 | 1,
  isHost: boolean,
  clock: Clock,
  states: OnlineCityState[],
): CityOnline {
  const online = new CityOnline(mesh, {
    seat,
    isHost,
    code: "TEST01",
    levelIndex: 1,
    now: () => clock.now,
    onState: (state) => states.push(state),
  });
  online.start();
  return online;
}

/** Advances the shared clock in fixed steps and ticks the host each step. */
function advance(clock: Clock, host: CityOnline, ms: number): void {
  const target = clock.now + ms;
  while (clock.now < target) {
    clock.now = Math.min(target, clock.now + 16);
    host.update();
  }
}

function guestMeshOf(mesh: ReturnType<typeof createTestMesh>): MeshLike {
  const guest = mesh.guests[0];
  if (!guest) throw new Error("test mesh has no guest");
  return guest;
}

describe("city-take-over online transport", () => {
  it("host steps and the guest receives snapshots matching the host state", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const hostStates: OnlineCityState[] = [];
    const guestStates: OnlineCityState[] = [];
    const host = makeOnline(mesh.host, 0, true, clock, hostStates);
    const guest = makeOnline(guestMeshOf(mesh), 1, false, clock, guestStates);

    advance(clock, host, 500);
    for (let i = 0; i < 8; i += 1) guest.update();

    const latest = hostStates[hostStates.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(guestStates.length).toBeGreaterThan(0);
    expect(guest.state).toEqual(latest);
    expect(guest.state.tick).toBeGreaterThan(0);
  });

  it("applies a guest action on the next host step", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeOnline(mesh.host, 0, true, clock, []);
    const guest = makeOnline(guestMeshOf(mesh), 1, false, clock, []);

    advance(clock, host, 200);
    guest.sendLocalInput({ type: "send", from: 1, to: 0, frac: 0.5 });
    advance(clock, host, 32);

    const troop = host.state.game.troops.find((entry) => entry.owner === 1);
    expect(troop).toBeDefined();
  });

  it("ignores unknown-seat and malformed input safely", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const host = makeOnline(mesh.host, 0, true, clock, []);
    makeOnline(guestMeshOf(mesh), 1, false, clock, []);

    advance(clock, host, 200);
    const guest = guestMeshOf(mesh);
    const before = host.state.game.b[1]?.rc ?? 0;
    guest.send({ t: "input", seat: 9, seq: 1, data: { type: "recruit", index: 0 } });
    guest.send({ t: "input", seat: 1, seq: 2, data: { type: "bogus" } });
    guest.send({ t: "input", seat: 1, seq: 3, data: null });
    advance(clock, host, 32);

    expect(host.state.game.b[1]?.rc).toBe(before);
    expect(host.state.game.troops).toHaveLength(0);
    expect(host.state.game.over).toBe(false);
  });

  it("lets a reconnecting guest catch up from the next snapshot", () => {
    const mesh = createTestMesh(1);
    const clock: Clock = { now: 0 };
    const hostStates: OnlineCityState[] = [];
    const host = makeOnline(mesh.host, 0, true, clock, hostStates);

    advance(clock, host, 800);
    const guestStates: OnlineCityState[] = [];
    let guest = makeOnline(guestMeshOf(mesh), 1, false, clock, guestStates);
    expect(guest.state).not.toEqual(host.state);

    guest.destroy();
    guest = makeOnline(guestMeshOf(mesh), 1, false, clock, guestStates);
    advance(clock, host, 200);
    for (let i = 0; i < 8; i += 1) guest.update();

    const latest = hostStates[hostStates.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(guest.state).toEqual(latest);
  });
});
