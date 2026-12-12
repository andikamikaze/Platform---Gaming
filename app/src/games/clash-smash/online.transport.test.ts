/*
 * Clash Smash online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the authoritative arena and broadcasts snapshots; the guest
 * sends dash input and adopts snapshots. The clock is injected so every fixed
 * step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import { makeRng } from "./logic";
import { ClashSmashOnline } from "./online";
import { ClashSession } from "./session";

class TestClock {
  private time = 0;

  now = (): number => this.time;

  advance(ms: number): number {
    this.time += ms;
    return this.time;
  }
}

interface TransportPair {
  mesh: TestMeshHub;
  clock: TestClock;
  host: ClashSmashOnline;
  guest: ClashSmashOnline;
  hostSession: ClashSession;
  guestSession: ClashSession;
}

function makeSession(seed: number): ClashSession {
  return new ClashSession({}, { random: makeRng(seed) });
}

function createPair(): TransportPair {
  const mesh = createTestMesh(1);
  const clock = new TestClock();
  const hostSession = makeSession(1);
  const guestSession = makeSession(2);
  const guestMesh = mesh.guests[0];
  if (!guestMesh) throw new Error("test mesh should have one guest");
  const host = new ClashSmashOnline(hostSession, mesh.host, 0, true, "TEST01", {
    levelNum: 1,
    seed: 99,
  });
  const guest = new ClashSmashOnline(guestSession, guestMesh, 1, false, "TEST01", {
    levelNum: 1,
    seed: 99,
  });
  host.start();
  guest.start();
  return { mesh, clock, host, guest, hostSession, guestSession };
}

/** Advances the host clock in fixed steps (the scene calls update(time)). */
function runHost(pair: TransportPair, steps: number): void {
  for (let step = 0; step < steps; step += 1) pair.host.update(pair.clock.advance(16));
}

/** Run without the RNG closure, which is a fresh function on each peer. */
function runView(session: ClashSession): unknown {
  return JSON.parse(JSON.stringify(session.run));
}

describe("clash-smash online transport", () => {
  it("replicates host snapshots to the guest", () => {
    const pair = createPair();
    runHost(pair, 7);

    expect(pair.hostSession.run.time).toBeGreaterThan(0);
    expect(pair.guestSession.run.time).toBe(0);

    pair.guest.update(pair.clock.now());

    expect(pair.guest.state).toEqual(pair.host.state);
    expect(runView(pair.guestSession)).toEqual(runView(pair.hostSession));
  });

  it("applies a guest dash on the next host step", () => {
    const pair = createPair();
    expect(pair.hostSession.run.hero.dashing).toBe(false);

    pair.guest.sendDash(0, -1, 1);
    runHost(pair, 1);

    expect(pair.hostSession.run.hero.dashing).toBe(true);
  });

  it("keeps host dash input local instead of sending it over the mesh", () => {
    const pair = createPair();
    const sent = pair.mesh.sent();

    pair.host.sendDash(0, -1, 1);
    expect(pair.mesh.sent()).toBe(sent);

    runHost(pair, 1);
    expect(pair.hostSession.run.hero.dashing).toBe(true);
  });

  it("ignores unknown seats and malformed inputs without throwing", () => {
    const pair = createPair();
    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");

    expect(() => {
      guestMesh.send({ t: "input", seat: 9, seq: 1, data: { type: "dash", dx: 1, dy: 0, power: 1 } });
      guestMesh.send({ t: "input", seat: 0, seq: 2, data: null });
      guestMesh.send({ t: "input", seat: 1, seq: 3, data: { type: "dash", dx: Number.NaN, dy: 0, power: 1 } });
      guestMesh.send({ t: "event", name: "unknown-event" });
      runHost(pair, 1);
    }).not.toThrow();

    expect(pair.hostSession.run.hero.dashing).toBe(false);
  });

  it("brings a late guest up to date with the next snapshot", () => {
    const pair = createPair();
    runHost(pair, 7);
    pair.guest.update(pair.clock.now());

    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");
    pair.guest.destroy();
    runHost(pair, 7);

    const lateSession = makeSession(3);
    const late = new ClashSmashOnline(lateSession, guestMesh, 1, false, "TEST01", {
      levelNum: 1,
      seed: 1,
    });
    late.start();
    runHost(pair, 7);
    late.update(pair.clock.now());

    expect(late.state).toEqual(pair.host.state);
    expect(runView(lateSession)).toEqual(runView(pair.hostSession));
  });

  it("lets a guest restart the host-authoritative run", () => {
    const pair = createPair();
    runHost(pair, 7);
    pair.guest.update(pair.clock.now());
    expect(pair.hostSession.run.time).toBeGreaterThan(0);

    pair.guest.requestRestart();
    runHost(pair, 1);
    expect(pair.hostSession.run.time).toBe(0);
    expect(pair.host.state.tick).toBe(0);

    runHost(pair, 6);
    pair.guest.update(pair.clock.now());
    expect(pair.guest.state).toEqual(pair.host.state);
  });
});
