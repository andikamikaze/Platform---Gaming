/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract
 * for Geography Quiz, covering host authority, hidden answers, one answer per
 * seat, scoring/reveal and reconnect.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { createSeededRandom, type GqQuestion } from "./logic";
import { GEO_RACE } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function raceOptions() {
  return { ...GEO_RACE, rounds: ROUNDS, random: createSeededRandom(SEED), onChange: () => {} };
}

function setup() {
  const pair = createTestRoomPair<RaceState<GqQuestion, string>, RaceAction<string>>({
    gameId: "geography-quiz",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) => new RaceRoom<GqQuestion, string>(peer.context, raceOptions()),
  );
  return { pair, rooms, host: rooms[0]! };
}

function openQuestion(host: RaceRoom<GqQuestion, string>): GqQuestion {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wrongOption(question: GqQuestion): string {
  const option = question.options.find((item) => item !== question.answer);
  if (option === undefined) throw new Error("question has no wrong option");
  return option;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("geography-quiz race transport", () => {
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

    rooms[0]!.submit(question.answer);
    rooms[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[2]!.submit(wrongOption(question));
    rooms[3]!.submit(wrongOption(question));

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 0]);
    expect(host.state.reveal).toEqual({ answer: question.answer, label: question.explain });
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);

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
    const fresh = new RaceRoom<GqQuestion, string>(context, raceOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).answer);
    expect(host.state.answers).toHaveLength(1);
  });
});
