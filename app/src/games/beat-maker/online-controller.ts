/*
 * Bridges the shared Beat Maker jam to a RoomContext. The host applies every
 * intent (its own included) and publishes the snapshot; guests only send
 * intents and mirror the published state into their session.
 */
import type { RoomAction, RoomContext } from "../../core/rooms/types";
import type { BeatMakerSession } from "./session";
import {
  type BeatOnlineAction,
  type BeatOnlineSeat,
  type BeatOnlineState,
  applyBeatOnline,
  createBeatOnlineState,
  gridToSeq,
} from "./online";

export interface BeatOnlineOptions {
  /** Called for every state, local or remote, after the session was synced. */
  onChange?: (state: BeatOnlineState) => void;
}

export class BeatOnline {
  state: BeatOnlineState;
  version = 0;
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<BeatOnlineState, BeatOnlineAction>;
  private readonly session: BeatMakerSession;
  private readonly options: BeatOnlineOptions;
  private readonly stops: Array<() => void> = [];
  private started = false;
  private destroyed = false;

  constructor(
    room: RoomContext<BeatOnlineState, BeatOnlineAction>,
    session: BeatMakerSession,
    options: BeatOnlineOptions = {},
  ) {
    this.room = room;
    this.session = session;
    this.options = options;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    this.state = createBeatOnlineState({ seats: this.roomSeats(), bpm: session.bpm });

    this.stops.push(
      room.onState((state) => this.receive(state)),
      room.onAction((action) => this.handleAction(action)),
      room.onPlayers(() => this.handlePlayers()),
    );
  }

  get playerCount(): number {
    return this.room.players().length;
  }

  get playerNames(): string[] {
    return this.state.seats.map((entry) => entry.name);
  }

  /** Host pressed Start in the room lobby: publish the opening jam. */
  start(): void {
    if (!this.isHost || this.started || this.playerCount < 2) return;
    this.started = true;
    this.state = createBeatOnlineState({ seats: this.roomSeats(), bpm: this.session.bpm });
    this.version = this.state.version;
    this.applySession(this.state);
    this.room.publishState(this.state);
  }

  /** Every local input, host included, goes through the room as an intent. */
  send(action: BeatOnlineAction): void {
    if (this.destroyed) return;
    this.room.sendAction(action.type, action);
  }

  toggle(r: number, s: number): void {
    this.send({ type: "toggle", r, s });
  }

  nudgeBpm(delta: number): void {
    this.send({ type: "bpm", delta });
  }

  setPlaying(playing: boolean): void {
    this.send({ type: playing ? "play" : "stop" });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const stop of this.stops) stop();
    this.stops.length = 0;
  }

  private roomSeats(): BeatOnlineSeat[] {
    return this.room
      .players()
      .map((player) => ({ seat: player.seat, uid: player.uid, name: player.name }))
      .sort((a, b) => a.seat - b.seat);
  }

  private receive(state: BeatOnlineState): void {
    this.state = state;
    this.version = state.version;
    this.started = true;
    this.applySession(state);
    this.options.onChange?.(state);
  }

  private handleAction(action: RoomAction<BeatOnlineAction>): void {
    if (!this.isHost || this.destroyed) return;
    const result = applyBeatOnline(this.state, action.seat, action.payload);
    if (result.error) return;
    this.state = result.state;
    this.version = this.state.version;
    this.started = true;
    this.applySession(this.state);
    this.room.publishState(this.state);
    this.options.onChange?.(this.state);
  }

  private handlePlayers(): void {
    if (!this.isHost) return;
    const seats = this.roomSeats();
    if (!this.started) {
      this.state = { ...this.state, seats };
      return;
    }
    const unchanged =
      this.state.seats.length === seats.length &&
      this.state.seats.every((entry, index) => {
        const next = seats[index];
        return next !== undefined && entry.seat === next.seat && entry.uid === next.uid;
      });
    if (unchanged) return;
    this.state = { ...this.state, seats, version: this.state.version + 1 };
    this.room.publishState(this.state);
  }

  private applySession(state: BeatOnlineState): void {
    this.session.seq = gridToSeq(state.grid);
    this.session.bpm = state.bpm;
    this.session.campaignMode = false;
    this.session.cleared = false;
    this.session.score = 0;
  }
}
