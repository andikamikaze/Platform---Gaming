/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract for
 * Wordle, so host authority, hidden answers, four-seat scoring and reconnect
 * are exercised on top of the shared race contract with a deterministic RNG.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import type { WordleLevelData } from "./levels";
import { createRng } from "./logic";
import { WORDLE_RACE } from "./online";

type WordleRaceState = RaceState<WordleLevelData, string>;
type WordleRaceAction = RaceAction<string>;
type WordleRace = RaceRoom<WordleLevelData, string>;

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function raceOptions() {
  return { ...WORDLE_RACE, rounds: ROUNDS, random: createRng(SEED), onChange: () => {} };
}

function setup() {
  const pair = createTestRoomPair<WordleRaceState, WordleRaceAction>({
    gameId: "wordle",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const rooms = pair.peers.map((peer) => new RaceRoom<WordleLevelData, string>(peer.context, raceOptions()));
  const host = raceAt(rooms, 0);
  host.start();
  return { pair, rooms, host };
}

function raceAt(rooms: readonly WordleRace[], seat: number): WordleRace {
  const room = rooms[seat];
  if (!room) throw new Error(`missing room for seat ${seat}`);
  return room;
}

function currentQuestion(host: WordleRace): WordleLevelData {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

function wrongAnswer(question: WordleLevelData): string {
  return question.answer === "ZZZZZ" ? "QQQQQ" : "ZZZZZ";
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("wordle race transport", () => {
  it("opens round 1 for all four peers and hides answers during the question", () => {
    const { pair, rooms, host } = setup();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    expect(host.playerCount).toBe(4);
    const question = currentQuestion(host);

    rooms.forEach((room, seat) => {
      expect(room.state.phase, `seat ${seat}`).toBe("question");
      expect(room.state.round, `seat ${seat}`).toBe(1);
      expect(room.state.question, `seat ${seat}`).toEqual(question);
      expect(room.state.answers, `seat ${seat}`).toEqual([]);
    });

    raceAt(rooms, 0).submit(question.answer);
    raceAt(rooms, 1).submit(wrongAnswer(question));
    expect(host.state.answers).toHaveLength(2);
    expect(pair.state()?.answers).toEqual([]);
    rooms.slice(1).forEach((room, index) => {
      expect(room.state.answers, `seat ${index + 1}`).toEqual([]);
    });
  });

  it("reveals after the last seat answers and keeps every peer in sync with the host", () => {
    const { rooms, host } = setup();
    const question = currentQuestion(host);
    const wrong = wrongAnswer(question);

    raceAt(rooms, 0).submit(question.answer);
    raceAt(rooms, 1).submit(wrong);
    raceAt(rooms, 2).submit(question.answer.toLowerCase());
    raceAt(rooms, 3).submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, false, true, false]);
    expect(host.state.reveal).toEqual(WORDLE_RACE.reveal(question));
    rooms.forEach((room, seat) => {
      expect(room.state, `seat ${seat}`).toEqual(host.state);
    });
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    const question = currentQuestion(host);
    const wrong = wrongAnswer(question);
    const guest = raceAt(rooms, 1);

    guest.submit(wrong);
    guest.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]?.answer).toBe(wrong);

    raceAt(rooms, 0).submit(question.answer);
    raceAt(rooms, 2).submit(question.answer);
    raceAt(rooms, 3).submit(wrong);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    const answered = host.state.answers.length;
    const scores = host.state.scores;

    guest.submit(question.answer);
    const guestContext = pair.peers[1]?.context;
    if (!guestContext) throw new Error("missing guest context");
    guestContext.sendAction("answer", { type: "answer", answer: question.answer });
    expect(host.state.answers).toHaveLength(answered);
    expect(host.state.scores).toEqual(scores);
  });

  it("reconnects a dropped peer after the host reveals and advances", async () => {
    const { pair, rooms, host } = setup();
    const question = currentQuestion(host);
    const wrong = wrongAnswer(question);

    raceAt(rooms, 0).submit(question.answer);
    raceAt(rooms, 1).submit(wrong);
    raceAt(rooms, 2).submit(question.answer);

    pair.disconnectPeer("u3");
    const stale = raceAt(rooms, 3).state;
    expect(host.state.phase).toBe("question");

    const endsAt = host.state.endsAt;
    if (endsAt === null) throw new Error("missing round clock");
    host.tick(endsAt + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([100, 0, 100, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(stale.round).toBe(1);
    expect(raceAt(rooms, 3).state).toBe(stale);

    const fresh = new RaceRoom<WordleLevelData, string>(pair.reconnectPeer("u3"), raceOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    const roundTwo = currentQuestion(host);
    fresh.submit(roundTwo.answer);
    expect(host.state.answers.map((entry) => entry.seat)).toEqual([3]);
  });
});
