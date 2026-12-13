import { describe, expect, it } from "vitest";
import type { RealtimeMessage } from "./realtime";
import { RealtimeSession, type MeshLike } from "./realtime-session";
import type { MeshMessage } from "./webrtc-mesh";

class FakeMesh implements MeshLike {
  peer: FakeMesh | null = null;
  private readonly handlers = new Set<(message: MeshMessage) => void>();

  constructor(readonly uid: string) {}

  send(message: RealtimeMessage): void {
    this.peer?.deliver({ from: this.uid, message });
  }

  onMessage(handler: (message: MeshMessage) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  deliver(message: MeshMessage): void {
    for (const handler of this.handlers) handler(message);
  }
}

interface State {
  x: number;
}

describe("RealtimeSession", () => {
  it("steps on the host and renders snapshots on the guest", () => {
    let clock = 0;
    const hostMesh = new FakeMesh("host");
    const guestMesh = new FakeMesh("guest");
    hostMesh.peer = guestMesh;
    guestMesh.peer = hostMesh;

    const hostStates: number[] = [];
    const guestStates: number[] = [];
    const host = new RealtimeSession<State, number>({
      transport: hostMesh,
      isHost: true,
      seat: 0,
      createState: () => ({ x: 0 }),
      step: (state, inputs) => ({ x: state.x + inputs.reduce((sum, entry) => sum + entry.input, 0) }),
      serialize: (state) => state,
      deserialize: (data) => data as State,
      onState: (state) => hostStates.push(state.x),
      now: () => clock,
      stepMs: 16,
      snapshotEveryMs: 32,
    });
    const guest = new RealtimeSession<State, number>({
      transport: guestMesh,
      isHost: false,
      seat: 1,
      createState: () => ({ x: 0 }),
      step: (state) => state,
      serialize: (state) => state,
      deserialize: (data) => data as State,
      onState: (state) => guestStates.push(state.x),
      now: () => clock,
      stepMs: 16,
      snapshotEveryMs: 32,
    });

    host.start();
    guest.start();

    clock = 16;
    host.update();
    guest.sendInput(5);
    clock = 32;
    host.update();
    expect(host.state.x).toBe(5);

    guest.update();
    expect(guest.state.x).toBe(5);

    host.sendInput(3);
    clock = 48;
    host.update();
    clock = 64;
    host.update();
    guest.update();
    expect(guest.state.x).toBe(8);
    expect(hostStates.length).toBeGreaterThan(0);
    expect(guestStates).toEqual([5, 8]);
  });

  it("does not apply guest input before the next host tick", () => {
    let clock = 0;
    const hostMesh = new FakeMesh("host");
    const guestMesh = new FakeMesh("guest");
    hostMesh.peer = guestMesh;
    guestMesh.peer = hostMesh;

    const host = new RealtimeSession<State, number>({
      transport: hostMesh,
      isHost: true,
      seat: 0,
      createState: () => ({ x: 0 }),
      step: (state, inputs) => ({ x: state.x + inputs.reduce((sum, entry) => sum + entry.input, 0) }),
      serialize: (state) => state,
      deserialize: (data) => data as State,
      onState: () => {},
      now: () => clock,
      stepMs: 16,
    });
    const guest = new RealtimeSession<State, number>({
      transport: guestMesh,
      isHost: false,
      seat: 1,
      createState: () => ({ x: 0 }),
      step: (state) => state,
      serialize: (state) => state,
      deserialize: (data) => data as State,
      onState: () => {},
      now: () => clock,
      stepMs: 16,
    });
    host.start();
    guest.start();
    guest.sendInput(7);
    expect(host.state.x).toBe(0);
    clock = 16;
    host.update();
    expect(host.state.x).toBe(7);
  });
});
