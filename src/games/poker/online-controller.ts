import type { RoomContext } from "../../core/rooms/types";
import type { PokerState } from "./logic";
import {
  type OnlinePokerAction,
  type PokerOnlineBridge,
  type PokerSecret,
  mergePokerSecret,
  redactPokerState,
} from "./online";
import type { PokerSession } from "./session";

/** Host-authoritative Hold'em room with a private hole per seat. */
export class PokerOnline implements PokerOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<PokerState, OnlinePokerAction>;
  private readonly session: PokerSession;
  private readonly stops: Array<() => void> = [];
  private lastPublic: PokerState | null = null;
  private lastSecret: PokerSecret | null = null;

  constructor(room: RoomContext<PokerState, OnlinePokerAction>, session: PokerSession) {
    this.room = room;
    this.session = session;
    this.seat = room.seat <= 3 ? room.seat : 0;
    this.isHost = room.isHost;
    this.code = room.code;

    session.setOnline(this);
    this.stops.push(
      room.onState((state) => {
        this.lastPublic = state;
        this.apply();
      }),
      room.onAction((action) => this.session.applyOnlineAction(action.payload, action.seat)),
      room.onSecret((data) => {
        this.lastSecret = data as PokerSecret | null;
        this.apply();
      }),
    );
  }

  get names(): string[] {
    const names = ["P1", "P2", "P3", "P4"];
    for (const player of this.room.players()) {
      if (player.seat <= 3) names[player.seat] = player.name;
    }
    return names.slice(0, Math.max(2, this.room.players().length));
  }

  send(action: OnlinePokerAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: PokerState): void {
    if (!this.isHost) return;
    this.room.publishState(redactPokerState(state));
    for (const player of this.room.players()) {
      if (player.seat > 3) continue;
      this.room.publishSecret(player.uid, {
        seat: player.seat,
        hole: state.players[player.seat]?.hole ?? [],
      } satisfies PokerSecret);
    }
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private apply(): void {
    if (this.isHost || !this.lastPublic || !this.lastSecret) return;
    this.session.applyPublishedState(mergePokerSecret(this.lastPublic, this.lastSecret));
  }
}
