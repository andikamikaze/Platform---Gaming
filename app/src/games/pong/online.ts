/*
 * Online Pong: the host runs the simulation, both seats send paddle input and
 * guests render the host's snapshots. Transport is the WebRTC mesh; the lobby
 * stays on Firestore.
 */
import { RealtimeSession, type MeshLike } from "../../core/rooms/realtime-session";
import { NO_INPUT, type PongInput, type PongState } from "./logic";
import type { PongSession } from "./session";

function sameInput(a: PongInput, b: PongInput): boolean {
  return a.dir === b.dir && a.y === b.y;
}

export class PongOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly session: PongSession;
  private readonly loop: RealtimeSession<PongState, PongInput>;
  private readonly lastInputs = new Map<number, PongInput>();
  private lastSent: PongInput = NO_INPUT;

  constructor(
    session: PongSession,
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: 0 | 1,
    isHost: boolean,
    code: string,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<PongState, PongInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => session.state,
      step: (_state, inputs, dtMs) => {
        for (const entry of inputs) this.lastInputs.set(entry.seat, entry.input);
        this.session.advance(
          dtMs / 1000,
          this.lastInputs.get(0) ?? NO_INPUT,
          this.lastInputs.get(1) ?? NO_INPUT,
        );
        return this.session.state;
      },
      serialize: (state) => state,
      deserialize: (data) => data as PongState,
      onState: (state) => {
        if (!isHost) this.session.applyOnlineState(state);
      },
      stepMs: 16,
      snapshotEveryMs: 100,
    });
  }

  start(): void {
    this.loop.start();
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Sends only when the paddle input changes, to keep the channel light. */
  sendLocalInput(input: PongInput): void {
    if (sameInput(input, this.lastSent)) return;
    this.lastSent = input;
    this.loop.sendInput(input);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
