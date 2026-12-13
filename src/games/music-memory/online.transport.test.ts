/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract on
 * top of the Music Memory race definition. Each peer is seeded differently, so
 * identical questions prove the host is the only RNG source; the test also
 * covers hidden answers, scoring, duplicate/after-reveal rejection and
 * reconnect resync.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { makeSequence, seededRand } from "./logic";
import { MEMORY_RACE, type MemoryQuestion } from "./online";

const ROUNDS = 3;
const SEED = 44;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

type MemoryRace = RaceRoom<MemoryQuestion, string>;

function raceOptions(seed: number) {
  return { ...MEMORY_RACE, rounds: ROUNDS, random: seededRand(seed), onChange: () => {} };
}

function setup() {
  const pair = createTestRoomPair<RaceState<MemoryQuestion, string>, RaceAction<string>>({
    gameId: "music-memory",
    players: PLAYERS,
  });
  // Only the host's RNG is ever consumed; guests get deliberately different seeds.
  const rooms = pair.peers.map(
    (peer, index) => new RaceRoom<MemoryQuestion, string>(peer.context, raceOptions(SEED + index)),
  );
  return { pair, rooms, host: rooms[0]! };
}

function openQuestion(host: MemoryRace): MemoryQuestion {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

const correctAnswer = (question: MemoryQuestion): string => question.sequence.join("");

function wrongAnswer(question: MemoryQuestion): string {
  const first = question.sequence[0] ?? 0;
  return [(first % 3) + 1, ...question.sequence.slice(1)].join("");
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("music-memory race transport", () => {
  it("opens round 1 with the same host-generated sequence for all four peers", () => {
    const { pair, rooms, host } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);
    expect(question.sequence).toHaveLength(3);
    // Round 1 uses the host's seeded RNG, not Math.random.
    expect(question.sequence).toEqual(makeSequence(3, seededRand(SEED)));

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.round).toBe(1);
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
    expect(pair.state()?.question).toEqual(question);
  });

  it("scores every seat and publishes the same reveal to all peers", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(correctAnswer(question));
    rooms[1]!.submit(correctAnswer(question));
    rooms[2]!.submit(wrongAnswer(question));

    expect(host.state.phase).toBe("question");
    expect(host.state.answers).toHaveLength(3);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[3]!.submit(wrongAnswer(question));

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 0]);
    expect(host.state.reveal).toEqual({
      answer: correctAnswer(question),
      label: `Urutan: ${question.sequence.join(" ")}`,
    });
    expect(host.state.answers.map((entry) => [entry.seat, entry.correct, entry.points])).toEqual([
      [0, true, 100],
      [1, true, 100],
      [2, false, 0],
      [3, false, 0],
    ]);
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from the same seat and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const correct = correctAnswer(question);

    rooms[1]!.submit(correct);
    expect(host.state.answers).toHaveLength(1);

    // Client guard (already answered) and host guard (seat already in answers).
    rooms[1]!.submit(correct);
    expect(host.state.answers).toHaveLength(1);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: correct });
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(correct);
    rooms[2]!.submit(correct);
    rooms[3]!.submit(correct);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    // Client guard (phase is no longer "question") and host guard alike.
    rooms[1]!.submit(correct);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: correct });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(correctAnswer(question));
    rooms[1]!.submit(correctAnswer(question));
    rooms[2]!.submit(correctAnswer(question));
    expect(host.state.answers).toHaveLength(3);

    pair.disconnectPeer("u3");
    const stale = rooms[3]!.state;

    host.tick(Date.now() + host.state.timeLimitMs + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([100, 100, 100, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(stale.round).toBe(1);
    expect(rooms[3]!.state).toBe(stale);

    const context = pair.reconnectPeer("u3");
    const fresh = new RaceRoom<MemoryQuestion, string>(context, raceOptions(SEED + 3));
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(correctAnswer(openQuestion(host)));
    expect(host.state.answers).toHaveLength(1);
  });
});
