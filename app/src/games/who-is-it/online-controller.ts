import type { RoomContext } from "../../core/rooms/types";
import type { Seat, WhoIsItState } from "./logic";
import {
  type OnlineWhoAction,
  type WhoHandSecret,
  type WhoOnlineBridge,
  mergeWhoSecret,
  redactWhoState,
} from "./online";
import type { WhoIsItSession } from "./session";

/** Host-authoritative Who Is It? room with one private card/board per player. */
export class WhoOnline implements WhoOnlineBridge {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<WhoIsItState, OnlineWhoAction>;
  private readonly session: WhoIsItSession;
  private readonly stops: Array<() => void> = [];
  private lastPublic: WhoIsItState | null = null;
  private lastSecret: WhoHandSecret | null = null;

  constructor(room: RoomContext<WhoIsItState, OnlineWhoAction>, session: WhoIsItSession) {
    this.room = room;
    this.session = session;
    this.seat = room.seat === 1 ? 1 : 0;
    this.isHost = room.isHost;
    this.code = room.code;

    session.setOnline(this);
    this.stops.push(
      room.onState((state) => {
        this.lastPublic = state;
        this.apply();
      }),
      room.onAction((action) =>
        this.session.applyOnlineAction(action.payload, action.seat === 1 ? 1 : 0),
      ),
      room.onSecret((data) => {
        this.lastSecret = data as WhoHandSecret | null;
        this.apply();
      }),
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

  send(action: OnlineWhoAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: WhoIsItState): void {
    if (!this.isHost) return;
    this.room.publishState(redactWhoState(state));
    for (const player of this.room.players()) {
      const seat = player.seat === 1 ? 1 : 0;
      this.room.publishSecret(player.uid, {
        seat,
        secret: state.secrets[seat],
        flipped: state.flipped[seat].slice(),
        wrong: state.wrong[seat].slice(),
        skipped: state.skipped[seat],
        autoFlip: state.settings.autoFlip[seat],
      } satisfies WhoHandSecret);
    }
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private apply(): void {
    if (this.isHost || !this.lastPublic || !this.lastSecret) return;
    this.session.applyPublishedWho(mergeWhoSecret(this.lastPublic, this.lastSecret));
  }
}
