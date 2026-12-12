/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract
 * for Roulette, so host-only RNG, hidden answers, scoring and reconnect are
 * exercised on top of the shared race room.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { mulberry32, pocketColor } from "./logic";
import { ROULETTE_RACE, type RouletteColor, type RouletteQuestion } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

type RouletteRaceState = RaceState<RouletteQuestion, RouletteColor>;

function raceOptions(random: () => number = mulberry32(SEED)) {
  return { ...ROULETTE_RACE, rounds: ROUNDS, random, onChange: () => {} };
}

/** Guests never draw: the pocket comes from the host only. */
function guestOptions() {
  return raceOptions(() => {
    throw new Error("guest rooms must not draw the pocket");
  });
}

function setup() {
  const pair = createTestRoomPair<RouletteRaceState, RaceAction<RouletteColor>>({
    gameId: "roulette",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer, index) =>
      new RaceRoom<RouletteQuestion, RouletteColor>(
        peer.context,
        index === 0 ? raceOptions() : guestOptions(),
      ),
  );
  return { pair, rooms, host: rooms[0]! };
}

function openQuestion(host: RaceRoom<RouletteQuestion, RouletteColor>): RouletteQuestion {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function winningColor(pocket: number): RouletteColor {
  return pocket === 0 ? "green" : pocketColor(pocket);
}

function losingColor(pocket: number): RouletteColor {
  return winningColor(pocket) === "green" ? "red" : "green";
}

function pointsFor(color: RouletteColor): number {
  return color === "green" ? 500 : 100;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("roulette race transport", () => {
  it("opens round 1 with the same pocket for every seat from the host-only RNG", () => {
    const { pair, rooms, host } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);
    expect(question.pocket).toBeGreaterThanOrEqual(0);
    expect(question.pocket).toBeLessThan(37);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
    expect(pair.state()?.question).toEqual(question);
    expect(pair.state()?.answers).toEqual([]);
  });

  it("reveals and scores after the last seat answers, matching every peer view", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const winner = winningColor(question.pocket);
    const loser = losingColor(question.pocket);
    const points = pointsFor(winner);

    rooms[0]!.submit(winner);
    rooms[1]!.submit(loser);
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[2]!.submit(winner);
    rooms[3]!.submit(loser);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual([points, 0, points, 0]);
    expect(host.state.reveal).toEqual({
      answer: winner,
      label: `Pocket ${question.pocket} (${winner})`,
    });
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const winner = winningColor(question.pocket);

    rooms[1]!.submit(winner);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(winner);
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(winner);
    rooms[2]!.submit(winner);
    rooms[3]!.submit(winner);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    rooms[1]!.submit(winner);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: winner });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const winner = winningColor(question.pocket);
    const points = pointsFor(winner);

    rooms[0]!.submit(winner);
    rooms[1]!.submit(winner);
    rooms[2]!.submit(winner);
    expect(host.state.answers).toHaveLength(3);

    pair.disconnectPeer("u3");
    const stale = rooms[3]!.state;

    host.tick(Date.now() + host.state.timeLimitMs + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([points, points, points, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(stale.round).toBe(1);
    expect(rooms[3]!.state).toBe(stale);

    const context = pair.reconnectPeer("u3");
    const fresh = new RaceRoom<RouletteQuestion, RouletteColor>(context, guestOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(winningColor(openQuestion(host).pocket));
    expect(host.state.answers).toHaveLength(1);
  });
});
