/*
 * Transport-level test: four RoomContext peers drive the shared RaceRoom for
 * Blackjack, so host-only question generation, the hidden answer view,
 * scoring and reconnect replay are exercised on top of the pure definition.
 */
import { describe, expect, it } from "vitest";
import {
  RaceRoom,
  type RaceAction,
  type RaceState,
} from "../../core/rooms/race-room";
import {
  createTestRoomPair,
  type TestRoomPair,
  type TestRoomPeer,
} from "../../core/rooms/testing-room";
import { mulberry32, type BlackjackAction } from "./logic";
import { BJ_RACE, type BjQuestion } from "./online";

type BjState = RaceState<BjQuestion, BlackjackAction>;
type BjAction = RaceAction<BlackjackAction>;
type BjRace = RaceRoom<BjQuestion, BlackjackAction>;
type BjPair = TestRoomPair<BjState, BjAction>;

const SEED = 2026;
const ROUNDS = 3;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

interface SeededRandom {
  random: () => number;
  calls: () => number;
}

function countingRandom(seed: number): SeededRandom {
  const next = mulberry32(seed);
  let calls = 0;
  return {
    random: () => {
      calls += 1;
      return next();
    },
    calls: () => calls,
  };
}

function raceAt(races: readonly BjRace[], seat: number): BjRace {
  const race = races[seat];
  if (!race) throw new Error(`No race attached to seat ${seat}`);
  return race;
}

function randomAt(randoms: readonly SeededRandom[], seat: number): SeededRandom {
  const random = randoms[seat];
  if (!random) throw new Error(`No random source for seat ${seat}`);
  return random;
}

function peerAt(pair: BjPair, seat: number): TestRoomPeer<BjState, BjAction> {
  const peer = pair.peers[seat];
  if (!peer) throw new Error(`No peer for seat ${seat}`);
  return peer;
}

function questionOf(host: BjRace): BjQuestion {
  const question = host.state.question;
  if (!question) throw new Error("Host has no active question");
  return question;
}

function wrongAnswer(question: BjQuestion): BlackjackAction {
  return question.answer === "hit" ? "stand" : "hit";
}

function setup(): { pair: BjPair; host: BjRace; races: BjRace[]; randoms: SeededRandom[] } {
  const pair = createTestRoomPair<BjState, BjAction>({
    gameId: "blackjack",
    players: PLAYERS,
  });
  const randoms = PLAYERS.map((_player, seat) => countingRandom(SEED + seat));
  const races = pair.peers.map(
    (peer, seat) =>
      new RaceRoom<BjQuestion, BlackjackAction>(peer.context, {
        ...BJ_RACE,
        rounds: ROUNDS,
        random: randomAt(randoms, seat).random,
        onChange: () => {},
      }),
  );
  return { pair, host: raceAt(races, 0), races, randoms };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("blackjack online transport", () => {
  it("opens round 1 from the host RNG and shows every peer the same question", () => {
    const { pair, host, races, randoms } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = questionOf(host);

    for (const race of races) {
      expect(race.state.phase).toBe("question");
      expect(race.state.round).toBe(1);
      expect(race.state.question).toEqual(question);
      expect(race.state.answers).toEqual([]);
    }
    expect(pair.state()?.question).toEqual(question);

    expect(randomAt(randoms, 0).calls()).toBeGreaterThan(0);
    for (const seat of [1, 2, 3]) expect(randomAt(randoms, seat).calls()).toBe(0);
  });

  it("reveals after the last seat answers and keeps every peer view equal to the host", () => {
    const { pair, host, races } = setup();
    host.start();
    const question = questionOf(host);
    const wrong = wrongAnswer(question);

    raceAt(races, 0).submit(question.answer);
    raceAt(races, 1).submit(question.answer);
    raceAt(races, 2).submit(wrong);
    expect(host.state.phase).toBe("question");
    expect(host.state.answers).toHaveLength(3);
    expect(pair.state()?.answers).toEqual([]);
    for (const seat of [1, 2, 3]) expect(raceAt(races, seat).state.answers).toEqual([]);

    raceAt(races, 3).submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 0]);
    expect(host.state.reveal).toEqual({
      answer: question.answer,
      label: `Basic strategy: ${question.answer}`,
    });
    for (const race of races) expect(race.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from the same seat and an answer after the reveal", () => {
    const { pair, host, races } = setup();
    host.start();
    const question = questionOf(host);

    raceAt(races, 1).submit(question.answer);
    raceAt(races, 1).submit(wrongAnswer(question));
    peerAt(pair, 1).context.sendAction("answer", { type: "answer", answer: question.answer });
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]).toMatchObject({ seat: 1, answer: question.answer });

    raceAt(races, 0).submit(question.answer);
    raceAt(races, 2).submit(question.answer);
    raceAt(races, 3).submit(question.answer);
    expect(host.state.phase).toBe("reveal");
    const revealed = host.state;

    raceAt(races, 1).submit(question.answer);
    peerAt(pair, 1).context.sendAction("answer", { type: "answer", answer: question.answer });
    expect(host.state).toEqual(revealed);
  });

  it("catches a peer that dropped mid-round up to the host after reconnecting", async () => {
    const { pair, host, races } = setup();
    host.start();
    const question = questionOf(host);

    raceAt(races, 0).submit(question.answer);
    raceAt(races, 1).submit(question.answer);
    raceAt(races, 2).submit(question.answer);
    expect(host.state.answers).toHaveLength(3);

    const dropped = peerAt(pair, 3);
    dropped.disconnect();
    const stale = raceAt(races, 3).state;
    raceAt(races, 3).submit(question.answer);
    expect(host.state.answers).toHaveLength(3);

    host.tick(Date.now() + host.state.timeLimitMs + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([100, 100, 100, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(raceAt(races, 3).state).toBe(stale);

    const reconnected = pair.reconnectPeer(dropped.uid);
    const fresh = new RaceRoom<BjQuestion, BlackjackAction>(reconnected, {
      ...BJ_RACE,
      rounds: ROUNDS,
      random: mulberry32(7),
      onChange: () => {},
    });
    expect(fresh.state.phase).toBe("idle");
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(questionOf(host).answer);
    expect(host.state.answers).toHaveLength(1);
  });
});
