/*
 * Transport-level test: four RoomContexts drive the real BeatOnline
 * controller, so host authority, four-seat intents, rejection and reconnect
 * are exercised on top of the pure shared-jam rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { ROWS } from "./logic";
import { type BeatOnlineAction, type BeatOnlineState, applyBeatOnline } from "./online";
import { BeatOnline } from "./online-controller";
import { BeatMakerSession } from "./session";

const PLAYERS = [
  { uid: "p1", name: "Ana", seat: 0 },
  { uid: "p2", name: "Budi", seat: 1 },
  { uid: "p3", name: "Cici", seat: 2 },
  { uid: "p4", name: "Dodi", seat: 3 },
];

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function setup() {
  const pair = createTestRoomPair<BeatOnlineState, BeatOnlineAction>({
    gameId: "beat-maker",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const controllers = pair.peers.map((peer) => new BeatOnline(peer.context, new BeatMakerSession()));
  const host = controllers[0];
  if (!host) throw new Error("missing host controller");
  host.start();
  return { pair, controllers, host };
}

function controllerAt(controllers: readonly BeatOnline[], seat: number): BeatOnline {
  const controller = controllers[seat];
  if (!controller) throw new Error(`missing controller for seat ${seat}`);
  return controller;
}

describe("beat-maker online transport", () => {
  it("keeps all four seat views on the host grid when each seat toggles a different step", () => {
    const { controllers, host } = setup();
    const edits = [
      { seat: 0, r: 0, s: 0 },
      { seat: 1, r: 1, s: 4 },
      { seat: 2, r: 2, s: 8 },
      { seat: 3, r: 3, s: 12 },
    ];

    for (const edit of edits) {
      controllerAt(controllers, edit.seat).send({ type: "toggle", r: edit.r, s: edit.s });
    }

    for (const edit of edits) {
      expect(host.state.grid[edit.r]?.[edit.s], `pad ${edit.r}:${edit.s}`).toBe(true);
    }
    expect(host.state.version).toBe(edits.length);
    controllers.forEach((controller, seat) => {
      expect(controller.state, `seat ${seat}`).toEqual(host.state);
      expect(controller.state.seats.map((entry) => entry.seat)).toEqual([0, 1, 2, 3]);
    });
  });

  it("rejects an out-of-range pad or an unknown seat without changing the host state", () => {
    const { controllers, host } = setup();
    const seatOne = controllerAt(controllers, 1);
    const before = JSON.stringify(host.state);

    seatOne.send({ type: "toggle", r: ROWS, s: 0 });
    expect(JSON.stringify(host.state)).toBe(before);

    seatOne.send({ type: "toggle", r: 0, s: -1 });
    expect(JSON.stringify(host.state)).toBe(before);

    const badSeat = applyBeatOnline(host.state, 9, { type: "toggle", r: 0, s: 0 });
    expect(badSeat.error).toBeDefined();
    expect(badSeat.state).toBe(host.state);

    const badTempo = applyBeatOnline(host.state, 1, { type: "bpm", delta: Number.NaN });
    expect(badTempo.error).toBeDefined();
    expect(badTempo.state).toBe(host.state);
  });

  it("lets the host keep jamming while a seat is away and catches the seat up on reconnect", async () => {
    const { pair, controllers, host } = setup();
    const away = controllerAt(controllers, 2);
    pair.disconnectPeer("p3");
    const stale = JSON.stringify(away.state);

    host.send({ type: "toggle", r: 4, s: 0 });
    controllerAt(controllers, 1).send({ type: "toggle", r: 5, s: 2 });
    expect(host.state.grid[4]?.[0]).toBe(true);
    expect(host.state.grid[5]?.[2]).toBe(true);
    expect(JSON.stringify(away.state)).toBe(stale);

    const room = pair.reconnectPeer("p3");
    const revived = new BeatOnline(room, new BeatMakerSession());
    await tick();
    expect(revived.state).toEqual(host.state);

    revived.send({ type: "toggle", r: 6, s: 6 });
    expect(host.state.grid[6]?.[6]).toBe(true);
    expect(revived.state.grid[6]?.[6]).toBe(true);
  });
});
