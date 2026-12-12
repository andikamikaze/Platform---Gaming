/*
 * Pong online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the shared game definition and broadcasts snapshots; the
 * guest sends inputs and adopts snapshots. The clock is injected so every
 * fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import { NO_INPUT, type PongInput, type PongState } from "./logic";
import { PongSession } from "./session";

interface PongDefinition {
  readonly stepMs: number;
  readonly snapshotEveryMs: number;
  serialize(state: PongState): string;
  deserialize(data: unknown): PongState;
}

/** Shared by both seats, like the game module each client loads. */
const DEFINITION: PongDefinition = {
  stepMs: 16,
  snapshotEveryMs: 100,
  serialize: (state) => JSON.stringify(state),
  deserialize: (data) => {
    if (typeof data !== "string") throw new TypeError("Pong snapshot must be encoded JSON");
    return JSON.parse(data) as PongState;
  },
};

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
  session: PongSession;
  clock: TestClock;
  states: PongState[];
}

function createLoop(options: LoopOptions): RealtimeSession<PongState, PongInput> {
  const lastInputs = new Map<number, PongInput>();
  return new RealtimeSession<PongState, PongInput>({
    transport: options.transport,
    isHost: options.isHost,
    seat: options.seat,
    createState: () => options.session.state,
    step: (_state, inputs, dtMs) => {
      for (const entry of inputs) lastInputs.set(entry.seat, entry.input);
      options.session.advance(
        dtMs / 1000,
        lastInputs.get(0) ?? NO_INPUT,
        lastInputs.get(1) ?? NO_INPUT,
      );
      return options.session.state;
    },
    serialize: DEFINITION.serialize,
    deserialize: DEFINITION.deserialize,
    onState: (state) => {
      options.states.push(state);
      if (!options.isHost) options.session.applyOnlineState(state);
    },
    stepMs: DEFINITION.stepMs,
    snapshotEveryMs: DEFINITION.snapshotEveryMs,
    now: options.clock.now,
  });
}

interface TransportPair {
  mesh: TestMeshHub;
  clock: TestClock;
  host: RealtimeSession<PongState, PongInput>;
  guest: RealtimeSession<PongState, PongInput>;
  hostSession: PongSession;
  guestSession: PongSession;
  hostStates: PongState[];
  guestStates: PongState[];
}

function createPair(): TransportPair {
  const mesh = createTestMesh(1);
  const clock = new TestClock();
  const hostSession = new PongSession({}, { random: () => 0.2 });
  const guestSession = new PongSession({}, { random: () => 0.2 });
  const hostStates: PongState[] = [];
  const guestStates: PongState[] = [];
  const host = createLoop({
    transport: mesh.host,
    isHost: true,
    seat: 0,
    session: hostSession,
    clock,
    states: hostStates,
  });
  const guestMesh = mesh.guests[0];
  if (!guestMesh) throw new Error("test mesh should have one guest");
  const guest = createLoop({
    transport: guestMesh,
    isHost: false,
    seat: 1,
    session: guestSession,
    clock,
    states: guestStates,
  });
  return { mesh, clock, host, guest, hostSession, guestSession, hostStates, guestStates };
}

describe("pong online transport", () => {
  it("replicates host state to the guest through snapshots", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    for (let step = 1; step <= 7; step += 1) {
      pair.host.update(pair.clock.advance(DEFINITION.stepMs));
    }

    expect(pair.hostStates).toHaveLength(1);
    expect(pair.guestStates).toHaveLength(0);

    pair.guest.update();

    expect(pair.guestStates).toHaveLength(1);
    expect(pair.guest.state).toEqual(
      DEFINITION.deserialize(DEFINITION.serialize(pair.host.state)),
    );
    expect(pair.guestSession.state).toEqual(pair.hostSession.state);
  });

  it("applies a guest input on the next host step", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    const rightBefore = pair.hostSession.state.pads.right;
    const leftBefore = pair.hostSession.state.pads.left;
    const sent = pair.mesh.sent();

    pair.guest.sendInput({ dir: 1, y: null });
    expect(pair.mesh.sent()).toBe(sent + 1);

    pair.host.update(pair.clock.advance(DEFINITION.stepMs));

    expect(pair.hostSession.state.pads.right).toBeGreaterThan(rightBefore);
    expect(pair.hostSession.state.pads.left).toBe(leftBefore);
  });

  it("ignores unknown seats and malformed inputs without throwing", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    const leftBefore = pair.hostSession.state.pads.left;
    const rightBefore = pair.hostSession.state.pads.right;
    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");

    expect(() => {
      guestMesh.send({ t: "input", seat: 9, seq: 1, data: { dir: 1, y: null } });
      guestMesh.send({ t: "input", seat: 0, seq: 2, data: null });
      guestMesh.send({ t: "event", name: "unknown-event" });
      pair.host.update(pair.clock.advance(DEFINITION.stepMs));
    }).not.toThrow();

    expect(pair.hostSession.state.pads.left).toBe(leftBefore);
    expect(pair.hostSession.state.pads.right).toBe(rightBefore);
  });

  it("brings a late-joining guest up to date with the next snapshot", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    for (let step = 1; step <= 7; step += 1) {
      pair.host.update(pair.clock.advance(DEFINITION.stepMs));
    }
    pair.guest.update();
    expect(pair.guestStates).toHaveLength(1);

    pair.guest.close();
    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");
    const lateSession = new PongSession({}, { random: () => 0.8 });
    const lateStates: PongState[] = [];
    const late = createLoop({
      transport: guestMesh,
      isHost: false,
      seat: 1,
      session: lateSession,
      clock: pair.clock,
      states: lateStates,
    });
    late.start();

    for (let step = 8; step <= 14; step += 1) {
      pair.host.update(pair.clock.advance(DEFINITION.stepMs));
    }

    late.update();
    expect(lateStates).toHaveLength(1);
    expect(late.state).toEqual(pair.host.state);
    expect(lateSession.state).toEqual(pair.hostSession.state);
  });
});
