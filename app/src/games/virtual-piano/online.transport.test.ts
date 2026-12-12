/*
 * Transport-level test: four RoomContexts drive the real VirtualPianoOnline
 * controller, so host authority, guest intents, shared-melody sync and
 * reconnect are exercised on top of the pure online reducer.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import {
  type OnlinePianoAction,
  type OnlinePianoState,
  applyOnlinePiano,
  createOnlinePianoState,
} from "./online";
import { VirtualPianoOnline } from "./online-controller";

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function setup() {
  const pair = createTestRoomPair<OnlinePianoState, OnlinePianoAction>({
    gameId: "virtual-piano",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const host = new VirtualPianoOnline(pair.host);
  const controllers = pair.peers.map((peer, index) =>
    index === 0 ? host : new VirtualPianoOnline(peer.context),
  );
  host.start();
  return { pair, host, controllers };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("virtual-piano shared melody transport", () => {
  it("lets every seat add notes and keeps all four views on the host sequence", () => {
    const { pair, host, controllers } = setup();
    const played = ["C4", "E4", "G4", "C5"];

    controllers.forEach((controller, seat) => {
      controller.send({ type: "note", note: played[seat] ?? "C4" });
      expect(host.state.notes).toEqual(played.slice(0, seat + 1));
      for (const view of controllers) expect(view.state).toEqual(host.state);
      expect(pair.state()).toEqual(host.state);
    });

    // Any seat may move the shared octave, clear the melody or stop playback.
    controllers[3]?.send({ type: "octave", octave: 5 });
    controllers[1]?.send({ type: "clear" });
    controllers[0]?.send({ type: "playing", playing: true });
    expect(host.state.octave).toBe(5);
    expect(host.state.notes).toEqual([]);
    expect(host.state.playing).toBe(true);
    expect(host.state.seats).toEqual([0, 1, 2, 3]);
    expect(host.state.version).toBe(7);
    for (const view of controllers) expect(view.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects out-of-range and illegal actions without changing the host state", () => {
    const { pair, host, controllers } = setup();
    controllers[0]?.send({ type: "note", note: "C4" });
    const before = JSON.stringify(host.state);

    controllers[1]?.send({ type: "note", note: "C9" }); // above the C3-C6 keyboard
    controllers[2]?.send({ type: "note", note: "H4" }); // not a note name
    controllers[2]?.send({ type: "octave", octave: 9 }); // outside 3-5
    controllers[3]?.send({ type: "octave", octave: 2 });

    expect(JSON.stringify(host.state)).toBe(before);
    for (const view of controllers) expect(JSON.stringify(view.state)).toBe(before);
    expect(JSON.stringify(pair.state())).toBe(before);

    // The pure reducer also rejects a seat that is not in the room.
    const forged = applyOnlinePiano(createOnlinePianoState([0, 1]), 3, {
      type: "note",
      note: "D4",
    });
    expect(forged.error).toBeDefined();
    expect(forged.state.notes).toEqual([]);
  });

  it("keeps the host melody going after a disconnect and catches the seat up on reconnect", async () => {
    const { pair, host, controllers } = setup();
    controllers[0]?.send({ type: "note", note: "C4" });
    controllers[2]?.send({ type: "note", note: "E4" });

    pair.disconnectPeer("u2");
    const stale = controllers[2]?.state;
    controllers[0]?.send({ type: "note", note: "G4" });
    controllers[1]?.send({ type: "note", note: "C5" });

    expect(host.state.notes).toEqual(["C4", "E4", "G4", "C5"]);
    expect(stale?.notes).toEqual(["C4", "E4"]);
    expect(controllers[2]?.state).toBe(stale);

    const reconnected = new VirtualPianoOnline(pair.reconnectPeer("u2"));
    await flush();
    expect(reconnected.seat).toBe(2);
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "note", note: "D5" });
    expect(host.state.notes).toEqual(["C4", "E4", "G4", "C5", "D5"]);
    for (const view of [controllers[0], controllers[1], controllers[3], reconnected]) {
      expect(view?.state).toEqual(host.state);
    }
  });
});
