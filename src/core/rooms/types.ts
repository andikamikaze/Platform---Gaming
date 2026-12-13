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
 * Game-facing room API. Games depend on this (injected through GameServices),
 * never on Firebase or on the adapter implementation.
 */
export interface RoomContext<State = unknown, Action = unknown> {
  readonly code: string;
  readonly gameId: string;
  readonly maxPlayers: number;
  readonly seat: SeatIndex;
  readonly isHost: boolean;
  players(): RoomPlayer[];
  /** Guests write an intent; the host sees every action, including its own. */
  sendAction(type: string, payload?: Action): void;
  /** Host only: publish the authoritative state to every player. */
  publishState(state: State): void;
  /** Host only: write a private payload for one player (hidden hands, roles). */
  publishSecret(uid: string, data: unknown): void;
  /** Host only: rotate seats between players while in the lobby. */
  swapSeats(): void;
  /** Private payload written for this player by the host. */
  onSecret(handler: (data: unknown) => void): () => void;
  onState(handler: (state: State, version: number) => void): () => void;
  onAction(handler: (action: RoomAction<Action>) => void): () => void;
  onPlayers(handler: (players: RoomPlayer[]) => void): () => void;
  leave(): Promise<void>;
}

/**
 * Backend-agnostic room contract. Games depend on this, never on Firestore.
 * Firestore is the first implementation; RTDB can be added later for
 * latency-sensitive relays without touching game code.
 */
export interface RoomAdapter<State, Action> {
  readonly code: string;
  readonly uid: string;
  readonly gameId: string;
  readonly isHost: boolean;
  readonly seat: SeatIndex;
  readonly maxPlayers: number;
  connect(): Promise<void>;
  /** Removes the player from the room (host closes it). */
  leave(): Promise<void>;
  /** Stops listeners and heartbeat without changing room membership. */
  disconnect(): Promise<void>;
  publishState(state: State): Promise<void>;
  sendAction(type: string, payload: Action): Promise<void>;
  /** Host writes a private payload (hidden hand) for one player. */
  publishSecret(uid: string, data: unknown): Promise<void>;
  /** Host only: rotate seats between active players (lobby). */
  swapSeats(): Promise<void>;
  /** Listen to this player's private payload. Returns an unsubscribe fn. */
  subscribeSecret(uid: string, handler: (data: unknown) => void): () => void;
  /** Latest known player list, for callers that attach after connect(). */
  getPlayers(): RoomPlayer[];
  setCallbacks(callbacks: RoomCallbacks<State, Action>): void;
}
