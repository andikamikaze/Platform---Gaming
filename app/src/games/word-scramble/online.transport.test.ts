/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract,
 * so host authority, hidden answers, scoring and reconnect are exercised on
 * top of the pure Word Scramble definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { rng } from "./logic";
import type { WordScrambleLevel } from "./levels";
import { SCRAMBLE_RACE } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

type ScrambleState = RaceState<WordScrambleLevel, string>;
type ScrambleAction = RaceAction<string>;

function raceOptions() {
  return { ...SCRAMBLE_RACE, rounds: ROUNDS, random: rng(SEED), onChange: () => {} };
}

function setup() {
  const pair = createTestRoomPair<ScrambleState, ScrambleAction>({
    gameId: "word-scramble",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) => new RaceRoom<WordScrambleLevel, string>(peer.context, raceOptions()),
  );
  return { pair, rooms, host: rooms[0]! };
}

function openQuestion(host: RaceRoom<WordScrambleLevel, string>): WordScrambleLevel {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wrongAnswer(word: string): string {
  return word === "ZZZZ" ? "QQQQ" : "ZZZZ";
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("word-scramble race transport", () => {
  it("opens round 1 for every peer and hides answers until the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }

    const wrong = wrongAnswer(question.word);
    rooms[0]!.submit(question.word.toLowerCase());
    rooms[1]!.submit(question.word);
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[2]!.submit(wrong);
    rooms[3]!.submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 0]);
    expect(host.state.reveal).toEqual({
      answer: question.word,
      label: `${question.word} \u2014 ${question.clue}`,
    });
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.word);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(question.word);
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(question.word);
    rooms[2]!.submit(question.word);
    rooms[3]!.submit(question.word);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    rooms[1]!.submit(question.word);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.word });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.word);
    rooms[1]!.submit(question.word);
    rooms[2]!.submit(question.word);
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
    const fresh = new RaceRoom<WordScrambleLevel, string>(context, raceOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).word);
    expect(host.state.answers).toHaveLength(1);
  });
});
