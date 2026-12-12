/*
 * Zombie Survival online transport: RealtimeSession over the in-memory star
 * mesh, plus the ZombieOnline controller bridging the play session. The host
 * steps the co-op run and broadcasts snapshots; the guest sends inputs and
 * adopts snapshots. The clock is injected so every fixed step is deterministic.
 */
import { describe, expect, it } from "vitest";
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { createTestMesh } from "../../core/rooms/testing-mesh";
import { cheatAction, type RunState } from "./logic";
import {
  ZombieOnline,
  createOnlineState,
  deserializeOnlineState,
  serializeOnlineState,
  stepOnline,
  type ZombieOnlineInput,
  type ZombieOnlineState,
} from "./online";
import { ZombieSession } from "./session";

const SEED = 0x1234;

interface Clock {
  now: number;
}

interface Harness {
  session: RealtimeSession<ZombieOnlineState, ZombieOnlineInput>;
  states: ZombieOnlineState[];
}

function moveInput(mx: number, my: number, dash = false): ZombieOnlineInput {
  return { type: "move", mx, my, aim: null, atk: false, aimMode: "auto", dash };
}

function makeSession(mesh: MeshLike, isHost: boolean, seat: number, clock: Clock): Harness {
  const states: ZombieOnlineState[] = [];
  const session = new RealtimeSession<ZombieOnlineState, ZombieOnlineInput>({
    transport: mesh,
    isHost,
    seat,
    createState: () => createOnlineState({ levelIndex: 1, seed: SEED }),
    step: stepOnline,
    serialize: serializeOnlineState,
    deserialize: deserializeOnlineState,
    // Keep the snapshot exactly as a guest receives it: the host mutates its
    // live state in place, so the reference cannot be compared later.
    onState: (state) => states.push(deserializeOnlineState(serializeOnlineState(state))),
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

function createPair(): {
  mesh: ReturnType<typeof createTestMesh>;
  clock: Clock;
  host: Harness;
  guest: Harness;
  guestMesh: MeshLike;
} {
  const mesh = createTestMesh(1);
  const clock: Clock = { now: 0 };
  const guestMesh = mesh.guests[0];
  if (!guestMesh) throw new Error("test mesh should have one guest");
  return {
    mesh,
    clock,
    host: makeSession(mesh.host, true, 0, clock),
    guest: makeSession(guestMesh, false, 1, clock),
    guestMesh,
  };
}

function normalizedRun(run: RunState): RunState {
  return deserializeOnlineState(serializeOnlineState({ tick: 0, run })).run;
}

describe("zombie-survival online transport", () => {
  it("replicates host snapshots to the guest", () => {
    const pair = createPair();
    advance(pair.clock, pair.host, 500);
    for (let i = 0; i < 8; i += 1) pair.guest.session.update();

    expect(pair.guest.states.length).toBeGreaterThan(0);
    const latest = pair.host.states[pair.host.states.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(pair.guest.session.state).toEqual(latest);
    expect(pair.guest.session.state.run.players).toHaveLength(2);
  });

  it("applies guest movement on the next host step", () => {
    const pair = createPair();
    advance(pair.clock, pair.host, 300);
    const player = pair.host.session.state.run.players[1];
    if (!player) throw new Error("missing guest survivor");
    const beforeX = player.x;
    const dx = Math.sign(300 - player.x) || 1;
    const dy = Math.sign(240 - player.y) || 1;

    pair.guest.session.sendInput(moveInput(dx, dy));
    advance(pair.clock, pair.host, 32);

    expect(pair.host.session.state.run.players[1]?.x).not.toBe(beforeX);
  });

  it("ignores unknown seats and malformed inputs without throwing", () => {
    const pair = createPair();
    advance(pair.clock, pair.host, 200);
    const player = pair.host.session.state.run.players[1];
    if (!player) throw new Error("missing guest survivor");
    const beforeX = player.x;
    const beforeY = player.y;

    expect(() => {
      pair.guestMesh.send({ t: "input", seat: 9, seq: 1, data: moveInput(1, 0) });
      pair.guestMesh.send({ t: "input", seat: 1, seq: 2, data: null });
      pair.guestMesh.send({ t: "input", seat: 1, seq: 3, data: { type: "move", mx: "fast" } });
      pair.guestMesh.send({ t: "event", name: "unknown-event" });
      advance(pair.clock, pair.host, 64);
    }).not.toThrow();

    expect(pair.host.session.state.run.players[1]?.x).toBe(beforeX);
    expect(pair.host.session.state.run.players[1]?.y).toBe(beforeY);
  });

  it("brings a reconnecting guest up to date from the next snapshot", () => {
    const pair = createPair();
    advance(pair.clock, pair.host, 400);
    pair.guest.session.close();
    advance(pair.clock, pair.host, 200);

    const late = makeSession(pair.guestMesh, false, 1, pair.clock);
    advance(pair.clock, pair.host, 200);
    for (let i = 0; i < 8; i += 1) late.session.update();

    expect(late.states.length).toBeGreaterThan(0);
    const latest = pair.host.states[pair.host.states.length - 1];
    expect(latest).toBeDefined();
    if (!latest) return;
    expect(late.session.state).toEqual(latest);
  });

  it("carries draft picks from the guest to the host", () => {
    const pair = createPair();
    advance(pair.clock, pair.host, 100);
    expect(cheatAction(pair.host.session.state.run, "skip")).toBe(true);
    advance(pair.clock, pair.host, 16);
    expect(pair.host.session.state.run.phase).toBe("draft");
    const option = pair.host.session.state.run.draft?.options[0];
    if (!option) throw new Error("draft should offer skills");

    pair.guest.session.sendInput({ type: "draft", skill: option });
    advance(pair.clock, pair.host, 16);

    expect(pair.host.session.state.run.draft?.picks[1]).toBe(option);
  });

  it("bridges the play session through the ZombieOnline controller", () => {
    const mesh = createTestMesh(1);
    const guestMesh = mesh.guests[0];
    if (!guestMesh) throw new Error("test mesh should have one guest");
    const clock: Clock = { now: 0 };
    const now = (): number => clock.now;
    const hostSession = new ZombieSession({});
    const guestSession = new ZombieSession({});
    const host = new ZombieOnline(hostSession, mesh.host, 0, true, "ROOM01", { seed: SEED, now });
    const guest = new ZombieOnline(guestSession, guestMesh, 1, false, "ROOM01", { seed: SEED, now });

    host.start();
    guest.start();
    // Drive on snapshot boundaries so the guest state matches the host exactly.
    for (let i = 0; i < 5; i += 1) {
      clock.now += 100;
      host.update();
      guest.update();
    }
    expect(guestSession.state).toEqual(normalizedRun(hostSession.state));

    const player = guestSession.state.players[1];
    if (!player) throw new Error("missing guest survivor");
    const beforeX = player.x;
    const dx = Math.sign(300 - player.x) || 1;
    const dy = Math.sign(240 - player.y) || 1;
    guest.sendLocalInput(moveInput(dx, dy));
    for (let i = 0; i < 2; i += 1) {
      clock.now += 100;
      host.update();
      guest.update();
    }
    expect(guestSession.state.players[1]?.x).not.toBe(beforeX);

    host.destroy();
    guest.destroy();
  });
});
