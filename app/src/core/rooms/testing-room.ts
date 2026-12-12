/*
 * In-memory RoomContext peers for transport tests. It mirrors the real rules:
 * the host applies every action (its own and the guests') and publishes state;
 * guests only send intents. Secrets are delivered per uid and replayed on
 * reconnect, like a Firestore snapshot.
 *
 * This is test support, not production code: delivery is synchronous (state
 * replays are queued as microtasks) so tests stay deterministic.
 */
import type { RoomAction, RoomContext, RoomPlayer, SeatIndex } from "./types";

export interface TestRoomPeerInput {
  uid?: string;
  name?: string;
  seat?: number;
}

export interface TestRoomPairOptions {
  gameId: string;
  code?: string;
  maxPlayers?: number;
  /** Default: host + guest. Pass 4 entries for 4P games. */
  players?: TestRoomPeerInput[];
  hostUid?: string;
  guestUid?: string;
}

export interface TestRoomPeer<S, A> {
  readonly uid: string;
  seat: SeatIndex;
  readonly context: RoomContext<S, A>;
  disconnect(): void;
  /** Reconnected context for the same uid/seat, replaying state and secrets. */
  reconnect(): RoomContext<S, A>;
}

export interface TestRoomPair<S, A> {
  host: RoomContext<S, A>;
  guest: RoomContext<S, A>;
  peers: TestRoomPeer<S, A>[];
  state(): S | null;
  version(): number;
  disconnectGuest(): void;
  reconnectGuest(): RoomContext<S, A>;
  disconnectPeer(uid: string): void;
  reconnectPeer(uid: string): RoomContext<S, A>;
  /** Permanently removes a peer from the roster (like leaving the room). */
  leavePeer(uid: string): void;
  players(): RoomPlayer[];
}

interface PeerRecord<S, A> {
  uid: string;
  name: string;
  seat: SeatIndex;
  connected: boolean;
  /** Permanently left the room (removed from the roster). */
  left: boolean;
  context: RoomContext<S, A>;
  stateHandlers: Set<(state: S, version: number) => void>;
  actionHandlers: Set<(action: RoomAction<A>) => void>;
  secretHandlers: Set<(data: unknown) => void>;
  playerHandlers: Set<(players: RoomPlayer[]) => void>;
}

