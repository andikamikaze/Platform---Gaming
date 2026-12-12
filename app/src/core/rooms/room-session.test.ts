import { describe, expect, it, vi } from "vitest";
import { RoomSession } from "./room-session";
import type {
  RoomAdapter,
  RoomCallbacks,
  RoomPlayer,
  RoomStatus,
} from "./types";

type Action = { delta: number };

class FakeAdapter implements RoomAdapter<number, Action> {
  readonly code = "ABC123";
  readonly uid = "u1";
  readonly gameId = "fake-game";
  readonly isHost: boolean;
  readonly seat = 0 as const;
  readonly maxPlayers = 2;

  callbacks: RoomCallbacks<number, Action> = {};
  players: RoomPlayer[] = [
    { uid: "u1", name: "Host", seat: 0, role: "host", joinedAt: 1, lastSeen: 1 },
    { uid: "u2", name: "Guest", seat: 1, role: "guest", joinedAt: 1, lastSeen: 1 },
  ];
  status: RoomStatus = "waiting";
  secretHandler: ((data: unknown) => void) | null = null;

  constructor(isHost: boolean) {
    this.isHost = isHost;
  }

  async connect(): Promise<void> {}
  async leave(): Promise<void> {
    this.left = true;
  }
  left = false;
  async disconnect(): Promise<void> {}
  publishState = vi.fn(async () => {});
  sendAction = vi.fn(async () => {});
  publishSecret = vi.fn(async () => {});
  swapSeats = vi.fn(async () => {});
  subscribeSecret(_uid: string, handler: (data: unknown) => void): () => void {
    this.secretHandler = handler;
    return () => {
      this.secretHandler = null;
    };
  }
  getPlayers(): RoomPlayer[] {
    return this.players;
  }
  setCallbacks(callbacks: RoomCallbacks<number, Action>): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  emitAction(action: { id: string; uid: string; seat: 0 | 1; type: string; payload: Action; createdAt: number }): void {
    this.callbacks.onAction?.(action);
  }

  emitState(state: number, version: number): void {
    this.callbacks.onState?.(state, version);
  }
}

describe("RoomSession", () => {
  it("routes a host's own action through the same handler as guest actions", () => {
    const adapter = new FakeAdapter(true);
    const session = new RoomSession(adapter);
    const seen: number[] = [];
    session.onAction((action) => seen.push(action.payload.delta));

    session.sendAction("add", { delta: 2 });
    adapter.emitAction({
      id: "remote-1",
      uid: "u2",
      seat: 1,
      type: "add",
      payload: { delta: 3 },
      createdAt: 2,
    });

    expect(seen).toEqual([2, 3]);
    expect(adapter.sendAction).not.toHaveBeenCalled();
  });

  it("makes a guest write intents instead of applying them locally", () => {
    const adapter = new FakeAdapter(false);
    const session = new RoomSession(adapter);
    const seen = vi.fn();
    session.onAction(seen);

    session.sendAction("add", { delta: 5 });

    expect(seen).not.toHaveBeenCalled();
    expect(adapter.sendAction).toHaveBeenCalledWith("add", { delta: 5 });
  });

  it("fans out state, player and secret updates", () => {
    const adapter = new FakeAdapter(false);
    const session = new RoomSession(adapter);
    const states: Array<[number, number]> = [];
    const players: number[] = [];
    const secrets: unknown[] = [];

    session.onState((state, version) => states.push([state, version]));
    session.onPlayers((list) => players.push(list.length));
    session.onSecret((data) => secrets.push(data));

    adapter.emitState(7, 3);
    adapter.players = [...adapter.players];
    adapter.callbacks.onPlayers?.(adapter.players);
    adapter.secretHandler?.({ hand: ["card"] });

    expect(states).toEqual([[7, 3]]);
    expect(players).toEqual([2]);
    expect(secrets).toEqual([{ hand: ["card"] }]);
  });

  it("delegates leave to the adapter", async () => {
    const adapter = new FakeAdapter(true);
    const session = new RoomSession(adapter);
    await session.leave();
    expect(adapter.left).toBe(true);
  });

  it("swaps seats only for the host and follows seat changes", () => {
    const hostAdapter = new FakeAdapter(true);
    const host = new RoomSession(hostAdapter);
    expect(host.seat).toBe(0);

    hostAdapter.players = [
      { ...hostAdapter.players[0]!, seat: 1 },
      { ...hostAdapter.players[1]!, seat: 0 },
    ];
    hostAdapter.callbacks.onPlayers?.(hostAdapter.players);
    expect(host.seat).toBe(1);

    host.swapSeats();
    expect(hostAdapter.swapSeats).toHaveBeenCalled();

    const guestAdapter = new FakeAdapter(false);
    const guest = new RoomSession(guestAdapter);
    guest.swapSeats();
    expect(guestAdapter.swapSeats).not.toHaveBeenCalled();
  });
});
