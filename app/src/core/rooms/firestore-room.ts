import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type QuerySnapshot,
} from "firebase/firestore";
import { ensureSignedIn, getFirebaseServices } from "../firebase/client";
import {
  HEARTBEAT_MS,
  PRESENCE_TIMEOUT_MS,
  checkJoin,
  clampMaxPlayers,
  isValidRoomCode,
  makeRoomCode,
  nextFreeSeat,
  normalizeRoomCode,
  rotateSeats,
} from "./room-logic";
import { decodeRoomValue, encodeRoomValue } from "./room-codec";
import type {
  RoomAdapter,
  RoomCallbacks,
  RoomData,
  RoomMode,
  RoomPlayer,
  SeatIndex,
} from "./types";

export class RoomCodeTakenError extends Error {
  constructor(code: string) {
    super(`Room code ${code} is already in use.`);
    this.name = "RoomCodeTakenError";
  }
}

export class RoomUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RoomUnavailableError";
  }
}

export interface FirestoreRoomConfig {
  code: string;
  uid: string;
  isHost: boolean;
  seat: SeatIndex;
  gameId: string;
  maxPlayers: number;
  mode: RoomMode;
}

/**
 * Host-authoritative Firestore room.
 *
 * - The room document holds seats, state and a version counter.
 * - Guests append actions to `rooms/{code}/actions`; the host consumes and
 *   deletes them after applying them.
 * - Presence is a heartbeat (`lastSeen`) because Firestore has no
 *   onDisconnect. Stale seats expire after PRESENCE_TIMEOUT_MS.
 *
 * This is intentionally casual-grade: no anti-cheat, no server authority.
 */
export class FirestoreRoomAdapter<State, Action> implements RoomAdapter<State, Action> {
  readonly code: string;
  readonly uid: string;
  readonly gameId: string;
  readonly isHost: boolean;
  readonly seat: SeatIndex;
  readonly maxPlayers: number;

  private readonly db: Firestore;
  private readonly roomRef: DocumentReference<DocumentData>;
  private readonly actionsRef: CollectionReference<DocumentData>;
  private callbacks: RoomCallbacks<State, Action> = {};
  private lastPlayers: RoomPlayer[] = [];
  private readonly unsubscribers: Array<() => void> = [];
  private readonly processedActions = new Set<string>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lastStateVersion = -1;
  private lastState: State | null = null;
  private connected = false;

  constructor(db: Firestore, config: FirestoreRoomConfig) {
    this.code = config.code;
    this.uid = config.uid;
    this.gameId = config.gameId;
    this.isHost = config.isHost;
    this.seat = config.seat;
    this.maxPlayers = config.maxPlayers;
    this.db = db;
    this.roomRef = doc(db, "rooms", config.code);
    this.actionsRef = collection(this.roomRef, "actions");
  }

  setCallbacks(callbacks: RoomCallbacks<State, Action>): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
    // The first snapshot may arrive before the session attaches its handlers.
    if (this.lastState !== null) this.callbacks.onState?.(this.lastState, this.lastStateVersion);
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    this.connected = true;

    const stopRoom = onSnapshot(
      this.roomRef,
      (snapshot) => {
        const room = snapshot.data() as RoomData<State> | undefined;
        if (!room) return;
        this.lastPlayers = Object.values(room.players ?? {}).sort((a, b) => a.seat - b.seat);
        this.callbacks.onPlayers?.(this.lastPlayers);
        if (
          room.state !== null &&
          room.state !== undefined &&
          room.stateVersion !== this.lastStateVersion
        ) {
          this.lastStateVersion = room.stateVersion;
          this.lastState = decodeRoomValue<State>(room.state);
          if (this.lastState !== null) this.callbacks.onState?.(this.lastState, room.stateVersion);
        }
      },
      (error) => this.callbacks.onError?.(error),
    );
    this.unsubscribers.push(stopRoom);

    if (this.isHost) {
      const actionsQuery = query(this.actionsRef, orderBy("createdAt", "asc"), limit(50));
      const stopActions = onSnapshot(
        actionsQuery,
        (snapshot) => {
          void this.processActions(snapshot);
        },
        (error) => this.callbacks.onError?.(error),
      );
      this.unsubscribers.push(stopActions);
    }

