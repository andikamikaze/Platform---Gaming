/*
 * Bridges the co-op shared-melody room to a RoomContext. The host applies
 * every action (its own and the guests') and publishes the resulting melody;
 * guests only send intents and rebuild their view from the published state.
 */
import type { RoomAction, RoomContext } from "../../core/rooms/types";
import {
  type OnlinePianoAction,
  type OnlinePianoState,
  applyOnlinePiano,
  createOnlinePianoState,
  syncOnlineSeats,
} from "./online";

export type OnlinePianoListener = (state: OnlinePianoState) => void;

export class VirtualPianoOnline {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<OnlinePianoState, OnlinePianoAction>;
  private readonly stops: Array<() => void> = [];
  private readonly listeners = new Set<OnlinePianoListener>();
  private stateValue: OnlinePianoState;
  private lastEmitted: OnlinePianoState | null = null;
  private started = false;

  constructor(room: RoomContext<OnlinePianoState, OnlinePianoAction>) {
    this.room = room;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    this.stateValue = createOnlinePianoState(this.seats());
    this.stops.push(
      room.onState((state) => {
        this.stateValue = state;
        this.started = true;
        this.emit();
      }),
      room.onAction((action) => this.receive(action)),
      room.onPlayers(() => this.handlePlayers()),
    );
  }

  get state(): OnlinePianoState {
    return this.stateValue;
  }

  onChange(handler: OnlinePianoListener): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  /** Host opened the room: publish the opening shared melody. */
  start(): void {
    if (!this.isHost || this.started) return;
    this.started = true;
    this.room.publishState(this.stateValue);
  }

  /** All local input goes through here, including the host's own notes. */
  send(action: OnlinePianoAction): void {
    this.room.sendAction(action.type, action);
  }

  destroy(): void {
    for (const stop of this.stops) stop();
    this.stops.length = 0;
    this.listeners.clear();
  }

  private seats(): number[] {
    const seats = this.room.players().map((player) => player.seat);
    if (!seats.includes(this.room.seat)) seats.push(this.room.seat);
    return seats;
  }

  private receive(action: RoomAction<OnlinePianoAction>): void {
    if (!this.isHost) return;
    const result = applyOnlinePiano(this.stateValue, action.seat, action.payload);
    if (result.error) return;
    this.stateValue = result.state;
    this.started = true;
    this.room.publishState(result.state);
    this.emit();
  }

  private handlePlayers(): void {
    if (!this.isHost) return;
    const next = syncOnlineSeats(this.stateValue, this.seats());
    if (next === this.stateValue) return;
    this.stateValue = next;
    if (this.started) {
      this.room.publishState(next);
      this.emit();
    }
  }

  private emit(): void {
    if (this.lastEmitted === this.stateValue) return;
    this.lastEmitted = this.stateValue;
    for (const listener of [...this.listeners]) listener(this.stateValue);
  }
}
