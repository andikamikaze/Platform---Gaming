/**
 * Realtime transport contract for action games. Firestore keeps the lobby and
 * persistent state; this channel only carries per-tick input and snapshots.
 */
export type RealtimeMessage =
  | { t: "input"; seat: number; seq: number; data: unknown }
  | { t: "snapshot"; tick: number; data: unknown }
  | { t: "event"; name: string; data?: unknown };

export interface RealtimeChannel {
  readonly isOpen: boolean;
  send(message: RealtimeMessage): void;
  onMessage(handler: (message: RealtimeMessage) => void): () => void;
  onOpen(handler: () => void): () => void;
  close(): void;
  /** Round-trip time in ms from the last ping, or null before one arrives. */
  latencyMs(): number | null;
}

export const DATA_CHANNEL_LABEL = "game";
