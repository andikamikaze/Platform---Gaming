import type { RoomAction, RoomContext } from "../../core/rooms/types";
import {
  type OnlineTicAction,
  type OnlineTicState,
  applyOnlineAction,
  createOnlineState,
  markForSeat,
} from "./online";

/**
 * Bridges the pure online rules to a RoomContext. The host is authoritative:
 * it applies every action (its own included) and publishes the new state.
 */
export class TicTacToeOnline {
  state: OnlineTicState = createOnlineState();
  version = 0;

  readonly seat: number;
  private readonly room: RoomContext<OnlineTicState, OnlineTicAction>;
  private readonly stops: Array<() => void> = [];
  private started = false;

  constructor(room: RoomContext<OnlineTicState, OnlineTicAction>) {
    this.room = room;
    this.seat = room.seat;
    this.stops.push(
      room.onState((state) => {
        this.state = state;
        this.started = true;
        this.version += 1;
      }),
      room.onAction((action) => this.handleAction(action)),
      room.onPlayers(() => this.maybeStart()),
    );
    this.maybeStart();
  }

  get code(): string {
    return this.room.code;
  }

  get isHost(): boolean {
    return this.room.isHost;
  }

  get myMark(): 1 | 2 {
    return markForSeat(this.seat);
  }

  get isMyTurn(): boolean {
    return !this.state.over && this.state.turn === this.myMark;
  }

  /** Host clicked Start in the lobby. */
  start(): void {
    if (!this.room.isHost || this.started || this.room.players().length < 2) return;
    this.started = true;
    this.room.publishState(this.state);
  }

  send(action: OnlineTicAction): void {
    this.room.sendAction(action.type, action);
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private maybeStart(): void {
    if (!this.started && this.room.isHost && this.room.players().length >= 2) this.start();
  }

  private handleAction(action: RoomAction<OnlineTicAction>): void {
    if (!this.room.isHost) return;
    const result = applyOnlineAction(this.state, action.seat, action.payload);
    if (result.error) return;
    this.state = result.state;
    this.started = true;
    this.version += 1;
    this.room.publishState(this.state);
  }
}
