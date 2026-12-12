/**
 * Minimal WebRTC data-channel transport for one host/guest pair.
 *
 * The peer and data-channel types are structural so tests (and Capacitor /
 * Tauri builds) can inject their own implementation. Signaling is separate:
 * the host creates the offer, the guest answers, both exchange ICE.
 */
import {
  DATA_CHANNEL_LABEL,
  type RealtimeChannel,
  type RealtimeMessage,
} from "./realtime";
import type { SignalMessage, SignalTransport } from "./webrtc-signal";

export interface DataChannelLike {
  readonly label: string;
  readonly readyState: string;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: (() => void) | null;
}

export interface PeerConnectionLike {
  createDataChannel(label: string): DataChannelLike;
  createOffer(): Promise<unknown>;
  createAnswer(): Promise<unknown>;
  setLocalDescription(description: unknown): Promise<void>;
  setRemoteDescription(description: unknown): Promise<void>;
  addIceCandidate(candidate: unknown): Promise<void>;
  close(): void;
  onicecandidate: ((candidate: unknown) => void) | null;
  ondatachannel: ((channel: DataChannelLike) => void) | null;
}

export interface WebRtcChannelOptions {
  uid: string;
  peerUid: string;
  isHost: boolean;
  transport: SignalTransport;
  createPeer(): PeerConnectionLike;
  now?: () => number;
}

type WireMessage =
  | { t: "data"; message: RealtimeMessage }
  | { t: "ping"; at: number }
  | { t: "pong"; at: number };

export class WebRtcChannel implements RealtimeChannel {
  readonly uid: string;
  readonly peerUid: string;
  readonly isHost: boolean;

  private readonly transport: SignalTransport;
  private readonly peer: PeerConnectionLike;
  private readonly now: () => number;
  private channel: DataChannelLike | null = null;
  private readonly messageHandlers = new Set<(message: RealtimeMessage) => void>();
  private readonly openHandlers = new Set<() => void>();
  private readonly outbox: string[] = [];
  private readonly pendingCandidates: unknown[] = [];
  private stopSignal: (() => void) | null = null;
  private latency: number | null = null;
  private closed = false;

  constructor(options: WebRtcChannelOptions) {
    this.uid = options.uid;
    this.peerUid = options.peerUid;
    this.isHost = options.isHost;
    this.transport = options.transport;
    this.now = options.now ?? (() => Date.now());
    this.peer = options.createPeer();

    this.peer.onicecandidate = (candidate) => {
      if (candidate) this.sendSignal("ice", candidate);
    };
    this.peer.ondatachannel = (channel) => this.attachChannel(channel);
    this.stopSignal = this.transport.subscribe(this.uid, (message) => {
      if (message.from === this.peerUid) void this.handleSignal(message);
    });
  }

  get isOpen(): boolean {
    return this.channel?.readyState === "open";
  }

  /** Host creates the offer; the guest only waits for it. */
  async start(): Promise<void> {
    if (!this.isHost) return;
    this.attachChannel(this.peer.createDataChannel(DATA_CHANNEL_LABEL));
    const offer = await this.peer.createOffer();
    await this.peer.setLocalDescription(offer);
    this.sendSignal("offer", offer);
  }

  send(message: RealtimeMessage): void {
    const wire = JSON.stringify({ t: "data", message } satisfies WireMessage);
    if (this.isOpen && this.channel) this.channel.send(wire);
    else this.outbox.push(wire);
  }

  onMessage(handler: (message: RealtimeMessage) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onOpen(handler: () => void): () => void {
    this.openHandlers.add(handler);
    return () => this.openHandlers.delete(handler);
  }

  latencyMs(): number | null {
    return this.latency;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.stopSignal?.();
    this.stopSignal = null;
    this.channel?.close();
    this.channel = null;
    this.peer.close();
  }

  private sendSignal(kind: "offer" | "answer" | "ice", payload: unknown): void {
    const message: SignalMessage = {
      from: this.uid,
      to: this.peerUid,
      kind,
      payload,
      at: this.now(),
    };
    this.transport.send(message);
  }

  private async handleSignal(message: SignalMessage): Promise<void> {
    if (message.kind === "offer" && !this.isHost) {
      await this.peer.setRemoteDescription(message.payload);
      await this.flushCandidates();
      const answer = await this.peer.createAnswer();
      await this.peer.setLocalDescription(answer);
      this.sendSignal("answer", answer);
      return;
    }
    if (message.kind === "answer" && this.isHost) {
      await this.peer.setRemoteDescription(message.payload);
      await this.flushCandidates();
      return;
    }
    if (message.kind === "ice") {
      this.pendingCandidates.push(message.payload);
      await this.flushCandidates();
    }
  }

  private async flushCandidates(): Promise<void> {
    while (this.pendingCandidates.length > 0) {
      const candidate = this.pendingCandidates.shift();
      try {
        await this.peer.addIceCandidate(candidate);
      } catch {
        /* a candidate can arrive after the description it belongs to */
      }
    }
  }

  private attachChannel(channel: DataChannelLike): void {
    this.channel = channel;
    channel.onopen = () => {
      for (const wire of this.outbox.splice(0)) channel.send(wire);
      for (const handler of this.openHandlers) handler();
    };
    channel.onmessage = (event) => this.receive(event.data);
    channel.onclose = () => {
      this.channel = null;
    };
  }

  private receive(raw: string): void {
    let wire: WireMessage;
    try {
      wire = JSON.parse(raw) as WireMessage;
    } catch {
      return;
    }
    if (wire.t === "ping") {
      this.channel?.send(JSON.stringify({ t: "pong", at: wire.at } satisfies WireMessage));
      return;
    }
    if (wire.t === "pong") {
      this.latency = Math.max(0, this.now() - wire.at);
      return;
    }
    if (wire.t === "data") {
      for (const handler of this.messageHandlers) handler(wire.message);
    }
  }
}
