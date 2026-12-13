import type { RoomContext } from "../../core/rooms/types";
import type { BattleshipState, Side } from "./logic";
import {
  type BattleOnlineBridge,
  type BattleSecret,
  type OnlineBattleAction,
  mergeBattleSecret,
  redactBattleState,
} from "./online";
import type { BattleshipSession } from "./session";

/** Host-authoritative Battleship room with a hidden fleet per seat. */
export class BattleOnline implements BattleOnlineBridge {
  readonly seat: Side;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<BattleshipState, OnlineBattleAction>;
  private readonly session: BattleshipSession;
  private readonly stops: Array<() => void> = [];
  private lastPublic: BattleshipState | null = null;
  private lastSecret: BattleSecret | null = null;

  constructor(room: RoomContext<BattleshipState, OnlineBattleAction>, session: BattleshipSession) {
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
        this.lastSecret = data as BattleSecret | null;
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

  send(action: OnlineBattleAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: BattleshipState): void {
    if (!this.isHost) return;
    this.room.publishState(redactBattleState(state));
    for (const player of this.room.players()) {
      const seat = player.seat === 1 ? 1 : 0;
      this.room.publishSecret(player.uid, {
        seat,
        player: state.players[seat],
      } satisfies BattleSecret);
    }
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private apply(): void {
    if (this.isHost || !this.lastPublic || !this.lastSecret) return;
    this.session.applyPublishedState(mergeBattleSecret(this.lastPublic, this.lastSecret));
  }
}
