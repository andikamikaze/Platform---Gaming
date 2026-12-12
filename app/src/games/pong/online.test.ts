import { afterEach, describe, expect, it, vi } from "vitest";
import type { RealtimeMessage } from "../../core/rooms/realtime";
import type { MeshLike } from "../../core/rooms/realtime-session";
import type { MeshMessage } from "../../core/rooms/webrtc-mesh";
import { PongOnline } from "./online";
import { PongSession } from "./session";

class FakeMesh implements MeshLike {
  peer: FakeMesh | null = null;
  readonly sentMessages: RealtimeMessage[] = [];
  private readonly handlers = new Set<(message: MeshMessage) => void>();

  constructor(readonly uid: string) {}

  async start(): Promise<void> {}
  close(): void {}

  send(message: RealtimeMessage): void {
    this.sentMessages.push(message);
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

afterEach(() => {
  vi.useRealTimers();
});

describe("PongOnline", () => {
  it("relays both seats' paddle input through the host simulation", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const hostMesh = new FakeMesh("host");
    const guestMesh = new FakeMesh("guest");
    hostMesh.peer = guestMesh;
    guestMesh.peer = hostMesh;

    const hostSession = new PongSession({}, { random: () => 0.2 });
    const guestSession = new PongSession({}, { random: () => 0.2 });
    const host = new PongOnline(hostSession, hostMesh, 0, true, "ABC123");
    const guest = new PongOnline(guestSession, guestMesh, 1, false, "ABC123");
    hostSession.setOnline(host);
    guestSession.setOnline(guest);

    host.start();
    guest.start();

    const leftStart = hostSession.state.pads.left;
    host.sendLocalInput({ dir: 1, y: null });
    for (let step = 1; step <= 8; step += 1) {
      vi.setSystemTime(step * 16);
      host.update();
    }
    guest.update();
    expect(hostSession.state.pads.left).toBeGreaterThan(leftStart);
    expect(guestSession.state.pads.left).toBe(hostSession.state.pads.left);

    const rightStart = hostSession.state.pads.right;
    guest.sendLocalInput({ dir: 1, y: null });
    for (let step = 9; step <= 20; step += 1) {
      vi.setSystemTime(step * 16);
      host.update();
    }
    guest.update();
    expect(hostSession.state.pads.right).toBeGreaterThan(rightStart);
  });

  it("sends only changed guest input while host input stays local", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const hostMesh = new FakeMesh("host");
    const guestMesh = new FakeMesh("guest");
    hostMesh.peer = guestMesh;
    guestMesh.peer = hostMesh;

    const hostSession = new PongSession({}, { random: () => 0.2 });
    const guestSession = new PongSession({}, { random: () => 0.2 });
    const host = new PongOnline(hostSession, hostMesh, 0, true, "ABC123");
    const guest = new PongOnline(guestSession, guestMesh, 1, false, "ABC123");
    host.start();

    guest.sendLocalInput({ dir: 1, y: null });
    guest.sendLocalInput({ dir: 1, y: null });
    guest.sendLocalInput({ dir: -1, y: null });
    expect(guestMesh.sentMessages).toHaveLength(2);

    const leftStart = hostSession.state.pads.left;
    host.sendLocalInput({ dir: 1, y: null });
    expect(hostMesh.sentMessages).toHaveLength(0);
    vi.setSystemTime(16);
    host.update();
    expect(hostSession.state.pads.left).toBeGreaterThan(leftStart);
  });
});
