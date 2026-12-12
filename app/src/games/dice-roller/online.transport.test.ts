/*
 * Transport-level test: four RoomContext peers drive the shared RaceRoom for
 * Dice Roller, so host-only RNG, the hidden answer view, parity scoring and
 * reconnect replay are exercised on top of the pure DICE_RACE definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair, type TestRoomPair } from "../../core/rooms/testing-room";
import { createSeededRandom } from "./logic";
import { DICE_RACE, type DiceQuestion, type Parity } from "./online";

type DiceState = RaceState<DiceQuestion, Parity>;
type DiceAction = RaceAction<Parity>;
type DiceRace = RaceRoom<DiceQuestion, Parity>;
type DicePair = TestRoomPair<DiceState, DiceAction>;

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function raceOptions(rounds = ROUNDS) {
  return {
    ...DICE_RACE,
    rounds,
    random: createSeededRandom(SEED),
    onChange: () => {},
  };
}

function setup(rounds = ROUNDS): { pair: DicePair; rooms: DiceRace[]; host: DiceRace } {
  const pair = createTestRoomPair<DiceState, DiceAction>({
    gameId: "dice-roller",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) => new RaceRoom<DiceQuestion, Parity>(peer.context, raceOptions(rounds)),
  );
  const host = rooms[0];
  if (!host) throw new Error("No room attached to the host seat");
  return { pair, rooms, host };
}

function roomAt(rooms: readonly DiceRace[], seat: number): DiceRace {
  const room = rooms[seat];
  if (!room) throw new Error(`No race attached to seat ${seat}`);
  return room;
}

function questionOf(host: DiceRace): DiceQuestion {
  const question = host.state.question;
  if (!question) throw new Error("Host has no active question");
  return question;
}

function parityOf(question: DiceQuestion): Parity {
  return question.sum % 2 === 0 ? "even" : "odd";
}

function opposite(parity: Parity): Parity {
  return parity === "even" ? "odd" : "even";
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("dice-roller online transport", () => {
  it("opens round 1 with the same host-rolled question for all four peers", () => {
    const { rooms, host } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = questionOf(host);
    expect(question).toEqual(DICE_RACE.createQuestion(1, createSeededRandom(SEED)));
    expect(question.dice).toHaveLength(2);
    expect(question.sum).toBe(question.dice.reduce((total, value) => total + value, 0));

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.round).toBe(1);
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
  });

  it("reveals after the last seat answers, scores the parities and syncs every peer with the host", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = questionOf(host);
    const correct = parityOf(question);
    const wrong = opposite(correct);

    roomAt(rooms, 0).submit(correct);
    roomAt(rooms, 1).submit(wrong);
    roomAt(rooms, 2).submit(correct);
    expect(host.state.phase).toBe("question");
    expect(host.state.answers).toHaveLength(3);
    expect(pair.state()?.answers).toEqual([]);

    roomAt(rooms, 3).submit(wrong);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.answers).toMatchObject([
      { seat: 0, answer: correct, correct: true, points: 100 },
      { seat: 1, answer: wrong, correct: false, points: 0 },
      { seat: 2, answer: correct, correct: true, points: 100 },
      { seat: 3, answer: wrong, correct: false, points: 0 },
    ]);
    expect(host.state.reveal).toEqual({
      answer: correct,
      label: `${question.dice.join(" + ")} = ${question.sum} (${correct})`,
    });

    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = questionOf(host);
    const correct = parityOf(question);

    roomAt(rooms, 1).submit(correct);
    expect(host.state.answers).toHaveLength(1);
    roomAt(rooms, 1).submit(opposite(correct));
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]).toMatchObject({ seat: 1, answer: correct });

    roomAt(rooms, 0).submit(correct);
    roomAt(rooms, 2).submit(correct);
    roomAt(rooms, 3).submit(correct);
    expect(host.state.phase).toBe("reveal");
    const revealed = host.state;

    roomAt(rooms, 1).submit(opposite(correct));
    pair.peers[1]!.context.sendAction("answer", {
      type: "answer",
      answer: opposite(correct),
    });
    expect(host.state).toEqual(revealed);
  });

  it("catches a peer that dropped mid-round up to the host after reconnecting", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = questionOf(host);
    const correct = parityOf(question);

    roomAt(rooms, 0).submit(correct);
    roomAt(rooms, 1).submit(correct);
    roomAt(rooms, 2).submit(opposite(correct));
    const dropped = pair.peers[3]!;
    dropped.disconnect();
    const stale = roomAt(rooms, 3).state;

    host.tick(Date.now() + host.state.timeLimitMs + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([100, 100, 0, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(roomAt(rooms, 3).state).toBe(stale);

    const context = pair.reconnectPeer(dropped.uid);
    const fresh = new RaceRoom<DiceQuestion, Parity>(context, raceOptions());
    expect(fresh.state.phase).toBe("idle");
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    const nextQuestion = questionOf(host);
    fresh.submit(parityOf(nextQuestion));
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]).toMatchObject({ seat: 3, answer: parityOf(nextQuestion) });
  });
});
