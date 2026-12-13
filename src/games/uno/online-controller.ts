import type { RoomAction, RoomContext } from "../../core/rooms/types";
import type { UnoCard, UnoState } from "./logic";
import {
  type UnoHandSecret,
  type UnoOnlineAction,
  type UnoOnlineBridge,
  redactState,
} from "./online";
import type { UnoSession } from "./session";

/**
 * Wires an online Uno session to a RoomContext:
 * - host: applies actions, publishes a redacted state and each player's hand;
 * - guest: sends intents, receives the public state plus its own secret.
 */
export class UnoOnline implements UnoOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<UnoState, UnoOnlineAction>;
  private readonly session: UnoSession;
  private readonly stops: Array<() => void> = [];
  private lastPublic: UnoState | null = null;
  private lastHand: UnoCard[] | null = null;

  constructor(room: RoomContext<UnoState, UnoOnlineAction>, session: UnoSession) {
    this.room = room;
    this.session = session;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;

    session.setOnline(this);
    this.stops.push(
      room.onState((state) => {
        this.lastPublic = state;
        this.apply();
      }),
      room.onAction((action) => this.handleAction(action)),
      room.onSecret((data) => {
        const secret = data as UnoHandSecret | null;
        this.lastHand = secret?.hand ?? null;
        this.apply();
      }),
    );
  }

  get names(): string[] {
    const names = ["P1", "P2", "P3", "P4"];
    for (const player of this.room.players()) names[player.seat] = player.name;
    return names;
  }

  get playerCount(): number {
    return this.room.players().length;
  }

  send(action: UnoOnlineAction): void {
    this.room.sendAction(action.type, action);
  }

  publish(state: UnoState): void {
    if (!this.isHost) return;
    this.room.publishState(redactState(state));
    for (const player of this.room.players()) {
      const hand = state.players[player.seat]?.hand ?? [];
      this.room.publishSecret(player.uid, { seat: player.seat, hand } satisfies UnoHandSecret);
    }
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private apply(): void {
    if (this.isHost || !this.lastPublic || !this.lastHand) return;
    this.session.applyPublishedState(this.lastPublic, this.lastHand);
  }

  private handleAction(action: RoomAction<UnoOnlineAction>): void {
    if (!this.isHost) return;
    this.session.applyOnlineAction(action.payload, action.seat);
  }
}
