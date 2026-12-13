import type { RoomContext } from "../../core/rooms/types";
import type { MonopolyState } from "./logic";
import {
  type MonopolyOnlineBridge,
  type OnlineMonopolyAction,
  redactMonopolyState,
} from "./online";
import type { MonopolySession } from "./session";

/** Host-authoritative Monopoly room for two to four human seats. */
export class MonopolyOnline implements MonopolyOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<MonopolyState, OnlineMonopolyAction>;
  private readonly session: MonopolySession;
  private readonly stops: Array<() => void> = [];

  constructor(room: RoomContext<MonopolyState, OnlineMonopolyAction>, session: MonopolySession) {
    this.room = room;
    this.session = session;
    this.seat = room.seat <= 3 ? room.seat : 0;
    this.isHost = room.isHost;
    this.code = room.code;

    session.setOnline(this);
    this.stops.push(
      // The host keeps its authoritative state (with the card order) and must
      // not replace it with its own redacted publish snapshot.
      room.onState((state) => {
        if (!this.isHost) this.session.applyPublishedState(state);
      }),
      room.onAction((action) =>
        this.session.applyOnlineAction(action.payload, action.seat <= 3 ? action.seat : 0),
      ),
    );
  }

  get playerCount(): number {
    return this.room.players().length;
  }

  get names(): string[] {
    const names = ["P1", "P2", "P3", "P4"];
    for (const player of this.room.players()) {
      if (player.seat <= 3) names[player.seat] = player.name;
    }
    return names;
  }

  send(action: OnlineMonopolyAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: MonopolyState): void {
    if (!this.isHost) return;
    this.room.publishState(redactMonopolyState(state));
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }
}
