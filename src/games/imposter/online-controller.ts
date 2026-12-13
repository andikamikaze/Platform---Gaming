/*
 * Bridges ImposterSession to a RoomContext. The host owns the authoritative
 * online state and applies every action (its own and the guests'); guests only
 * send intents and rebuild their view from the published state plus their own
 * secret document.
 */
import type { RoomAction, RoomContext } from "../../core/rooms/types";
import {
  ONLINE_SEATS,
  type ImposterOnlineBridge,
  type OnlineImposterAction,
  type OnlineImposterSecret,
  type OnlineImposterState,
  applyOnlineAction,
  dealOnlineMatch,
} from "./online";
import type { ImposterSession } from "./session";

export class ImposterOnline implements ImposterOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<OnlineImposterState, OnlineImposterAction>;
  private readonly session: ImposterSession;
  private readonly stops: Array<() => void> = [];
  private stateValue: OnlineImposterState | null = null;
  private secretValue: OnlineImposterSecret | null = null;
  private secrets: OnlineImposterSecret[] = [];
  private seed = 1;

  constructor(
    room: RoomContext<OnlineImposterState, OnlineImposterAction>,
    session: ImposterSession,
  ) {
    this.room = room;
    this.session = session;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;

    session.setOnline(this);
    this.stops.push(
      room.onState((state) => {
        this.stateValue = state;
        this.applyToSession();
      }),
      room.onSecret((data) => {
        this.secretValue = isSeatSecret(data) ? data : null;
        this.applyToSession();
      }),
      room.onAction((action) => this.receive(action)),
    );
  }

  get state(): OnlineImposterState | null {
    return this.stateValue;
  }

  get secret(): OnlineImposterSecret | null {
    return this.secretValue;
  }

  get names(): string[] {
    const names = Array.from({ length: ONLINE_SEATS }, (_, seat) => `P${seat + 1}`);
    for (const player of this.room.players()) names[player.seat] = player.name;
    return names;
  }

  /** Host deals the first match; guests wait for the published state. */
  start(): void {
    if (!this.isHost) return;
    this.deal(1, [], 0);
  }

  send(action: OnlineImposterAction): void {
    this.room.sendAction(action.type, action);
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private receive(action: RoomAction<OnlineImposterAction>): void {
    if (!this.isHost) return;
    if (action.seat < 0 || action.seat >= ONLINE_SEATS) return;
    if (!this.stateValue) return;
    if (action.payload.type === "rematch") {
      if (this.stateValue.phase !== "result" || !this.stateValue.over) return;
      this.deal(this.seed + 1, this.stateValue.scores, this.stateValue.rematch + 1);
      return;
    }
    const result = applyOnlineAction(
      this.stateValue,
      this.secrets,
      action.seat,
      action.payload,
    );
    if (!result.changed) return;
    this.stateValue = result.state;
    this.room.publishState(result.state);
    this.applyToSession();
  }

  private deal(seed: number, scores: readonly number[], rematch: number): void {
    const dealt = dealOnlineMatch({ names: this.names, seed, scores, rematch });
    this.seed = seed;
    this.secrets = dealt.secrets;
    this.stateValue = dealt.state;
    this.room.publishState(dealt.state);
    for (const player of this.room.players()) {
      const secret = dealt.secrets[player.seat];
      if (secret) this.room.publishSecret(player.uid, secret);
    }
    this.applyToSession();
  }

  private applyToSession(): void {
    this.session.applyPublishedOnline(this.stateValue, this.secretValue);
  }
}

function isSeatSecret(data: unknown): data is OnlineImposterSecret {
  if (!data || typeof data !== "object") return false;
  const record = data as Record<string, unknown>;
  return (
    typeof record.seat === "number" &&
    (record.role === "crew" || record.role === "imposter")
  );
}
