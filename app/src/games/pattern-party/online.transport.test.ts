/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract,
 * so host authority, host-only question RNG, hidden answers, scoring and
 * reconnect are exercised on top of the pure Pattern Party definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { makeRng } from "./logic";
import type { PatternPartyLevel } from "./levels";
import { PATTERN_RACE } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

type PatternRace = RaceRoom<PatternPartyLevel, number>;
type PatternRaceState = RaceState<PatternPartyLevel, number>;
type PatternRaceAction = RaceAction<number>;

function setup() {
  const pair = createTestRoomPair<PatternRaceState, PatternRaceAction>({
    gameId: "pattern-party",
    players: PLAYERS,
  });
  // One counter per seat proves that only the host consumes the question RNG.
  const randomCalls = [0, 0, 0, 0];
  const rooms = pair.peers.map((peer, index) => {
    const random = makeRng(SEED);
    return new RaceRoom<PatternPartyLevel, number>(peer.context, {
      ...PATTERN_RACE,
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

function openQuestion(host: PatternRace): PatternPartyLevel {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wrongOption(question: PatternPartyLevel): number {
  return (question.answerIdx + 1) % question.options.length;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("pattern-party race transport", () => {
  it("opens round 1 with the same question on all four peers from the host RNG", () => {
    const { pair, rooms, host, randomCalls } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);
    expect(randomCalls).toEqual([1, 0, 0, 0]);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.round).toBe(1);
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
    expect(pair.state()?.question).toEqual(question);
    expect(pair.state()?.answers).toEqual([]);
  });

  it("reveals after the last seat answers and every peer view matches the host", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.answerIdx);
    rooms[1]!.submit(question.answerIdx);
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[2]!.submit(wrongOption(question));
    rooms[3]!.submit(question.answerIdx);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 100]);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, true, false, true]);
    expect(host.state.answers.map((entry) => entry.points)).toEqual([100, 100, 0, 100]);
    expect(host.state.reveal?.answer).toBe(question.answerIdx);

    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from the same seat and any answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.answerIdx);
    expect(host.state.answers).toHaveLength(1);

    // Bypass the client-side guard to prove the host rejects the duplicate.
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: wrongOption(question) });
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]?.answer).toBe(question.answerIdx);

    rooms[0]!.submit(question.answerIdx);
    rooms[2]!.submit(question.answerIdx);
    rooms[3]!.submit(question.answerIdx);
    expect(host.state.phase).toBe("reveal");
    const scores = host.state.scores.slice();

    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.answerIdx });
    rooms[1]!.submit(question.answerIdx);
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and a fresh room catches up on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.answerIdx);
    rooms[1]!.submit(question.answerIdx);
    rooms[2]!.submit(question.answerIdx);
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
    const fresh = new RaceRoom<PatternPartyLevel, number>(context, {
      ...PATTERN_RACE,
      rounds: ROUNDS,
      random: makeRng(SEED),
      onChange: () => {},
    });
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).answerIdx);
    expect(host.state.answers).toHaveLength(1);
  });
});
