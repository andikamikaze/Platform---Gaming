/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract,
 * so host authority, hidden answers, scoring and reconnect are exercised on
 * top of the pure Word Builder definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { buildableWords, MIN_LEN, rng } from "./logic";
import type { WordBuilderLevel } from "./levels";
import { BUILDER_RACE } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function raceOptions() {
  return {
    ...BUILDER_RACE,
    rounds: ROUNDS,
    random: rng(SEED),
    onChange: () => {},
  };
}

function setup() {
  const pair = createTestRoomPair<
    RaceState<WordBuilderLevel, string>,
    RaceAction<string>
  >({
    gameId: "word-builder",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) => new RaceRoom<WordBuilderLevel, string>(peer.context, raceOptions()),
  );
  return { pair, rooms, host: rooms[0]! };
}

function openQuestion(host: RaceRoom<WordBuilderLevel, string>): WordBuilderLevel {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wordFor(question: WordBuilderLevel): string {
  const word = buildableWords(question.letters).find((entry) => entry.length >= MIN_LEN);
  if (!word) throw new Error("rack has no dictionary word");
  return word;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("word-builder race transport", () => {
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

    const word = wordFor(question);
    rooms[0]!.submit(word);
    rooms[1]!.submit(word);

    // The host keeps the answers, but the public view hides them mid-question.
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[2]!.submit("ZZZZ");
    rooms[3]!.submit("ZZZZ");

    expect(host.state.phase).toBe("reveal");
    const points = word.length * 10;
    expect(host.state.scores).toEqual([points, points, 0, 0]);
    expect(host.state.answers.map((entry) => entry.points)).toEqual([points, points, 0, 0]);
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and answers after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const word = wordFor(question);

    rooms[1]!.submit(word);
    expect(host.state.answers).toHaveLength(1);

    // Local guard: the same seat is already marked as answered.
    rooms[1]!.submit(word);
    // Host authority: a raw duplicate action is ignored too.
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: word });
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(word);
    rooms[2]!.submit(word);
    rooms[3]!.submit(word);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    rooms[1]!.submit(word);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: word });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const word = wordFor(question);
    const points = word.length * 10;

    rooms[0]!.submit(word);
    rooms[1]!.submit(word);
    rooms[2]!.submit(word);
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
    const fresh = new RaceRoom<WordBuilderLevel, string>(context, raceOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(wordFor(openQuestion(host)));
    expect(host.state.answers).toHaveLength(1);
  });
});