    this.heartbeat = setInterval(() => {
      void this.touchPresence();
    }, HEARTBEAT_MS);
  }

  async disconnect(): Promise<void> {
    if (this.heartbeat !== null) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
    for (const stop of this.unsubscribers.splice(0)) {
      try {
        stop();
      } catch {
        /* listener already closed */
      }
    }
    this.connected = false;
  }

  async leave(): Promise<void> {
    await this.disconnect();
    try {
      if (this.isHost) {
        await this.deleteActions();
        await deleteDoc(this.roomRef);
      } else {
        await updateDoc(this.roomRef, {
          [`players.${this.uid}`]: deleteField(),
          updatedAt: Date.now(),
        });
      }
    } catch (error) {
      this.callbacks.onError?.(toError(error));
    }
  }

  async publishState(state: State): Promise<void> {
    if (!this.isHost) throw new Error("Only the host can publish state.");
    await updateDoc(this.roomRef, {
      // Firestore rejects nested arrays (boards are arrays of rows).
      state: encodeRoomValue(state),
      stateVersion: increment(1),
      updatedAt: Date.now(),
    });
  }

  async sendAction(type: string, payload: Action): Promise<void> {
    if (this.isHost) return; // the host applies its own actions locally
    await addDoc(this.actionsRef, {
      uid: this.uid,
      seat: this.seat,
      type,
      payload: encodeRoomValue(payload),
      createdAt: Date.now(),
    });
  }

  async publishSecret(uid: string, data: unknown): Promise<void> {
    if (!this.isHost) throw new Error("Only the host can publish secrets.");
    await setDoc(doc(this.db, "rooms", this.code, "secrets", uid), {
      data: encodeRoomValue(data),
      updatedAt: Date.now(),
    });
  }

  async swapSeats(): Promise<void> {
    if (!this.isHost) throw new Error("Only the host can swap seats.");
    const rotated = rotateSeats(this.lastPlayers);
    if (rotated.length === 0) return;
    const update: Record<string, unknown> = { updatedAt: Date.now() };
    for (const { uid, seat } of rotated) update[`players.${uid}.seat`] = seat;
    await updateDoc(this.roomRef, update);
  }

  subscribeSecret(uid: string, handler: (data: unknown) => void): () => void {
    const secretRef = doc(this.db, "rooms", this.code, "secrets", uid);
    const stop = onSnapshot(
      secretRef,
      (snapshot) => handler(decodeRoomValue(snapshot.data()?.data)),
      (error) => this.callbacks.onError?.(error),
    );
    this.unsubscribers.push(stop);
    return () => {
      stop();
      const index = this.unsubscribers.indexOf(stop);
      if (index >= 0) this.unsubscribers.splice(index, 1);
    };
  }

  getPlayers(): RoomPlayer[] {
    return this.lastPlayers;
  }

  private async processActions(snapshot: QuerySnapshot<DocumentData>): Promise<void> {
    for (const change of snapshot.docChanges()) {
      if (change.type !== "added") continue;
      const id = change.doc.id;
      if (this.processedActions.has(id)) continue;
      this.processedActions.add(id);

      const data = change.doc.data();
      this.callbacks.onAction?.({
        id,
        uid: String(data.uid ?? ""),
        seat: (data.seat ?? 0) as SeatIndex,
        type: String(data.type ?? ""),
        payload: decodeRoomValue<Action>(data.payload) as Action,
        createdAt: Number(data.createdAt ?? 0),
      });

      try {
        await deleteDoc(change.doc.ref);
      } catch (error) {
        this.callbacks.onError?.(toError(error));
      }
    }
  }

  private async touchPresence(): Promise<void> {
    try {
      await updateDoc(this.roomRef, { [`players.${this.uid}.lastSeen`]: Date.now() });
    } catch (error) {
      this.callbacks.onError?.(toError(error));
    }
  }

  private async deleteActions(): Promise<void> {
    for (let batch = 0; batch < 5; batch += 1) {
      const snapshot = await getDocs(query(this.actionsRef, limit(100)));
      if (snapshot.empty) return;
      await Promise.all(snapshot.docs.map((entry) => deleteDoc(entry.ref)));
    }
  }
}

