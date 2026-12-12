/**
 * SignalTransport over Firebase Realtime Database.
 *
 * Layout: rooms/{code}/signal/{recipientUid}/{pushId} = SignalMessage
 * RTDB suits signaling well: ephemeral, cheap and low latency. The existing
 * legacy RTDB rules already allow authenticated access under rooms/.
 */
import { onChildAdded, push, ref, type Database } from "firebase/database";
import { isSignalMessage, type SignalMessage, type SignalTransport } from "./webrtc-signal";

export function createRtdbSignal(db: Database, roomCode: string): SignalTransport {
  return {
    send(message: SignalMessage): void {
      void push(ref(db, `rooms/${roomCode}/signal/${message.to}`), message);
    },
    subscribe(uid: string, handler: (message: SignalMessage) => void): () => void {
      return onChildAdded(ref(db, `rooms/${roomCode}/signal/${uid}`), (snapshot) => {
        const value: unknown = snapshot.val();
        if (isSignalMessage(value)) handler(value);
      });
    },
  };
}
