import type { RoomContext } from "../../core/rooms/types";
import type { FarkleState } from "./logic";
import type { FarkleOnlineBridge, OnlineFarkleAction } from "./online";
import type { FarkleSession } from "./session";

/** Host-authoritative Farkle room for two human seats. */
export class FarkleOnline implements FarkleOnlineBridge {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<FarkleState, OnlineFarkleAction>;
  private readonly session: FarkleSession;
  private readonly stops: Array<() => void> = [];

  constructor(room: RoomContext<FarkleState, OnlineFarkleAction>, session: FarkleSession) {
    this.room = room;
    this.session = session;
    this.seat = room.seat === 1 ? 1 : 0;
    this.isHost = room.isHost;
    this.code = room.code;

    session.setOnline(this);
    this.stops.push(
      room.onState((state) => this.session.applyPublishedState(state)),
      room.onAction((action) => this.session.applyOnlineAction(action.payload, action.seat === 1 ? 1 : 0)),
    );
  }

  get names(): string[] {
    const names = ["P1", "P2"];
    for (const player of this.room.players()) {
      const seat = player.seat === 1 ? 1 : 0;
      names[seat] = player.name;
    }
    return names;
  }

  send(action: OnlineFarkleAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: FarkleState): void {
    if (!this.isHost) return;
    this.room.publishState(state);
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }
}
