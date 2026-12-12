import type { RoomContext } from "../../core/rooms/types";
import type { YahtzeeState } from "./logic";
import type { OnlineYahtzeeAction, YahtzeeOnlineBridge } from "./online";
import type { YahtzeeSession } from "./session";

/** Host-authoritative Yahtzee room for two human seats. */
export class YahtzeeOnline implements YahtzeeOnlineBridge {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<YahtzeeState, OnlineYahtzeeAction>;
  private readonly session: YahtzeeSession;
  private readonly stops: Array<() => void> = [];

  constructor(room: RoomContext<YahtzeeState, OnlineYahtzeeAction>, session: YahtzeeSession) {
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

  send(action: OnlineYahtzeeAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: YahtzeeState): void {
    if (!this.isHost) return;
    this.room.publishState(state);
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }
}
