/**
 * Fixed-step host-authoritative loop for action games.
 *
 * Host: collect inputs, step the simulation, broadcast snapshots.
 * Guest: send inputs, buffer snapshots and render the latest one.
 * The game supplies only `step`, `serialize` and `deserialize`.
 */
import type { RealtimeMessage } from "./realtime";
import type { MeshMessage } from "./webrtc-mesh";

export interface MeshLike {
  send(message: RealtimeMessage): void;
  onMessage(handler: (message: MeshMessage) => void): () => void;
}

export interface SeatInput<I> {
  seat: number;
  input: I;
}

export interface RealtimeSessionOptions<S, I> {
  transport: MeshLike;
  isHost: boolean;
  seat: number;
  createState(): S;
  step(state: S, inputs: readonly SeatInput<I>[], dtMs: number): S;
  serialize(state: S): unknown;
  deserialize(data: unknown): S;
  onState(state: S): void;
  /** Simulation tick, default 16ms. */
  stepMs?: number;
  /** Snapshot interval, default 100ms. */
  snapshotEveryMs?: number;
  now?: () => number;
}

export class RealtimeSession<S, I> {
  state: S;
  readonly seat: number;
  readonly isHost: boolean;

  private readonly options: RealtimeSessionOptions<S, I>;
  private readonly stepMs: number;
  private readonly snapshotEveryMs: number;
  private readonly now: () => number;
  private readonly inputs: SeatInput<I>[] = [];
  private readonly snapshots: Array<{ tick: number; state: S }> = [];
  private stop: (() => void) | null = null;
  private sequence = 0;
  private lastTick = 0;
  private lastSnapshot = 0;
  private started = false;
  private tick = 0;

  constructor(options: RealtimeSessionOptions<S, I>) {
    this.options = options;
    this.seat = options.seat;
    this.isHost = options.isHost;
    this.stepMs = Math.max(1, options.stepMs ?? 16);
    this.snapshotEveryMs = Math.max(this.stepMs, options.snapshotEveryMs ?? 100);
    this.now = options.now ?? (() => Date.now());
    this.state = options.createState();
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    const at = this.now();
    this.lastTick = at;
    this.lastSnapshot = at;
    this.stop = this.options.transport.onMessage((message) => this.receive(message));
  }

  /** Call every rendered frame with the frame timestamp. */
  update(now = this.now()): void {
    if (!this.started) return;
    if (this.isHost) this.hostUpdate(now);
    else this.guestUpdate();
  }

  /** Local player input; the host applies it locally, guests send it. */
  sendInput(input: I): void {
    this.sequence += 1;
    if (this.isHost) {
      this.inputs.push({ seat: this.seat, input });
      return;
    }
    this.options.transport.send({
      t: "input",
      seat: this.seat,
      seq: this.sequence,
      data: input,
    });
  }

  close(): void {
    this.stop?.();
    this.stop = null;
    this.started = false;
  }

  private hostUpdate(now: number): void {
    let guard = 0;
    while (now - this.lastTick >= this.stepMs && guard < 240) {
      guard += 1;
      const pending = this.inputs.splice(0);
      this.state = this.options.step(this.state, pending, this.stepMs);
      this.lastTick += this.stepMs;
      this.tick += 1;
    }
    if (now - this.lastSnapshot < this.snapshotEveryMs) return;
    this.lastSnapshot = now;
    this.options.transport.send({
      t: "snapshot",
      tick: this.tick,
      data: this.options.serialize(this.state),
    });
    this.options.onState(this.state);
  }

  private guestUpdate(): void {
    const latest = this.snapshots.shift();
    if (!latest) return;
    this.state = latest.state;
    this.options.onState(this.state);
  }

  private receive(message: MeshMessage): void {
    const payload = message.message;
    if (payload.t === "input" && this.isHost) {
      this.inputs.push({ seat: payload.seat, input: payload.data as I });
      return;
    }
    if (payload.t === "snapshot" && !this.isHost) {
      this.snapshots.push({
        tick: payload.tick,
        state: this.options.deserialize(payload.data),
      });
      if (this.snapshots.length > 8) this.snapshots.shift();
    }
  }
}
