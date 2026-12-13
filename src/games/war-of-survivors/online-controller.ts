/*
 * Bridges one War of Survivors seat to a room. The room is the Firestore
 * RoomContext (lobby + persistent turn state); OnlineTurnRoom keeps host
 * authority, and this controller only translates shelter intents.
 */
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import type { RoomContext } from "../../core/rooms/types";
import type { SurvivorAction } from "./logic";
import {
  type OnlineWarAction,
  type OnlineWarState,
  applyOnlineWar,
  createOnlineWarState,
  levelForCode,
} from "./online";
import type { WarSession } from "./session";

export class WarOnline {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly turn: OnlineTurnRoom<OnlineWarState, OnlineWarAction>;

  constructor(room: RoomContext<OnlineWarState, OnlineWarAction>, session: WarSession) {
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    const levelIndex = levelForCode(room.code);
    this.turn = new OnlineTurnRoom<OnlineWarState, OnlineWarAction>(room, {
      createState: (round, scores) => createOnlineWarState(levelIndex, round, scores),
      apply: applyOnlineWar,
      onChange: (state) => session.applyOnlineView(state),
      autoStart: false,
    });
  }

  get state(): OnlineWarState {
    return this.turn.state;
  }

  playerName(seat: number): string {
    return this.turn.playerName(seat);
  }

  /** Host pressed Start in the room lobby. */
  start(): void {
    this.turn.start();
  }

  assign(pid: string, action: SurvivorAction): void {
    this.turn.send({ type: "assign", pid, action });
  }

  endDay(): void {
    this.turn.send({ type: "end" });
  }

  rematch(): void {
    this.turn.send({ type: "rematch" });
  }

  destroy(): void {
    this.turn.destroy();
  }
}
