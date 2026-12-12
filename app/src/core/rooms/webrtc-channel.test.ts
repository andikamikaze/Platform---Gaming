import { describe, expect, it, vi } from "vitest";
import type { RealtimeMessage } from "./realtime";
import { WebRtcChannel, type DataChannelLike, type PeerConnectionLike } from "./webrtc-channel";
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
  remoteDescription: unknown = null;
  candidates: unknown[] = [];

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
  async setLocalDescription(description: unknown): Promise<void> {
    this.onicecandidate?.({ from: this.uid, candidate: 1 });
    void description;
  }
  async setRemoteDescription(description: unknown): Promise<void> {
    this.remoteDescription = description;
  }
  async addIceCandidate(candidate: unknown): Promise<void> {
    this.candidates.push(candidate);
  }
  close(): void {}
}

async function flush(): Promise<void> {
  for (let step = 0; step < 6; step += 1) await Promise.resolve();
}

describe("WebRtcChannel", () => {
  it("signals, opens the data channel and relays messages both ways", async () => {
    const network = new FakeNetwork();
    const hostPeer = new FakePeer("host");
    const guestPeer = new FakePeer("guest");
    const host = new WebRtcChannel({
      uid: "host",
      peerUid: "guest",
      isHost: true,
      transport: network,
      createPeer: () => hostPeer,
    });
    const guest = new WebRtcChannel({
      uid: "guest",
      peerUid: "host",
      isHost: false,
      transport: network,
      createPeer: () => guestPeer,
    });
    const opened = vi.fn();
    guest.onOpen(opened);

    await host.start();
    await flush();
    expect(guestPeer.remoteDescription).toEqual({ sdp: "offer-host" });

    const hostChannel = hostPeer.channel;
    const guestChannel = new FakeChannel("game");
    expect(hostChannel).not.toBeNull();
    if (!hostChannel) return;
    hostChannel.remote = guestChannel;
    guestChannel.remote = hostChannel;
    guestPeer.ondatachannel?.(guestChannel);
    hostChannel.open();
    guestChannel.open();
    expect(opened).toHaveBeenCalled();

    const hostInbox: RealtimeMessage[] = [];
    const guestInbox: RealtimeMessage[] = [];
    host.onMessage((message) => hostInbox.push(message));
    guest.onMessage((message) => guestInbox.push(message));

    guest.send({ t: "event", name: "ready" });
    host.send({ t: "snapshot", tick: 1, data: { x: 2 } });

    expect(hostInbox).toEqual([{ t: "event", name: "ready" }]);
    expect(guestInbox).toEqual([{ t: "snapshot", tick: 1, data: { x: 2 } }]);
  });

  it("queues messages until the channel opens", async () => {
    const network = new FakeNetwork();
    const peer = new FakePeer("host");
    const host = new WebRtcChannel({
      uid: "host",
      peerUid: "guest",
      isHost: true,
      transport: network,
      createPeer: () => peer,
    });
    await host.start();
    host.send({ t: "event", name: "queued" });

    const received: string[] = [];
    const channel = peer.channel;
    expect(channel).not.toBeNull();
    if (!channel) return;
    const remote = new FakeChannel("guest");
    remote.onmessage = (event) => {
      received.push(event.data);
    };
    channel.remote = remote;
    channel.open();
    expect(received).toHaveLength(1);
    expect(JSON.parse(received[0] ?? "{}")).toMatchObject({ t: "data" });
  });
});
