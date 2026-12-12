import type {
  RoomAction,
  RoomAdapter,
  RoomContext,
  RoomPlayer,
  SeatIndex,
} from "./types";

/**
 * Game-facing wrapper around a RoomAdapter.
 *
 * The host is authoritative: every action (its own and guests') is delivered
 * through `onAction`, and the host publishes the resulting state. Guests only
 * write intents. Hidden information travels through per-player secrets.
 */
export class RoomSession<State, Action> implements RoomContext<State, Action> {
  readonly code: string;
  readonly gameId: string;
  readonly maxPlayers: number;
  readonly isHost: boolean;

  private currentSeat: SeatIndex;
  private readonly adapter: RoomAdapter<State, Action>;
  private playerList: RoomPlayer[];
  private readonly stateHandlers = new Set<(state: State, version: number) => void>();
  private readonly actionHandlers = new Set<(action: RoomAction<Action>) => void>();
  private readonly playerHandlers = new Set<(players: RoomPlayer[]) => void>();
  private localActionId = 0;

  constructor(adapter: RoomAdapter<State, Action>) {
    this.adapter = adapter;
    this.gameId = adapter.gameId;
    this.code = adapter.code;
    this.maxPlayers = adapter.maxPlayers;
    this.currentSeat = adapter.seat;
    this.isHost = adapter.isHost;
    this.playerList = adapter.getPlayers();

    adapter.setCallbacks({
      onPlayers: (players) => {
        this.playerList = players;
        const mine = players.find((player) => player.uid === this.adapter.uid);
        if (mine) this.currentSeat = mine.seat;
        for (const handler of this.playerHandlers) handler(players);
      },
      onState: (state, version) => {
        for (const handler of this.stateHandlers) handler(state, version);
      },
      onAction: (action) => {
        for (const handler of this.actionHandlers) handler(action);
      },
      onError: (error) => {
        console.error(`[room ${this.code}]`, error);
      },
    });
  }

  players(): RoomPlayer[] {
    return this.playerList;
  }

  get seat(): SeatIndex {
    return this.currentSeat;
  }

  swapSeats(): void {
    if (!this.isHost) return;
    void this.adapter.swapSeats().catch((error: unknown) => {
      console.error(`[room ${this.code}]`, error);
    });
  }

  sendAction(type: string, payload?: Action): void {
    if (this.isHost) {
      // The host applies its own action through the same path as guest ones.
      this.localActionId += 1;
      const action: RoomAction<Action> = {
        id: `local-${this.localActionId}`,
        uid: this.adapter.uid,
        seat: this.seat,
        type,
        payload: payload as Action,
        createdAt: Date.now(),
      };
      for (const handler of this.actionHandlers) handler(action);
      return;
    }
    void this.adapter.sendAction(type, payload as Action).catch((error: unknown) => {
      console.error(`[room ${this.code}]`, error);
    });
  }

  publishState(state: State): void {
    if (!this.isHost) throw new Error("Only the host can publish state.");
    void this.adapter.publishState(state).catch((error: unknown) => {
      console.error(`[room ${this.code}]`, error);
    });
  }

  publishSecret(uid: string, data: unknown): void {
    if (!this.isHost) throw new Error("Only the host can publish secrets.");
    void this.adapter.publishSecret(uid, data).catch((error: unknown) => {
      console.error(`[room ${this.code}]`, error);
    });
  }

  onSecret(handler: (data: unknown) => void): () => void {
    return this.adapter.subscribeSecret(this.adapter.uid, handler);
  }

  onState(handler: (state: State, version: number) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  onAction(handler: (action: RoomAction<Action>) => void): () => void {
    this.actionHandlers.add(handler);
    return () => this.actionHandlers.delete(handler);
  }

  onPlayers(handler: (players: RoomPlayer[]) => void): () => void {
    this.playerHandlers.add(handler);
    return () => this.playerHandlers.delete(handler);
  }

  async leave(): Promise<void> {
    await this.adapter.leave();
  }
}
