/*
 * Tennis online transport: RealtimeSession over the in-memory star mesh.
 * The host steps the shared simulation and broadcasts snapshots; the guest
 * sends inputs and adopts snapshots. The clock is injected so every fixed
 * step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh, type TestMeshHub } from "../../core/rooms/testing-mesh";
import {
  ONLINE_SNAPSHOT_MS,
  ONLINE_STEP_MS,
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
  type TennisOnlineInput,
  type TennisOnlineState,
} from "./online";

class TestClock {
  private time = 0;

  now = (): number => this.time;

  advance(ms: number): number {
    this.time += ms;
    return this.time;
  }
}

function createLoop(
  transport: MeshLike,
  isHost: boolean,
  seat: number,
  clock: TestClock,
  states: TennisOnlineState[],
  seed: number,
): RealtimeSession<TennisOnlineState, TennisOnlineInput> {
  return new RealtimeSession<TennisOnlineState, TennisOnlineInput>({
    transport,
    isHost,
    seat,
    createState: () => createOnlineState(seed),
    step: stepOnline,
    serialize: serializeOnlineState,
    deserialize: deserializeOnlineState,
    onState: (state) => states.push(state),
    stepMs: ONLINE_STEP_MS,
    snapshotEveryMs: ONLINE_SNAPSHOT_MS,
    now: clock.now,
  });
}

interface TransportPair {
  mesh: TestMeshHub;
  clock: TestClock;
  host: RealtimeSession<TennisOnlineState, TennisOnlineInput>;
  guest: RealtimeSession<TennisOnlineState, TennisOnlineInput>;
  hostStates: TennisOnlineState[];
  guestStates: TennisOnlineState[];
}

function createPair(): TransportPair {
  const mesh = createTestMesh(1);
  const clock = new TestClock();
  const guestMesh = mesh.guests[0];
  if (!guestMesh) throw new Error("test mesh should have one guest");
  const hostStates: TennisOnlineState[] = [];
  const guestStates: TennisOnlineState[] = [];
  const host = createLoop(mesh.host, true, 0, clock, hostStates, 0x1234);
  const guest = createLoop(guestMesh, false, 1, clock, guestStates, 0x9999);
  return { mesh, clock, host, guest, hostStates, guestStates };
}

describe("tennis online transport", () => {
  it("replicates host state to the guest through snapshots", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    for (let step = 1; step <= 7; step += 1) {
      pair.host.update(pair.clock.advance(ONLINE_STEP_MS));
    }

    expect(pair.hostStates).toHaveLength(1);
    expect(pair.guestStates).toHaveLength(0);

    pair.guest.update();

    expect(pair.guestStates).toHaveLength(1);
    expect(pair.guest.state).toEqual(pair.host.state);
    expect(pair.guest.state).toEqual(
      deserializeOnlineState(serializeOnlineState(pair.host.state)),
    );
  });

  it("applies a guest input on the next host step", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    pair.guest.sendInput({ type: "aim", aim: 0.4 });
    pair.host.update(pair.clock.advance(ONLINE_STEP_MS));

    expect(pair.host.state.players[1].aim).toBeCloseTo(0.4);
  });

  it("ignores unknown seats and malformed inputs without throwing", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");
    const left = pair.host.state.players[0].x;
    const right = pair.host.state.players[1].x;

    expect(() => {
      guestMesh.send({ t: "input", seat: 9, seq: 1, data: { type: "move", dx: 1, dy: 0 } });
      guestMesh.send({ t: "input", seat: 1, seq: 2, data: null });
      guestMesh.send({ t: "event", name: "unknown-event" });
      pair.host.update(pair.clock.advance(ONLINE_STEP_MS));
    }).not.toThrow();

    expect(pair.host.state.players[0].x).toBe(left);
    expect(pair.host.state.players[1].x).toBe(right);
  });

  it("brings a late-joining guest up to date with the next snapshot", () => {
    const pair = createPair();
    pair.host.start();
    pair.guest.start();

    for (let step = 1; step <= 7; step += 1) {
      pair.host.update(pair.clock.advance(ONLINE_STEP_MS));
    }
    pair.guest.update();
    expect(pair.guestStates).toHaveLength(1);

    pair.guest.close();
    const guestMesh = pair.mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");
    const lateStates: TennisOnlineState[] = [];
    const late = createLoop(guestMesh, false, 1, pair.clock, lateStates, 0xabcd);
    late.start();

    for (let step = 8; step <= 14; step += 1) {
      pair.host.update(pair.clock.advance(ONLINE_STEP_MS));
    }

    late.update();
    expect(lateStates).toHaveLength(1);
    expect(late.state).toEqual(pair.host.state);
  });
});
