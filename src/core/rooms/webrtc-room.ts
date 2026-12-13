/**
 * Builds a RealtimeMesh for a Firestore room: signaling rides RTDB, peer
 * connections are real browser WebRTC, and the lobby stays on RoomContext.
 */
import type { Database } from "firebase/database";
import { BrowserPeer } from "./browser-peer";
import { createRtdbSignal } from "./rtdb-signal";
import type { RoomContext } from "./types";
import { RealtimeMesh } from "./webrtc-mesh";

export interface RoomMeshOptions {
  db: Database;
  iceServers?: RTCIceServer[];
}

const DEFAULT_ICE: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

export function createRoomMesh(room: RoomContext, options: RoomMeshOptions): RealtimeMesh {
  const players = room.players();
  const me = players.find((player) => player.seat === room.seat);
  const others = players.filter((player) => player.seat !== room.seat);
  const host = others.find((player) => player.role === "host");
  const peerUids = room.isHost
    ? others.map((player) => player.uid)
    : host
      ? [host.uid]
      : others.slice(0, 1).map((player) => player.uid);

  return new RealtimeMesh({
    uid: me?.uid ?? `seat-${room.seat}`,
    isHost: room.isHost,
    peerUids,
    transport: createRtdbSignal(options.db, room.code),
    createPeer: () =>
      new BrowserPeer({ iceServers: options.iceServers ?? DEFAULT_ICE }),
  });
}