export function createTestRoomPair<S, A>(options: TestRoomPairOptions): TestRoomPair<S, A> {
  const code = options.code ?? "TEST01";
  const hostUid = options.hostUid ?? options.players?.[0]?.uid ?? "host-uid";
  const guestUid = options.guestUid ?? options.players?.[1]?.uid ?? "guest-uid";
  const inputs: TestRoomPeerInput[] =
    options.players && options.players.length > 0
      ? options.players
      : [
          { uid: hostUid, name: "Host", seat: 0 },
          { uid: guestUid, name: "Guest", seat: 1 },
        ];
  const maxPlayers = options.maxPlayers ?? Math.max(2, inputs.length);

  let state: S | null = null;
  let version = 0;
  let actionSeq = 0;
  const secrets = new Map<string, unknown>();
  const records: PeerRecord<S, A>[] = [];

  const toPlayers = (): RoomPlayer[] =>
    records
      .filter((record) => !record.left)
      .map((record) => ({
        uid: record.uid,
        name: record.name,
        seat: record.seat,
        role: record === records[0] ? "host" : "guest",
        joinedAt: 1,
        lastSeen: record.connected ? Date.now() : 0,
      }));

  const hostRecord = (): PeerRecord<S, A> => records[0]!;

  const deliverAction = (action: RoomAction<A>): void => {
    for (const handler of [...hostRecord().actionHandlers]) handler(action);
  };

  const makeContext = (record: PeerRecord<S, A>): RoomContext<S, A> => ({
    code,
    gameId: options.gameId,
    maxPlayers,
    get seat() {
      return record.seat;
    },
    get isHost() {
      return record === records[0];
    },
    players: () => toPlayers(),
    sendAction(type, payload) {
      if (!record.connected) return;
      actionSeq += 1;
      deliverAction({
        id: `${record.uid}-${actionSeq}`,
        uid: record.uid,
        seat: record.seat,
        type,
        payload: payload as A,
        createdAt: actionSeq,
      });
    },
    publishState(next) {
      if (record !== records[0]) throw new Error("Only the host can publish state.");
      state = next;
      version += 1;
      for (const peer of records) {
        if (!peer.connected) continue;
        for (const handler of [...peer.stateHandlers]) handler(next, version);
      }
    },
    publishSecret(targetUid, data) {
      if (record !== records[0]) throw new Error("Only the host can publish secrets.");
      secrets.set(targetUid, data);
      const target = records.find((peer) => peer.uid === targetUid);
      if (!target?.connected) return;
      for (const handler of [...target.secretHandlers]) handler(data);
    },
    swapSeats() {
      if (record !== records[0]) return;
      const seats = records.map((peer) => peer.seat);
      records.forEach((peer, index) => {
        peer.seat = seats[(index + 1) % seats.length] as SeatIndex;
      });
      const players = toPlayers();
      for (const peer of records) {
        for (const handler of [...peer.playerHandlers]) handler(players);
      }
    },
    onSecret(handler) {
      record.secretHandlers.add(handler);
      if (secrets.has(record.uid)) {
        const data = secrets.get(record.uid);
        queueMicrotask(() => {
          if (record.secretHandlers.has(handler)) handler(data);
        });
      }
      return () => record.secretHandlers.delete(handler);
    },
    onState(handler) {
      record.stateHandlers.add(handler);
      if (state !== null) {
        const snapshot = state;
        const snapshotVersion = version;
        queueMicrotask(() => {
          if (record.stateHandlers.has(handler)) handler(snapshot, snapshotVersion);
        });
      }
      return () => record.stateHandlers.delete(handler);
    },
    onAction(handler) {
      if (record !== records[0]) return () => {};
      record.actionHandlers.add(handler);
      return () => record.actionHandlers.delete(handler);
    },
    onPlayers(handler) {
      record.playerHandlers.add(handler);
      return () => record.playerHandlers.delete(handler);
    },
    async leave() {
      record.connected = false;
    },
  });

  for (const [index, input] of inputs.entries()) {
    const record: PeerRecord<S, A> = {
      uid: input.uid ?? `player-${index}`,
      name: input.name ?? `P${index + 1}`,
      seat: (input.seat ?? index) as SeatIndex,
      connected: true,
      left: false,
      context: undefined as unknown as RoomContext<S, A>,
      stateHandlers: new Set(),
      actionHandlers: new Set(),
      secretHandlers: new Set(),
      playerHandlers: new Set(),
    };
    record.context = makeContext(record);
    records.push(record);
  }

  const peers: TestRoomPeer<S, A>[] = records.map((record) => ({
    get uid() {
      return record.uid;
    },
    get seat() {
      return record.seat;
    },
    get context() {
      return record.context;
    },
    disconnect: () => disconnectPeer(record.uid),
    reconnect: () => reconnectPeer(record.uid),
  }));

  function peerRecord(uid: string): PeerRecord<S, A> {
    const record = records.find((peer) => peer.uid === uid);
    if (!record) throw new Error(`Unknown test peer: ${uid}`);
    return record;
  }

  function disconnectPeer(uid: string): void {
    const record = peerRecord(uid);
    record.connected = false;
    record.stateHandlers.clear();
    record.actionHandlers.clear();
    record.secretHandlers.clear();
    record.playerHandlers.clear();
  }

  function reconnectPeer(uid: string): RoomContext<S, A> {
    const record = peerRecord(uid);
    record.connected = true;
    return record.context;
  }

  function leavePeer(uid: string): void {
    const record = peerRecord(uid);
    record.left = true;
    record.connected = false;
    record.stateHandlers.clear();
    record.actionHandlers.clear();
    record.secretHandlers.clear();
    const players = toPlayers();
    for (const peer of records) {
      for (const handler of [...peer.playerHandlers]) handler(players);
    }
  }

  return {
    host: records[0]!.context,
    guest: records[1]!.context,
    peers,
    state: () => state,
    version: () => version,
    disconnectGuest: () => disconnectPeer(records[1]!.uid),
    reconnectGuest: () => reconnectPeer(records[1]!.uid),
    disconnectPeer,
    reconnectPeer,
    leavePeer,
    players: () => toPlayers(),
  };
}
