/*
 * Transport-level test: four RoomContexts drive the real RaceRoom for
 * emoji-guess, so host authority, hidden answers, four-seat scoring and
 * reconnect are exercised on top of the shared race contract.
 */
import { describe, expect, it } from "vitest";
import {
  RaceRoom,
  type RaceAction,
  type RaceState,
} from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { createSeededRandom, type EmojiGuessCard } from "./logic";
import { EMOJI_RACE } from "./online";

type EmojiRaceState = RaceState<EmojiGuessCard, string>;
type EmojiRaceAction = RaceAction<string>;
type EmojiRace = RaceRoom<EmojiGuessCard, string>;

const PLAYERS = [
  { uid: "p1", name: "Ana", seat: 0 },
  { uid: "p2", name: "Budi", seat: 1 },
  { uid: "p3", name: "Cici", seat: 2 },
  { uid: "p4", name: "Dodi", seat: 3 },
];

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function raceAt(races: readonly EmojiRace[], seat: number): EmojiRace {
  const race = races[seat];
  if (!race) throw new Error(`missing race for seat ${seat}`);
  return race;
}

function currentQuestion(host: EmojiRace): EmojiGuessCard {
  const question = host.state.question;
  if (!question) throw new Error("missing question");
  return question;
}

function wrongAnswer(question: EmojiGuessCard): string {
  return question.options.find((option) => option !== question.answer) ?? "not-the-answer";
}

function setup() {
  const pair = createTestRoomPair<EmojiRaceState, EmojiRaceAction>({
    gameId: "emoji-guess",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const random = createSeededRandom(0x51ee7);
  const races = pair.peers.map(
    (peer) =>
      new RaceRoom<EmojiGuessCard, string>(peer.context, {
        ...EMOJI_RACE,
        onChange: () => {},
        random,
      }),
  );
  const host = raceAt(races, 0);
  host.start();
  return { pair, races, host };
}

describe("emoji-guess online transport", () => {
  it("starts round 1 on every peer and hides answers during the question", () => {
    const { pair, races, host } = setup();
    const question = currentQuestion(host);

    races.forEach((race, seat) => {
      expect(race.state.phase, `seat ${seat}`).toBe("question");
      expect(race.state.round).toBe(1);
      expect(race.state.question).toEqual(question);
    });

    host.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    expect(pair.state()?.answers).toEqual([]);
    races.slice(1).forEach((race, index) => {
      expect(race.state.answers, `seat ${index + 1}`).toEqual([]);
    });
  });

  it("reveals after the last answer and syncs scores to every peer", () => {
    const { races, host } = setup();
    const question = currentQuestion(host);
    const wrong = wrongAnswer(question);

    raceAt(races, 0).submit(question.answer);
    raceAt(races, 1).submit(wrong);
    raceAt(races, 2).submit(question.answer);
    raceAt(races, 3).submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.reveal).toEqual(EMOJI_RACE.reveal(question));
    races.forEach((race, seat) => {
      expect(race.state, `seat ${seat}`).toEqual(host.state);
    });
  });

  it("rejects duplicate answers and answers sent after the reveal", () => {
    const { pair, races, host } = setup();
    const question = currentQuestion(host);
    const wrong = wrongAnswer(question);
    const guest = raceAt(races, 1);

    guest.submit(wrong);
    guest.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]?.answer).toBe(wrong);

    host.submit(question.answer);
    host.submit(wrong);
    expect(host.state.answers).toHaveLength(2);

    raceAt(races, 2).submit(question.answer);
    raceAt(races, 3).submit(wrong);
    expect(host.state.phase).toBe("reveal");
    const judged = host.state.answers.length;
    const scores = host.state.scores;

    guest.submit(question.answer);
    const guestContext = pair.peers[1]?.context;
    if (!guestContext) throw new Error("missing guest context");
    guestContext.sendAction("answer", { type: "answer", answer: question.answer });
    expect(host.state.answers).toHaveLength(judged);
    expect(host.state.scores).toEqual(scores);
  });

  it("reconnects a dropped peer after the host reveals and advances", async () => {
    const { pair, races, host } = setup();
    const question = currentQuestion(host);
    const wrong = wrongAnswer(question);

    raceAt(races, 0).submit(question.answer);
    raceAt(races, 1).submit(wrong);
    raceAt(races, 2).submit(question.answer);

    pair.disconnectPeer("p4");
    raceAt(races, 3).destroy();
    expect(host.state.phase).toBe("question");

    const endsAt = host.state.endsAt;
    if (endsAt === null) throw new Error("missing round clock");
    host.tick(endsAt + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);

    const fresh = new RaceRoom<EmojiGuessCard, string>(pair.reconnectPeer("p4"), {
      ...EMOJI_RACE,
      onChange: () => {},
      random: createSeededRandom(7),
    });
    await tick();
    expect(fresh.state).toEqual(host.state);

    const roundTwo = currentQuestion(host);
    fresh.submit(roundTwo.answer);
    expect(host.state.answers.map((entry) => entry.seat)).toEqual([3]);
    expect(host.state.answers[0]?.answer).toBe(roundTwo.answer);
  });
});
