/*
 * In-memory RealtimeMesh for transport tests: star topology like the real
 * mesh (host holds one channel per guest; guests only talk to the host).
 * Messages are delivered synchronously so tests stay deterministic.
 */
import type { RealtimeMessage } from "./realtime";
import type { MeshLike } from "./realtime-session";
import type { MeshMessage } from "./webrtc-mesh";

export interface TestMeshPeer {
  uid: string;
  mesh: MeshLike;
}

export interface TestMeshHub {
  host: MeshLike;
  guests: MeshLike[];
  peers: TestMeshPeer[];
  sent(): number;
}

export function createTestMesh(guestCount = 1): TestMeshHub {
  const uids = ["host-uid", ...Array.from({ length: guestCount }, (_, index) => `guest-uid-${index + 1}`)];
  const handlers = new Map<string, (message: MeshMessage) => void>();
  let sent = 0;

  const makeMesh = (uid: string, isHost: boolean): MeshLike => ({
    send(message: RealtimeMessage) {
      sent += 1;
      const envelope: MeshMessage = { from: uid, message };
      const targets = isHost ? uids.slice(1) : [uids[0] as string];
      for (const target of targets) handlers.get(target)?.(envelope);
    },
    onMessage(handler) {
      handlers.set(uid, handler);
      return () => {
        if (handlers.get(uid) === handler) handlers.delete(uid);
      };
    },
  });

  const peers: TestMeshPeer[] = uids.map((uid, index) => ({ uid, mesh: makeMesh(uid, index === 0) }));
  return {
    host: peers[0]!.mesh,
    guests: peers.slice(1).map((peer) => peer.mesh),
    peers,
    sent: () => sent,
  };
}
