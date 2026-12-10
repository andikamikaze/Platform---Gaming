import type { SeatIndex } from "../../shared/player";
export type { SeatIndex } from "../../shared/player";
export { MAX_SEATS } from "../../shared/player";

export interface RoomPlayer {
  uid: string;
  name: string;
  seat: SeatIndex;
  role: "host" | "guest";
  joinedAt: number;
  lastSeen: number;
}

export type RoomStatus = "waiting" | "playing" | "finished" | "closed";
export type RoomMode = "room" | "coop";

export interface RoomData<State = unknown> {
  code: string;
  gameId: string;
  hostUid: string;
  mode: RoomMode;
  status: RoomStatus;
  maxPlayers: number;
  players: Record<string, RoomPlayer>;
  state: State | null;
  stateVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface RoomAction<Action = unknown> {
  id: string;
  uid: string;
  seat: SeatIndex;
  type: string;
  payload: Action;
  createdAt: number;
}

export interface RoomCallbacks<State, Action> {
  onState?: (state: State, version: number) => void;
  onAction?: (action: RoomAction<Action>) => void;
  onPlayers?: (players: RoomPlayer[]) => void;
  onError?: (error: Error) => void;
}

/**
 * Backend-agnostic room contract. Games depend on this, never on Firestore.
 * Firestore is the first implementation; RTDB can be added later for
 * latency-sensitive relays without touching game code.
 */
export interface RoomAdapter<State, Action> {
  readonly code: string;
  readonly uid: string;
  readonly isHost: boolean;
  readonly seat: SeatIndex;
  connect(): Promise<void>;
  /** Removes the player from the room (host closes it). */
  leave(): Promise<void>;
  /** Stops listeners and heartbeat without changing room membership. */
  disconnect(): Promise<void>;
  publishState(state: State): Promise<void>;
  sendAction(type: string, payload: Action): Promise<void>;
  setCallbacks(callbacks: RoomCallbacks<State, Action>): void;
}
