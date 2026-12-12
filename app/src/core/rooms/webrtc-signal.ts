/**
 * Signaling contract for the WebRTC spike. Production signaling can live in
 * Realtime Database (ephemeral, cheap) while the lobby stays in Firestore.
 */
export type SignalKind = "offer" | "answer" | "ice";

export interface SignalMessage {
  from: string;
  to: string;
  kind: SignalKind;
  payload: unknown;
  at: number;
}

export interface SignalTransport {
  send(message: SignalMessage): void;
  subscribe(uid: string, handler: (message: SignalMessage) => void): () => void;
}

export function isSignalMessage(value: unknown): value is SignalMessage {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<SignalMessage>;
  return (
    typeof entry.from === "string" &&
    typeof entry.to === "string" &&
    (entry.kind === "offer" || entry.kind === "answer" || entry.kind === "ice") &&
    typeof entry.at === "number"
  );
}
