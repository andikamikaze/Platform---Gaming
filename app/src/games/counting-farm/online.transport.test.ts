/*
 * Transport-level test: four RoomContexts drive the shared RaceRoom contract
 * for Counting Farm, so host-only question RNG, hidden answers, scoring and
 * reconnect are exercised on top of the pure counting definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { mulberry32, type CountingFarmLevel } from "./logic";
import { COUNT_RACE } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

type CountingRaceRoom = RaceRoom<CountingFarmLevel, number>;

function raceOptions(random: () => number) {
  return { ...COUNT_RACE, rounds: ROUNDS, random, onChange: () => {} };
}

function setup() {
  const next = mulberry32(SEED);
  let calls = 0;
  const random = () => {
    calls += 1;
    return next();
  };
  const pair = createTestRoomPair<RaceState<CountingFarmLevel, number>, RaceAction<number>>({
    gameId: "counting-farm",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) => new RaceRoom<CountingFarmLevel, number>(peer.context, raceOptions(random)),
  );
  return { pair, rooms, host: rooms[0]!, randomCalls: () => calls };
}

function openQuestion(host: CountingRaceRoom): CountingFarmLevel {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wrongOption(question: CountingFarmLevel): number {
  const wrong = question.options.find((option) => option !== question.correct);
  if (wrong === undefined) throw new Error("question has no wrong option");
  return wrong;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("counting-farm race transport", () => {
  it("opens round 1 with the same question on every peer and scores the reveal", () => {
    const { pair, rooms, host, randomCalls } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    // Only the host draws: the shared deterministic RNG was consumed once.
    expect(randomCalls()).toBe(1);

    const question = openQuestion(host);
    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }

    const wrong = wrongOption(question);
    rooms[0]!.submit(question.correct);
    rooms[1]!.submit(wrong);
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[2]!.submit(question.correct);
    rooms[3]!.submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.reveal?.answer).toBe(question.correct);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, false, true, false]);
    expect(host.state.answers.map((entry) => entry.points)).toEqual([100, 0, 100, 0]);
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.correct);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(question.correct);
    expect(host.state.answers).toHaveLength(1);
    // Bypass the local guard: the host still rejects the same seat twice.
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.correct });
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(question.correct);
    rooms[2]!.submit(question.correct);
    rooms[3]!.submit(question.correct);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    rooms[1]!.submit(question.correct);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.correct });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.correct);
    rooms[1]!.submit(question.correct);
    rooms[2]!.submit(question.correct);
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
    const fresh = new RaceRoom<CountingFarmLevel, number>(context, raceOptions(mulberry32(SEED)));
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).correct);
    expect(host.state.answers).toHaveLength(1);
  });
});
