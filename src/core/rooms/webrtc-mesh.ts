/**
 * Mesh of WebRTC channels for one room. The host keeps one channel per
 * guest; a guest keeps one channel to the host. Games get a simple
 * broadcast/onMessage API and never touch peer connections.
 */
import type { RealtimeMessage } from "./realtime";
import { WebRtcChannel, type PeerConnectionLike } from "./webrtc-channel";
import type { SignalTransport } from "./webrtc-signal";

export interface MeshMessage {
  from: string;
  message: RealtimeMessage;
}

export interface RealtimeMeshOptions {
  uid: string;
  isHost: boolean;
  /**
   * Host: every guest uid. Guest: [hostUid].
   */
  peerUids: string[];
  transport: SignalTransport;
  createPeer(peerUid: string): PeerConnectionLike;
}

export class RealtimeMesh {
  readonly uid: string;
  readonly isHost: boolean;

  private readonly channels = new Map<string, WebRtcChannel>();
  private readonly messageHandlers = new Set<(message: MeshMessage) => void>();
  private readonly openHandlers = new Set<(peerUid: string) => void>();
  private closed = false;

  constructor(options: RealtimeMeshOptions) {
    this.uid = options.uid;
    this.isHost = options.isHost;
    const peers = options.isHost ? options.peerUids : options.peerUids.slice(0, 1);

    for (const peerUid of peers) {
      const channel = new WebRtcChannel({
        uid: options.uid,
        peerUid,
        isHost: options.isHost,
        transport: options.transport,
        createPeer: () => options.createPeer(peerUid),
      });
      channel.onMessage((message) => {
        for (const handler of this.messageHandlers) handler({ from: peerUid, message });
      });
      channel.onOpen(() => {
        for (const handler of this.openHandlers) handler(peerUid);
      });
      this.channels.set(peerUid, channel);
    }
  }

  get peerCount(): number {
    return this.channels.size;
  }

  get openCount(): number {
    let count = 0;
    for (const channel of this.channels.values()) if (channel.isOpen) count += 1;
    return count;
  }

  /** Host creates every offer; guests wait for the host's offer. */
  async start(): Promise<void> {
    if (!this.isHost) return;
    for (const channel of this.channels.values()) await channel.start();
  }

  /** Host broadcasts; a guest sends to the host. */
  send(message: RealtimeMessage): void {
    if (this.closed) return;
    if (this.isHost) {
      for (const channel of this.channels.values()) channel.send(message);
      return;
    }
    const host = this.channels.values().next().value;
    host?.send(message);
  }

  sendTo(peerUid: string, message: RealtimeMessage): void {
    this.channels.get(peerUid)?.send(message);
  }

  onMessage(handler: (message: MeshMessage) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onOpen(handler: (peerUid: string) => void): () => void {
    this.openHandlers.add(handler);
    return () => this.openHandlers.delete(handler);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const channel of this.channels.values()) channel.close();
    this.channels.clear();
  }
}
