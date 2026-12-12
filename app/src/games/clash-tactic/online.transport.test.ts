/*
 * Transport-level test: four RoomContexts drive the real OnlineTurnRoom
 * controller, so host authority, guest intents, the host clock and reconnect
 * are exercised on top of the pure online rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import { seededRand } from "./logic";
import {
  type OnlineClashAction,
  type OnlineClashState,
  applyOnlineClash,
  createOnlineClashState,
} from "./online";

const PLAYERS = [
  { uid: "p0", name: "Host", seat: 0 },
  { uid: "p1", name: "P1", seat: 1 },
  { uid: "p2", name: "P2", seat: 2 },
  { uid: "p3", name: "P3", seat: 3 },
];

function optionsFor(random: () => number) {
  return {
    createState: (round: number, scores: number[]) =>
      createOnlineClashState(round, scores, random, 0, [0, 1, 2, 3]),
    apply: (state: OnlineClashState, seat: number, action: OnlineClashAction) =>
      applyOnlineClash(state, seat, action, random),
    onChange: () => {},
    autoStart: false,
  };
}

function setup() {
  const pair = createTestRoomPair<OnlineClashState, OnlineClashAction>({
    gameId: "clash-tactic",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer, index) => new OnlineTurnRoom(peer.context, optionsFor(seededRand(17 + index))),
  );
  const host = rooms[0];
  if (!host) throw new Error("host controller missing");
  host.start();
  return { pair, rooms, host };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("clash-tactic online transport", () => {
  it("applies host actions and mirrors them to every seat", () => {
    const { rooms, host } = setup();
    const mine = host.state.seats[0];
    if (!mine) throw new Error("host seat missing");
    mine.player.shop = ["slinger", null, null];
    mine.player.elixir = 5;

    rooms[0]?.send({ type: "buy", index: 0 });

    const owned = [...host.state.seats[0]!.player.board, ...host.state.seats[0]!.player.bench];
    expect(owned).toHaveLength(1);
    for (const room of rooms) expect(room.state).toEqual(host.state);
  });

  it("applies guest intents on the host and syncs all views", () => {
    const { rooms, host } = setup();
    const guestSeat = host.state.seats[1];
    if (!guestSeat) throw new Error("guest seat missing");
    guestSeat.player.shop = ["slinger", null, null];
    guestSeat.player.elixir = 5;

    rooms[1]?.send({ type: "buy", index: 0 });

    const owned = [...host.state.seats[1]!.player.board, ...host.state.seats[1]!.player.bench];
    expect(owned).toHaveLength(1);
    for (const room of rooms) expect(room.state).toEqual(host.state);
  });

  it("rejects guest clock ticks without publishing", () => {
    const { pair, rooms, host } = setup();
    const before = JSON.stringify(host.state);
    const version = pair.version();

    rooms[2]?.send({ type: "tick", ms: 1000 });

    expect(JSON.stringify(host.state)).toBe(before);
    expect(pair.version()).toBe(version);
  });

  it("advances the phase timer only from the host", () => {
    const { rooms, host } = setup();
    const before = host.state.timer;
    rooms[0]?.send({ type: "tick", ms: 1000 });
    expect(host.state.timer).toBeCloseTo(before - 1);
  });

  it("ends deploy when all four seats are ready", () => {
    const { rooms, host } = setup();
    for (const room of rooms) room.send({ type: "ready" });
    expect(host.state.phase).toBe("battle");
    for (const room of rooms) expect(room.state).toEqual(host.state);
  });

  it("reconnects a peer mid-match with the latest state and accepts its next intent", async () => {
    const { pair, rooms, host } = setup();
    rooms[0]?.send({ type: "tick", ms: 1000 });
    pair.disconnectPeer("p2");
    rooms[0]?.send({ type: "tick", ms: 1000 });

    const reconnected = new OnlineTurnRoom(
      pair.reconnectPeer("p2"),
      optionsFor(seededRand(5)),
    );
    await tick();
    expect(reconnected.seat).toBe(2);
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "ready" });
    expect(host.state.seats[2]?.ready).toBe(true);
    expect(reconnected.state).toEqual(host.state);
  });
});
