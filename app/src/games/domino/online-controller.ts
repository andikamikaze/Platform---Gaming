import type { RoomContext } from "../../core/rooms/types";
import type { DominoRound, DominoTile, Seat } from "./logic";
import {
  type DominoHandSecret,
  type DominoOnlineBridge,
  type OnlineDominoAction,
  mergeOwnHand,
  redactRound,
} from "./online";
import type { DominoSession } from "./session";

/** Host-authoritative Domino room: public table + one private hand per player. */
export class DominoOnline implements DominoOnlineBridge {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<DominoRound, OnlineDominoAction>;
  private readonly session: DominoSession;
  private readonly stops: Array<() => void> = [];
  private lastPublic: DominoRound | null = null;
  private lastHand: DominoTile[] | null = null;

  constructor(room: RoomContext<DominoRound, OnlineDominoAction>, session: DominoSession) {
    this.room = room;
    this.session = session;
    this.seat = room.seat <= 1 ? (room.seat as Seat) : 0;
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
        const secret = data as DominoHandSecret | null;
        this.lastHand = secret?.hand ?? null;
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

  send(action: OnlineDominoAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(round: DominoRound): void {
    if (!this.isHost) return;
    this.room.publishState(redactRound(round));
    for (const player of this.room.players()) {
      const seat = player.seat === 1 ? 1 : 0;
      this.room.publishSecret(player.uid, {
        seat,
        hand: round.hands[seat] ?? [],
      } satisfies DominoHandSecret);
    }
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private apply(): void {
    if (this.isHost || !this.lastPublic || !this.lastHand) return;
    this.session.applyPublishedRound(mergeOwnHand(this.lastPublic, this.seat, this.lastHand));
  }
}
