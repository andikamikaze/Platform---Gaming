/*
 * Host-authoritative shared jam: every seat sends intents, the host applies
 * them with the pure rules in online.ts and publishes the next shared state.
 * The session on each peer mirrors that state, so all four views stay in sync.
 */
import type { RoomAction, RoomContext } from "../../core/rooms/types";
import {
  MAX_ONLINE_SEATS,
  applyOnlineEdm,
  createOnlineEdmState,
  type EdmPadOnlineAction,
  type EdmPadOnlineState,
} from "./online";
import type { EdmPadSession } from "./session";

export class EdmPadOnline {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;
  state: EdmPadOnlineState;

  private readonly room: RoomContext<EdmPadOnlineState, EdmPadOnlineAction>;
  private readonly session: EdmPadSession;
  private readonly stops: Array<() => void> = [];
  private started = false;

  constructor(room: RoomContext<EdmPadOnlineState, EdmPadOnlineAction>, session: EdmPadSession) {
    this.room = room;
    this.session = session;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    this.state = createOnlineEdmState(this.seats());

    session.enableOnline(this);
    this.stops.push(
      room.onState((state) => {
        this.state = state;
        this.started = true;
        this.applyToSession();
      }),
      room.onAction((action) => this.handleAction(action)),
      room.onPlayers(() => this.syncSeats()),
    );
  }

  get playerCount(): number {
    return this.room.players().length;
  }

  /** Host pressed Start in the room lobby. */
  start(): void {
    if (!this.isHost || this.started) return;
    this.started = true;
    this.state = { ...this.state, seats: this.seats(), version: this.state.version + 1 };
    this.room.publishState(this.state);
    this.applyToSession();
  }

  /** Local input goes through the room, so the host applies its own too. */
  send(action: EdmPadOnlineAction): void {
    this.room.sendAction(action.type, action);
  }

  hit(pad: number, step: number): void {
    this.send({ type: "hit", pad, step });
  }

  toggle(pad: number, step: number): void {
    this.send({ type: "toggle", pad, step });
  }

  togglePlay(): void {
    this.send({ type: "play" });
  }

  clear(): void {
    this.send({ type: "clear" });
  }

  destroy(): void {
    for (const stop of this.stops) stop();
    this.session.destroyOnline();
  }

  private seats(): number[] {
    const seats = this.room
      .players()
      .map((player) => player.seat)
      .filter((seat) => seat >= 0 && seat < MAX_ONLINE_SEATS);
    return [...new Set(seats)].sort((a, b) => a - b);
  }

  private syncSeats(): void {
    if (!this.isHost) return;
    const seats = this.seats();
    if (seats.join(",") === this.state.seats.join(",")) return;
    this.state = { ...this.state, seats, version: this.state.version + 1 };
    this.room.publishState(this.state);
  }

  private handleAction(action: RoomAction<EdmPadOnlineAction>): void {
    if (!this.isHost) return;
    const result = applyOnlineEdm(this.state, action.seat, action.payload);
    if (result.error) return;
    this.state = result.state;
    this.started = true;
    this.room.publishState(this.state);
    this.applyToSession();
  }

  private applyToSession(): void {
    this.session.applyOnlineState(this.state.pattern, this.state.playing);
  }
}