export interface CreateRoomOptions {
  gameId: string;
  playerName: string;
  maxPlayers?: number;
  mode?: RoomMode;
}

export async function createFirestoreRoom<State, Action>(
  options: CreateRoomOptions,
): Promise<FirestoreRoomAdapter<State, Action>> {
  const { db } = getFirebaseServices();
  const user = await ensureSignedIn();
  const maxPlayers = clampMaxPlayers(options.maxPlayers ?? 4);
  const playerName = options.playerName.trim() || "Player";
  const now = Date.now();

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = makeRoomCode();
    const roomRef = doc(db, "rooms", code);
    try {
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(roomRef);
        if (snapshot.exists()) throw new RoomCodeTakenError(code);
        const room: RoomData<null> = {
          code,
          gameId: options.gameId,
          hostUid: user.uid,
          mode: options.mode ?? "room",
          status: "waiting",
          maxPlayers,
          players: {
            [user.uid]: {
              uid: user.uid,
              name: playerName,
              seat: 0,
              role: "host",
              joinedAt: now,
              lastSeen: now,
            },
          },
          state: null,
          stateVersion: 0,
          createdAt: now,
          updatedAt: now,
        };
        transaction.set(roomRef, room);
      });

      const adapter = new FirestoreRoomAdapter<State, Action>(db, {
        code,
        uid: user.uid,
        isHost: true,
        seat: 0,
        gameId: options.gameId,
        maxPlayers,
        mode: options.mode ?? "room",
      });
      await adapter.connect();
      return adapter;
    } catch (error) {
      if (!(error instanceof RoomCodeTakenError)) throw error;
    }
  }

  throw new Error("Tidak berhasil membuat room. Coba lagi.");
}

export async function joinFirestoreRoom<State, Action>(
  codeInput: string,
  playerName: string,
): Promise<FirestoreRoomAdapter<State, Action>> {
  const code = normalizeRoomCode(codeInput);
  if (!isValidRoomCode(code)) throw new Error("Kode room harus 6 karakter.");

  const { db } = getFirebaseServices();
  const user = await ensureSignedIn();
  const name = playerName.trim() || "Player";
  const roomRef = doc(db, "rooms", code);

  const result = await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(roomRef);
    if (!snapshot.exists()) throw new RoomUnavailableError("Room tidak ditemukan.");

    const room = snapshot.data() as RoomData;
    const now = Date.now();
    const join = checkJoin(room, user.uid, now);
    if (!join.ok) throw new RoomUnavailableError(join.reason ?? "Room tidak tersedia.");

    const seat = join.seat ?? nextFreeSeat(room.players, now);
    if (seat === null || seat === undefined) throw new RoomUnavailableError("Room penuh.");

    const existing = room.players[user.uid];
    const players: Record<string, RoomPlayer> = {
      ...room.players,
      [user.uid]: {
        uid: user.uid,
        name,
        seat,
        role: user.uid === room.hostUid ? "host" : "guest",
        joinedAt: existing?.joinedAt ?? now,
        lastSeen: now,
      },
    };
    const activeCount = Object.values(players).filter(
      (player) => now - player.lastSeen <= PRESENCE_TIMEOUT_MS,
    ).length;

    transaction.update(roomRef, {
      players,
      status: activeCount >= 2 ? "playing" : "waiting",
      updatedAt: now,
    });

    return {
      seat,
      isHost: room.hostUid === user.uid,
      maxPlayers: room.maxPlayers,
      mode: room.mode,
      gameId: room.gameId,
    };
  });

  const adapter = new FirestoreRoomAdapter<State, Action>(db, {
    code,
    uid: user.uid,
    isHost: result.isHost,
    seat: result.seat,
    gameId: result.gameId,
    maxPlayers: result.maxPlayers,
    mode: result.mode,
  });
  await adapter.connect();
  return adapter;
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
