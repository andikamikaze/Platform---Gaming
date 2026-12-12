/*
 * Clash Royale online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the seeded arena and broadcasts snapshots; the guest sends
 * deploy intents and adopts snapshots. The clock is injected so every fixed
 * step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import {
  ONLINE_SEED,
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
  type ClashOnlineInput,
  type ClashOnlineState,
} from "./online";

const STEP_MS = 16;
const SNAPSHOT_MS = 100;
const TOP_Y = 200;
const BOTTOM_Y = 700;

class TestClock {
  private time = 0;

  now = (): number => this.time;

  advance(ms: number): number {
    this.time += ms;
    return this.time;
  }
}

interface LoopOptions {
  transport: MeshLike;
  isHost: boolean;
  seat: number;
  clock: TestClock;
  states: ClashOnlineState[];
}

function createLoop(options: LoopOptions): RealtimeSession<ClashOnlineState, ClashOnlineInput> {
  return new RealtimeSession<ClashOnlineState, ClashOnlineInput>({
    transport: options.transport,
    isHost: options.isHost,
    seat: options.seat,
    createState: () => createOnlineState(ONLINE_SEED),
    step: stepOnline,
    serialize: serializeOnlineState,
    deserialize: deserializeOnlineState,
    onState: (state) => {
      options.states.push(state);
    },
    stepMs: STEP_MS,
    snapshotEveryMs: SNAPSHOT_MS,
    now: options.clock.now,
  });
}

interface TransportPair {
  mesh: TestMeshHub;
  clock: TestClock;
  host: RealtimeSession<ClashOnlineState, ClashOnlineInput>;
  guest: RealtimeSession<ClashOnlineState, ClashOnlineInput>;
  hostStates: ClashOnlineState[];
  guestStates: ClashOnlineState[];
}

function createPair(): TransportPair {
  const mesh = createTestMesh(1);
  const clock = new TestClock();
  const hostStates: ClashOnlineState[] = [];
  const guestStates: ClashOnlineState[] = [];
  const host = createLoop({ transport: mesh.host, isHost: true, seat: 0, clock, states: hostStates });
  const guestMesh = mesh.guests[0];
  if (!guestMesh) throw new Error("test mesh should have one guest");
  const guest = createLoop({ transport: guestMesh, isHost: false, seat: 1, clock, states: guestStates });
  return { mesh, clock, host, guest, hostStates, guestStates };
}

/** RNG closures differ per peer, so compare the JSON wire snapshot instead. */
function wire(state: ClashOnlineState): unknown {
  return serializeOnlineState(state);
}

describe("clash-royale online transport", () => {
  it("replicates host state to the guest through snapshots", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    for (let step = 1; step <= 7; step += 1) {
      pair.host.update(pair.clock.advance(STEP_MS));
    }

    expect(pair.hostStates).toHaveLength(1);
    expect(pair.guestStates).toHaveLength(0);

    pair.guest.update();

    expect(pair.guestStates).toHaveLength(1);
    expect(serializeOnlineState(pair.guest.state)).toEqual(serializeOnlineState(pair.host.state));
  });

  it("applies a guest deploy on the next host step", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    pair.host.state.match.botElixir = 10;
    const cardId = pair.host.state.match.botHand[0];
    if (!cardId) throw new Error("enemy hand is empty");
    const effects = pair.host.state.match.effects.length;
    const sent = pair.mesh.sent();

    pair.guest.sendInput({ cardId, x: 270, y: TOP_Y });
    expect(pair.mesh.sent()).toBe(sent + 1);

    pair.host.update(pair.clock.advance(STEP_MS));

    expect(pair.host.state.match.botElixir).toBeLessThan(10);
    expect(pair.host.state.match.effects.length).toBeGreaterThan(effects);
  });

  it("applies the host's own deploy locally without using the mesh", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    pair.host.state.match.elixir = 10;
    const cardId = pair.host.state.match.hand[0];
    if (!cardId) throw new Error("player hand is empty");
    const effects = pair.host.state.match.effects.length;
    const sent = pair.mesh.sent();

    pair.host.sendInput({ cardId, x: 270, y: BOTTOM_Y });
    expect(pair.mesh.sent()).toBe(sent);

    pair.host.update(pair.clock.advance(STEP_MS));

    expect(pair.host.state.match.elixir).toBeLessThan(10);
    expect(pair.host.state.match.effects.length).toBeGreaterThan(effects);
  });

  it("ignores unknown seats and malformed inputs without throwing", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    const hand = pair.host.state.match.botHand.slice();
    const effects = pair.host.state.match.effects.length;
    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");

    expect(() => {
      guestMesh.send({ t: "input", seat: 9, seq: 1, data: { cardId: hand[0], x: 270, y: TOP_Y } });
      guestMesh.send({ t: "input", seat: 1, seq: 2, data: null });
      guestMesh.send({
        t: "input",
        seat: 1,
        seq: 3,
        data: { cardId: "not-a-card", x: 270, y: TOP_Y },
      });
      guestMesh.send({ t: "event", name: "unknown-event" });
      pair.host.update(pair.clock.advance(STEP_MS));
    }).not.toThrow();

    expect(pair.host.state.match.botHand).toEqual(hand);
    expect(pair.host.state.match.effects.length).toBe(effects);
  });

  it("brings a late-joining guest up to date with the next snapshot", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    for (let step = 1; step <= 7; step += 1) {
      pair.host.update(pair.clock.advance(STEP_MS));
    }
    pair.guest.update();
    expect(pair.guestStates).toHaveLength(1);

    pair.guest.close();
    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");
    const lateStates: ClashOnlineState[] = [];
    const late = createLoop({
      transport: guestMesh,
      isHost: false,
      seat: 1,
      clock: pair.clock,
      states: lateStates,
    });
    late.start();

    for (let step = 8; step <= 14; step += 1) {
      pair.host.update(pair.clock.advance(STEP_MS));
    }

    late.update();
    expect(lateStates).toHaveLength(1);
    expect(wire(late.state)).toEqual(wire(pair.host.state));
  });
});
