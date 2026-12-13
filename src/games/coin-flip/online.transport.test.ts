/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract
 * with the Coin Flip definition, so host authority, host-only RNG, hidden
 * answers, scoring and reconnect are exercised end to end.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { opposite, type Face } from "./logic";
import { COIN_RACE, type CoinQuestion } from "./online";

const ROUNDS = 3;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

/** Fixed draw sequence: 0.2 = heads, 0.8 = tails, 0.4 = heads, 0.6 = tails... */
const DRAWS = [0.2, 0.8, 0.4, 0.6, 0.1, 0.9];

interface CountingRandom {
  random: () => number;
  calls: () => number;
}

function countingRandom(): CountingRandom {
  let calls = 0;
  return {
    random: () => {
      const value = DRAWS[calls % DRAWS.length]!;
      calls += 1;
      return value;
    },
    calls: () => calls,
  };
}

function setup() {
  const pair = createTestRoomPair<RaceState<CoinQuestion, Face>, RaceAction<Face>>({
    gameId: "coin-flip",
    players: PLAYERS,
  });
  const randoms = PLAYERS.map(() => countingRandom());
  const rooms = pair.peers.map(
    (peer, index) =>
      new RaceRoom<CoinQuestion, Face>(peer.context, {
        ...COIN_RACE,
        rounds: ROUNDS,
        random: randoms[index]!.random,
        onChange: () => {},
      }),
  );
  return { pair, rooms, randoms, host: rooms[0]! };
}

function openQuestion(host: RaceRoom<CoinQuestion, Face>): CoinQuestion {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("coin-flip race transport", () => {
  it("opens round 1 with the same question on every peer and only the host draws", () => {
    const { pair, rooms, randoms, host } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);
    expect(question.result).toBe("heads");

    // Only the host consumed its RNG; guests mirror the published question.
    expect(randoms.map((source) => source.calls())).toEqual([1, 0, 0, 0]);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
      expect(room.state).toEqual(host.state);
    }
    expect(pair.state()).toEqual(host.state);
  });

  it("reveals after the last seat answers and every peer matches the host", () => {
    const { pair, rooms, randoms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const wrong = opposite(question.result);

    rooms[0]!.submit(question.result);
    rooms[1]!.submit(wrong);
    rooms[2]!.submit(question.result);
    expect(host.state.phase).toBe("question");
    expect(host.state.answers).toHaveLength(3);
    expect(pair.state()?.answers).toEqual([]);
    for (const room of rooms.slice(1)) expect(room.state.answers).toEqual([]);

    rooms[3]!.submit(wrong);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.reveal).toEqual({
      answer: question.result,
      label: `Koin: ${question.result}`,
    });

    const bySeat = new Map(host.state.answers.map((entry) => [entry.seat, entry]));
    expect(bySeat.size).toBe(4);
    expect(bySeat.get(0)).toMatchObject({ answer: question.result, correct: true, points: 100 });
    expect(bySeat.get(1)).toMatchObject({ answer: wrong, correct: false, points: 0 });

    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);

    // Round 2 uses the host's next draw; every peer sees the same question.
    host.next();
    expect(host.state.round).toBe(2);
    const second = openQuestion(host);
    expect(second.result).toBe("tails");
    expect(randoms.map((source) => source.calls())).toEqual([2, 0, 0, 0]);
    for (const room of rooms) expect(room.state.question).toEqual(second);
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.result);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(question.result);
    expect(host.state.answers).toHaveLength(1);
    // A stale duplicate sent straight to the host is rejected too.
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.result });
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(question.result);
    rooms[2]!.submit(question.result);
    rooms[3]!.submit(question.result);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    rooms[1]!.submit(question.result);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.result });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances past a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.result);
    rooms[1]!.submit(question.result);
    rooms[2]!.submit(question.result);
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
    const fresh = new RaceRoom<CoinQuestion, Face>(context, {
      ...COIN_RACE,
      rounds: ROUNDS,
      random: () => 0.5,
      onChange: () => {},
    });
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).result);
    expect(host.state.answers).toHaveLength(1);
  });
});
