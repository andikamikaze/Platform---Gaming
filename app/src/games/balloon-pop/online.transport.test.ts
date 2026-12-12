/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract
 * for Balloon Pop, covering host-only RNG, hidden answers, scoring, duplicate
 * and post-reveal rejection, plus reconnect resync.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { BALLOON_RACE, type BalloonQuestion } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

/** mulberry32: deterministic across runs so the host question is reproducible. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setup() {
  const pair = createTestRoomPair<RaceState<BalloonQuestion, number>, RaceAction<number>>({
    gameId: "balloon-pop",
    players: PLAYERS,
  });
  // One counter per seat proves only the host ever draws a question.
  const randomCalls = [0, 0, 0, 0];
  const rooms = pair.peers.map((peer, index) => {
    const random = mulberry32(SEED);
    return new RaceRoom<BalloonQuestion, number>(peer.context, {
      ...BALLOON_RACE,
      rounds: ROUNDS,
      random: () => {
        randomCalls[index] = (randomCalls[index] ?? 0) + 1;
        return random();
      },
      onChange: () => {},
    });
  });
  return { pair, rooms, host: rooms[0]!, randomCalls };
}

function openQuestion(host: RaceRoom<BalloonQuestion, number>): BalloonQuestion {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wrongAnswer(question: BalloonQuestion): number {
  const wrong = question.options.find((option) => option !== question.correct);
  if (wrong === undefined) throw new Error("question has no wrong option");
  return wrong;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("balloon-pop race transport", () => {
  it("opens round 1 with the same host-generated question for all four peers", () => {
    const { rooms, host, randomCalls } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.round).toBe(1);
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
    // Only the host draws from the RNG; guests mirror its question.
    expect(randomCalls).toEqual([1, 0, 0, 0]);
  });

  it("reveals and scores once every seat answers, matching the host on every peer", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.correct);
    rooms[1]!.submit(wrongAnswer(question));
    rooms[2]!.submit(question.correct);
    // Answers stay hidden from the public view while the round is open.
    expect(host.state.answers).toHaveLength(3);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[3]!.submit(wrongAnswer(question));

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.reveal).toEqual({
      answer: question.correct,
      label: `${question.correct} balon ${question.target}`,
    });
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.correct);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(question.correct);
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
    const fresh = new RaceRoom<BalloonQuestion, number>(context, {
      ...BALLOON_RACE,
      rounds: ROUNDS,
      random: mulberry32(SEED),
      onChange: () => {},
    });
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).correct);
    expect(host.state.answers).toHaveLength(1);
  });
});
