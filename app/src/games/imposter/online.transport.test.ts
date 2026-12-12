/*
 * Transport-level test: four RoomContexts drive the real ImposterOnline
 * controller, so host authority, seat intents, secret delivery and secret
 * replay on reconnect are exercised on top of the pure online reducer.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import type {
  OnlineImposterAction,
  OnlineImposterState,
} from "./online";
import { ImposterOnline } from "./online-controller";
import { ImposterSession } from "./session";

const PLAYERS = [
  { uid: "p0", name: "Ada", seat: 0 },
  { uid: "p1", name: "Bimo", seat: 1 },
  { uid: "p2", name: "Citra", seat: 2 },
  { uid: "p3", name: "Dewa", seat: 3 },
];

function setup() {
  const pair = createTestRoomPair<OnlineImposterState, OnlineImposterAction>({
    gameId: "imposter",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const host = new ImposterOnline(pair.host, new ImposterSession());
  const controllers = pair.peers.map((peer, index) =>
    index === 0 ? host : new ImposterOnline(peer.context, new ImposterSession()),
  );
  host.start();
  return { pair, host, controllers };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("imposter online transport", () => {
  it("deals one secret per seat without leaking roles or the word into public state", () => {
    const { pair, controllers } = setup();

    const secrets = controllers.map((controller) => controller.secret);
    const imposters = secrets.filter((secret) => secret?.role === "imposter");
    const crewWord = secrets.find((secret) => secret?.role === "crew")?.word ?? "";

    expect(imposters).toHaveLength(1);
    expect(crewWord.length).toBeGreaterThan(0);
    for (const secret of secrets) {
      expect(secret).not.toBeNull();
      expect(secret?.category.length).toBeGreaterThan(0);
      if (secret?.role === "crew") {
        expect(secret.word).toBe(crewWord);
      } else {
        expect(secret?.word).toBe("");
      }
    }

    const publicState = pair.state();
    expect(publicState).not.toBeNull();
    const serialized = JSON.stringify(publicState);
    expect(serialized).not.toContain(crewWord);
    expect(serialized).not.toContain(imposters[0]?.category ?? "");
    expect(serialized).not.toContain('"role"');
    expect(serialized).not.toContain('"word"');
    expect(serialized).not.toContain('"category"');
    for (const controller of controllers) expect(controller.state).toEqual(publicState);
  });

  it("applies seat clue and vote intents on the host and syncs every view", () => {
    const { host, controllers } = setup();

    host.send({ type: "advance" });
    expect(host.state?.phase).toBe("clue");

    for (let seat = 0; seat < PLAYERS.length; seat += 1) {
      expect(host.state?.turn).toBe(seat);
      controllers[seat]?.send({ type: "clue", text: `clue ${seat}` });
      for (const controller of controllers) expect(controller.state).toEqual(host.state);
    }
    expect(host.state?.phase).toBe("discussion");

    host.send({ type: "advance" });
    expect(host.state?.phase).toBe("vote");

    controllers.forEach((controller, seat) => {
      controller.send({ type: "vote", target: (seat + 1) % PLAYERS.length });
      for (const view of controllers) expect(view.state).toEqual(host.state);
    });
    // Each seat got exactly one vote, so the host opens a four-way runoff.
    expect(host.state?.phase).toBe("runoff");
    expect(host.state?.runoff).toEqual([0, 1, 2, 3]);
  });

  it("rejects out-of-turn and illegal intents without changing host state", () => {
    const { host, controllers } = setup();
    host.send({ type: "advance" });
    const before = JSON.stringify(host.state);

    // Out of turn: seat 2 tries to clue while seat 0 must go first.
    controllers[2]?.send({ type: "clue", text: "too soon" });
    expect(JSON.stringify(host.state)).toBe(before);

    // Wrong phase: voting during the clue round.
    controllers[0]?.send({ type: "vote", target: 1 });
    expect(JSON.stringify(host.state)).toBe(before);

    // Legal: seat 0 gives the first clue, then may not clue again.
    controllers[0]?.send({ type: "clue", text: "first" });
    expect(JSON.stringify(host.state)).not.toBe(before);
    const after = JSON.stringify(host.state);
    controllers[0]?.send({ type: "clue", text: "again" });
    expect(JSON.stringify(host.state)).toBe(after);
  });

  it("replays a disconnected peer's secret and the latest state on reconnect", async () => {
    const { pair, host, controllers } = setup();
    const uid = "p2";
    const original = controllers[2]?.secret;
    expect(original).not.toBeNull();

    controllers[2]?.destroy();
    pair.disconnectPeer(uid);
    host.send({ type: "advance" });
    controllers[0]?.send({ type: "clue", text: "one" });
    controllers[1]?.send({ type: "clue", text: "two" });

    const reconnected = new ImposterOnline(pair.reconnectPeer(uid), new ImposterSession());
    await tick();

    expect(reconnected.seat).toBe(2);
    expect(reconnected.secret).toEqual(original);
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "clue", text: "three" });
    expect(host.state?.clues.map((clue) => clue.text)).toEqual(["one", "two", "three"]);
  });
});
