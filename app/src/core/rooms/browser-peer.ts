/**
 * Thin adapter from the browser's WebRTC types to the structural interfaces
 * used by WebRtcChannel. Keeps the transport testable while shipping the real
 * RTCPeerConnection in the app.
 */
import type { DataChannelLike, PeerConnectionLike } from "./webrtc-channel";

class BrowserDataChannel implements DataChannelLike {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(private readonly channel: RTCDataChannel) {
    channel.onopen = () => this.onopen?.();
    channel.onclose = () => this.onclose?.();
    channel.onmessage = (event) => this.onmessage?.({ data: String(event.data) });
  }

  get label(): string {
    return this.channel.label;
  }

  get readyState(): string {
    return this.channel.readyState;
  }

  send(data: string): void {
    this.channel.send(data);
  }

  close(): void {
    this.channel.close();
  }
}

export class BrowserPeer implements PeerConnectionLike {
  onicecandidate: ((candidate: unknown) => void) | null = null;
  ondatachannel: ((channel: DataChannelLike) => void) | null = null;

  private readonly pc: RTCPeerConnection;

  constructor(config: RTCConfiguration = {}) {
    this.pc = new RTCPeerConnection(config);
    this.pc.onicecandidate = (event) => {
      if (event.candidate) this.onicecandidate?.(event.candidate.toJSON());
    };
    this.pc.ondatachannel = (event) => {
      this.ondatachannel?.(new BrowserDataChannel(event.channel));
    };
  }

  createDataChannel(label: string): DataChannelLike {
    return new BrowserDataChannel(this.pc.createDataChannel(label));
  }

  createOffer(): Promise<unknown> {
    return this.pc.createOffer();
  }

  createAnswer(): Promise<unknown> {
    return this.pc.createAnswer();
  }

  async setLocalDescription(description: unknown): Promise<void> {
    await this.pc.setLocalDescription(description as RTCSessionDescriptionInit);
  }

  async setRemoteDescription(description: unknown): Promise<void> {
    await this.pc.setRemoteDescription(description as RTCSessionDescriptionInit);
  }

  async addIceCandidate(candidate: unknown): Promise<void> {
    await this.pc.addIceCandidate(candidate as RTCIceCandidateInit);
  }

  close(): void {
    this.pc.close();
  }
}
