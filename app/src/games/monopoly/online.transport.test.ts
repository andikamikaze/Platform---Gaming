/*
 * Transport-level test: four RoomContexts drive the real MonopolyOnline
 * controller, so host authority, four-seat turn rotation, intent rejection
 * and reconnect are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import type { MonopolyState } from "./logic";
import { MonopolyOnline } from "./online-controller";
import { redactMonopolyState, type OnlineMonopolyAction } from "./online";
import { MonopolySession } from "./session";

const NAMES = ["Ana", "Budi", "Cici", "Dodi"];

function setup() {
  const pair = createTestRoomPair<MonopolyState, OnlineMonopolyAction>({
    gameId: "monopoly",
    maxPlayers: 4,
    players: NAMES.map((name, seat) => ({ uid: `uid-${seat}`, name, seat })),
  });
  const sessions = NAMES.map(() => new MonopolySession());
  const controllers = pair.peers.map(
    (peer, seat) => new MonopolyOnline(peer.context, sessions[seat]!),
  );
  sessions[0]!.startOnline();
  return { pair, sessions, controllers };
}

type Pair = ReturnType<typeof setup>["pair"];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function expectSynced(host: MonopolySession, sessions: MonopolySession[]): void {
  const publicState = redactMonopolyState(host.state);
  for (let seat = 1; seat < sessions.length; seat += 1) {
    expect(sessions[seat]!.state, `seat ${seat}`).toEqual(publicState);
  }
}

/** Runs every queued timed step until the host needs a player decision. */
function drain(host: MonopolySession): void {
  let guard = 0;
  while (host.needsAuto && guard < 500) {
    expect(host.runAuto()).toBe(true);
    guard += 1;
  }
  expect(guard).toBeLessThan(500);
}

/** One real seat intent (roll, then pass if a deed is pending). */
function takeTurn(pair: Pair, host: MonopolySession): number {
  const seat = host.state.turn;
  pair.peers[seat]!.context.sendAction("roll", { type: "roll" });
  drain(host);
  if (host.state.phase === "buy") {
    pair.peers[seat]!.context.sendAction("pass", { type: "pass" });
    drain(host);
  }
  return seat;
}

function playUntil(pair: Pair, host: MonopolySession, predicate: (seat: number) => boolean): void {
  for (let guard = 0; guard < 200 && host.state.phase !== "over"; guard += 1) {
    if (predicate(host.state.turn)) return;
    takeTurn(pair, host);
  }
  if (!predicate(host.state.turn)) throw new Error("turn never reached");
}

describe("monopoly online transport", () => {
  it("applies each of the four seats' intents in turn and keeps every view in sync", () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    expect(host.state.players).toHaveLength(4);
    expect(host.state.names).toEqual(NAMES);
    expect(host.state.seatActor).toEqual([0, 1, 3, 4]);

    const seen = new Set<number>();
    for (let guard = 0; guard < 80 && seen.size < 4 && host.state.phase !== "over"; guard += 1) {
      seen.add(takeTurn(pair, host));
      expectSynced(host, sessions);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    expect(pair.players().map((player) => player.seat).sort()).toEqual([0, 1, 2, 3]);
  });

  it("rejects an out-of-turn or illegal intent without changing the host state", () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    const turn = host.state.turn;
    const wrongSeat = (turn + 1) % 4;
    const before = JSON.stringify(host.state);

    pair.peers[wrongSeat]!.context.sendAction("roll", { type: "roll" });
    expect(JSON.stringify(host.state)).toBe(before);

    pair.peers[turn]!.context.sendAction("buy", { type: "buy" });
    expect(JSON.stringify(host.state)).toBe(before);
  });

  it("keeps the host running while a peer is gone, then catches up and acts on reconnect", async () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    takeTurn(pair, host);
    takeTurn(pair, host);

    // A guest seat (never the host) drops out mid-match.
    const victim = host.state.turn === 3 ? 1 : host.state.turn + 1;
    const uid = pair.peers[victim]!.uid;
    const versionBefore = pair.version();
    pair.disconnectPeer(uid);

    // The host keeps applying the connected seats' intents.
    takeTurn(pair, host);
    expect(pair.version()).toBeGreaterThan(versionBefore);

    const room = pair.reconnectPeer(uid);
    const fresh = new MonopolySession();
    const controller = new MonopolyOnline(room, fresh);
    expect(controller.seat).toBe(victim);
    await tick();
    expect(fresh.state).toEqual(redactMonopolyState(host.state));
    sessions[victim] = fresh;
    expectSynced(host, sessions);

    playUntil(pair, host, (seat) => seat === victim);
    const rollId = host.state.rollId;
    room.sendAction("roll", { type: "roll" });
    expect(host.state.rollId).toBe(rollId + 1);
  });

  it("keeps the encoded mid-game state well under Firestore's 1 MiB document limit", () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    for (let turn = 0; turn < 8 && host.state.phase !== "over"; turn += 1) takeTurn(pair, host);

    const size = JSON.stringify(redactMonopolyState(host.state)).length;
    expect(size).toBeLessThan(256 * 1024);
  });
});
