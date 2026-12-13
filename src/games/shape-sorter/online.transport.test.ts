/*
 * Transport-level test: four RoomContexts drive the shared RaceRoom contract
 * for Shape Sorter, so host authority, hidden answers, scoring and reconnect
 * are exercised on top of the real level campaign.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import type { ShapeSorterLevel } from "./levels";
import { createSeededRandom } from "./logic";
import { SHAPE_RACE } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function raceOptions(random: () => number) {
  return { ...SHAPE_RACE, rounds: ROUNDS, random, onChange: () => {} };
}

function setup() {
  const pair = createTestRoomPair<RaceState<ShapeSorterLevel, number>, RaceAction<number>>({
    gameId: "shape-sorter",
    players: PLAYERS,
  });
  const randomCalls = PLAYERS.map(() => 0);
  const rooms = pair.peers.map((peer, index) => {
    // A different stream per seat: only the host is allowed to consume it.
    const random = createSeededRandom(SEED + index);
    return new RaceRoom<ShapeSorterLevel, number>(
      peer.context,
      raceOptions(() => {
        randomCalls[index] = (randomCalls[index] ?? 0) + 1;
        return random();
      }),
    );
  });
  return { pair, rooms, host: rooms[0]!, randomCalls };
}

function openQuestion(host: RaceRoom<ShapeSorterLevel, number>): ShapeSorterLevel {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

describe("shape-sorter race transport", () => {
  it("opens round 1 with the same question on every peer and only the host rolls", () => {
    const { pair, rooms, host, randomCalls } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);

    // Guests never generate questions, even though each seat owns a stream.
    expect(randomCalls).toEqual([1, 0, 0, 0]);
    expect(pair.state()?.question).toEqual(question);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.round).toBe(1);
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
  });

  it("reveals after the last answer and keeps every peer view in sync with the host", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const wrong = (question.answer + 1) % question.bins.length;

    rooms[0]!.submit(question.answer);
    rooms[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[2]!.submit(wrong);
    rooms[3]!.submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 0]);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, true, false, false]);
    expect(host.state.reveal).toEqual({
      answer: question.answer,
      label: question.bins[question.answer]?.label ?? "bin yang cocok",
    });
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    // The guest cannot see its own answer in the public view, so it may ask
    // again; the host is the one that rejects the duplicate.
    rooms[1]!.submit(question.answer);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.answer });
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]?.seat).toBe(1);

    rooms[0]!.submit(question.answer);
    rooms[2]!.submit(question.answer);
    rooms[3]!.submit(question.answer);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    rooms[1]!.submit(question.answer);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.answer });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.answer);
    rooms[1]!.submit(question.answer);
    rooms[2]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(3);

    pair.disconnectPeer("u3");
    const stale = rooms[3]!.state;
    expect(stale.round).toBe(1);

    host.tick(Date.now() + host.state.timeLimitMs + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([100, 100, 100, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(rooms[3]!.state).toBe(stale);

    const context = pair.reconnectPeer("u3");
    const fresh = new RaceRoom<ShapeSorterLevel, number>(context, raceOptions(createSeededRandom(SEED)));
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).answer);
    expect(host.state.answers).toHaveLength(1);
  });
});
