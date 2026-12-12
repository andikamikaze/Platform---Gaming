import { describe, expect, it } from "vitest";
import { RealtimeMesh } from "./webrtc-mesh";
import type { DataChannelLike, PeerConnectionLike } from "./webrtc-channel";
import type { SignalMessage, SignalTransport } from "./webrtc-signal";

class FakeChannel implements DataChannelLike {
  readonly label: string;
  readyState = "connecting";
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  remote: FakeChannel | null = null;

  constructor(label: string) {
    this.label = label;
  }
  send(data: string): void {
    this.remote?.onmessage?.({ data });
  }
  close(): void {
    this.readyState = "closed";
    this.onclose?.();
  }
  open(): void {
    this.readyState = "open";
    this.onopen?.();
  }
}

class FakeNetwork implements SignalTransport {
  handlers = new Map<string, (message: SignalMessage) => void>();
  send(message: SignalMessage): void {
    const handler = this.handlers.get(message.to);
    if (handler) queueMicrotask(() => handler(message));
  }
  subscribe(uid: string, handler: (message: SignalMessage) => void): () => void {
    this.handlers.set(uid, handler);
    return () => this.handlers.delete(uid);
  }
}

class FakePeer implements PeerConnectionLike {
  onicecandidate: ((candidate: unknown) => void) | null = null;
  ondatachannel: ((channel: DataChannelLike) => void) | null = null;
  channel: FakeChannel | null = null;

  constructor(private readonly uid: string) {}

  createDataChannel(label: string): DataChannelLike {
    this.channel = new FakeChannel(label);
    return this.channel;
  }
  async createOffer(): Promise<unknown> {
    return { sdp: `offer-${this.uid}` };
  }
  async createAnswer(): Promise<unknown> {
    return { sdp: `answer-${this.uid}` };
  }
  async setLocalDescription(): Promise<void> {
    this.onicecandidate?.({ uid: this.uid });
  }
  async setRemoteDescription(): Promise<void> {}
  async addIceCandidate(): Promise<void> {}
  close(): void {}
}

async function flush(): Promise<void> {
  for (let step = 0; step < 8; step += 1) await Promise.resolve();
}

describe("RealtimeMesh", () => {
  it("broadcasts from the host and routes guest messages back", async () => {
    const network = new FakeNetwork();
    const peers = new Map<string, FakePeer>();
    const peer = (uid: string): FakePeer => {
      const existing = peers.get(uid);
      if (existing) return existing;
      const created = new FakePeer(uid);
      peers.set(uid, created);
      return created;
    };

    const host = new RealtimeMesh({
      uid: "host",
      isHost: true,
      peerUids: ["g1", "g2"],
      transport: network,
      createPeer: (peerUid) => peer(`host->${peerUid}`),
    });
    const guest1 = new RealtimeMesh({
      uid: "g1",
      isHost: false,
      peerUids: ["host"],
      transport: network,
      createPeer: (peerUid) => peer(`g1->${peerUid}`),
    });
    const guest2 = new RealtimeMesh({
      uid: "g2",
      isHost: false,
      peerUids: ["host"],
      transport: network,
      createPeer: (peerUid) => peer(`g2->${peerUid}`),
    });

    const opened: string[] = [];
    guest1.onOpen((uid) => opened.push(`g1:${uid}`));
    guest2.onOpen((uid) => opened.push(`g2:${uid}`));

    await host.start();
    await flush();

    for (const [guestUid, guestMesh] of [["g1", guest1], ["g2", guest2]] as const) {
      const hostChannel = peers.get(`host->${guestUid}`)?.channel;
      const guestPeer = peers.get(`${guestUid}->host`);
      expect(hostChannel).toBeDefined();
      expect(guestPeer).toBeDefined();
      if (!hostChannel || !guestPeer) continue;
      const guestChannel = new FakeChannel("game");
      hostChannel.remote = guestChannel;
      guestChannel.remote = hostChannel;
      guestPeer.ondatachannel?.(guestChannel);
      hostChannel.open();
      guestChannel.open();
      void guestMesh;
    }

    expect(opened.sort()).toEqual(["g1:host", "g2:host"]);
    expect(host.openCount).toBe(2);

    const hostInbox: string[] = [];
    const guest1Inbox: string[] = [];
    const guest2Inbox: string[] = [];
    host.onMessage(({ from, message }) => hostInbox.push(`${from}:${message.t}`));
    guest1.onMessage(({ message }) => guest1Inbox.push(message.t));
    guest2.onMessage(({ message }) => guest2Inbox.push(message.t));

    host.send({ t: "snapshot", tick: 1, data: null });
    expect(guest1Inbox).toEqual(["snapshot"]);
    expect(guest2Inbox).toEqual(["snapshot"]);

    guest1.send({ t: "input", seat: 1, seq: 1, data: "up" });
    expect(hostInbox).toEqual(["g1:input"]);
  });
});
