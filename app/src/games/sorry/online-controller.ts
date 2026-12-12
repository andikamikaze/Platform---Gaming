import type { RoomContext } from "../../core/rooms/types";
import { type Seat, isSeat } from "./logic";
import {
  type OnlineSorryAction,
  type SorryOnlineBridge,
  redactSorryState,
} from "./online";
import type { SorrySession, SorryState } from "./session";

/** Host-authoritative Sorry! room for up to four human seats. */
export class SorryOnline implements SorryOnlineBridge {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<SorryState, OnlineSorryAction>;
  private readonly session: SorrySession;
  private readonly stops: Array<() => void> = [];

  constructor(room: RoomContext<SorryState, OnlineSorryAction>, session: SorrySession) {
    this.room = room;
    this.session = session;
    this.seat = isSeat(room.seat) ? room.seat : 0;
    this.isHost = room.isHost;
    this.code = room.code;

    session.setOnline(this);
    this.stops.push(
      // The host already owns the full state (with the deck); applying its own
      // redacted publication would wipe the draw pile.
      room.onState((state) => {
        if (!this.isHost) this.session.applyPublishedState(state);
      }),
      room.onAction((action) =>
        this.session.applyOnlineAction(action.payload, action.seat),
      ),
    );
  }

  get names(): string[] {
    const names = ["P1", "P2", "P3", "P4"];
    for (const player of this.room.players()) {
      if (isSeat(player.seat)) names[player.seat] = player.name;
    }
    return names;
  }

  get seats(): Seat[] {
    const seats = this.room
      .players()
      .map((player) => player.seat)
      .filter(isSeat)
      .sort((a, b) => a - b);
    return seats.length > 0 ? [...new Set(seats)] : [0, 1];
  }

  send(action: OnlineSorryAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: SorryState): void {
    if (!this.isHost) return;
    this.room.publishState(redactSorryState(state));
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }
}
