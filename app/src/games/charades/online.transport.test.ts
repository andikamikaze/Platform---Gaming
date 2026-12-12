/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract,
 * so host authority, hidden answers, scoring and reconnect are exercised on
 * top of the pure Charades online definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { createSeededRandom, type CharadesRound } from "./logic";
import { CHARADES_RACE } from "./online";

type CharadesRace = RaceRoom<CharadesRound, string>;

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function raceOptions() {
  return { ...CHARADES_RACE, rounds: ROUNDS, random: createSeededRandom(SEED), onChange: () => {} };
}

function roomAt(rooms: readonly CharadesRace[], seat: number): CharadesRace {
  const room = rooms[seat];
  if (!room) throw new Error(`missing race for seat ${seat}`);
  return room;
}

function openQuestion(host: CharadesRace): CharadesRound {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wrongAnswer(question: CharadesRound): string {
  return question.options.find((option) => option.w !== question.word.w)?.w ?? "ZZZZ";
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function setup() {
  const pair = createTestRoomPair<RaceState<CharadesRound, string>, RaceAction<string>>({
    gameId: "charades",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) => new RaceRoom<CharadesRound, string>(peer.context, raceOptions()),
  );
  const host = roomAt(rooms, 0);
  host.start();
  return { pair, rooms, host };
}

describe("charades online transport", () => {
  it("deals the same question to all four seats and hides answers during the question", () => {
    const { pair, rooms, host } = setup();
    const question = openQuestion(host);

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    rooms.forEach((room, seat) => {
      expect(room.state.phase, `seat ${seat}`).toBe("question");
      expect(room.state.question, `seat ${seat}`).toEqual(question);
      expect(room.state.answers, `seat ${seat}`).toEqual([]);
    });

    roomAt(rooms, 0).submit(question.word.w);
    roomAt(rooms, 1).submit(question.word.w);
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);
  });

  it("reveals on the host and scores every seat", () => {
    const { pair, rooms, host } = setup();
    const question = openQuestion(host);
    const wrong = wrongAnswer(question);

    roomAt(rooms, 0).submit(question.word.w);
    roomAt(rooms, 1).submit(` ${question.word.w.toLowerCase()} `);
    roomAt(rooms, 2).submit(wrong);
    roomAt(rooms, 3).submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 0]);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, true, false, false]);
    expect(host.state.reveal).toEqual(CHARADES_RACE.reveal(question));
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects duplicate answers and answers sent after the reveal", () => {
    const { pair, rooms, host } = setup();
    const question = openQuestion(host);
    const guest = roomAt(rooms, 1);
    const wrong = wrongAnswer(question);

    guest.submit(wrong);
    guest.submit(question.word.w);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]?.answer).toBe(wrong);

    roomAt(rooms, 0).submit(question.word.w);
    roomAt(rooms, 2).submit(question.word.w);
    roomAt(rooms, 3).submit(question.word.w);
    expect(host.state.phase).toBe("reveal");
    const scores = host.state.scores.slice();

    guest.submit(question.word.w);
    pair.peers[1]?.context.sendAction("answer", { type: "answer", answer: question.word.w });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    const question = openQuestion(host);

    roomAt(rooms, 0).submit(question.word.w);
    roomAt(rooms, 1).submit(question.word.w);
    roomAt(rooms, 2).submit(question.word.w);
    expect(host.state.answers).toHaveLength(3);

    const stale = roomAt(rooms, 3).state;
    pair.disconnectPeer("u3");
    roomAt(rooms, 3).submit(question.word.w);
    expect(host.state.answers).toHaveLength(3);

    const endsAt = host.state.endsAt;
    if (endsAt === null) throw new Error("missing round clock");
    host.tick(endsAt + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([100, 100, 100, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(stale.round).toBe(1);
    expect(roomAt(rooms, 3).state).toBe(stale);

    const fresh = new RaceRoom<CharadesRound, string>(pair.reconnectPeer("u3"), raceOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).word.w);
    expect(host.state.answers.map((entry) => entry.seat)).toEqual([3]);
  });
});
