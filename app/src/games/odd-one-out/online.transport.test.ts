/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract,
 * so host authority, hidden answers, scoring and reconnect are exercised on
 * top of the pure Odd One Out race definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import type { OddOneOutLevel } from "./levels";
import { mulberry32 } from "./logic";
import { ODD_RACE } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function raceOptions(random: () => number = mulberry32(SEED)) {
  return { ...ODD_RACE, rounds: ROUNDS, random, onChange: () => {} };
}

function setup() {
  const pair = createTestRoomPair<RaceState<OddOneOutLevel, number>, RaceAction<number>>({
    gameId: "odd-one-out",
    players: PLAYERS,
  });
  const rngs = PLAYERS.map(() => {
    const next = mulberry32(SEED);
    let calls = 0;
    return {
      calls: () => calls,
      random: () => {
        calls += 1;
        return next();
      },
    };
  });
  const rooms = pair.peers.map(
    (peer, index) => new RaceRoom<OddOneOutLevel, number>(peer.context, raceOptions(rngs[index]!.random)),
  );
  return { pair, rooms, host: rooms[0]!, rngs };
}

function openQuestion(host: RaceRoom<OddOneOutLevel, number>): OddOneOutLevel {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("odd-one-out race transport", () => {
  it("opens round 1 with the same host-generated question for all four peers", () => {
    const { pair, rooms, host, rngs } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.round).toBe(1);
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
      expect(room.state.endsAt).toBe(host.state.endsAt);
    }
    expect(pair.state()?.question).toEqual(question);

    // Host-only RNG: guests never generate a question of their own.
    expect(rngs[0]!.calls()).toBeGreaterThan(0);
    for (const rng of rngs.slice(1)) expect(rng.calls()).toBe(0);
  });

  it("scores every seat and matches the host view after the last answer", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const wrong = (question.oddIndex + 1) % question.items.length;

    rooms[0]!.submit(question.oddIndex);
    rooms[1]!.submit(question.oddIndex);
    rooms[2]!.submit(wrong);
    rooms[3]!.submit(question.oddIndex);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers.map((entry) => entry.seat)).toEqual([0, 1, 2, 3]);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, true, false, true]);
    expect(host.state.answers.map((entry) => entry.points)).toEqual([100, 100, 0, 100]);
    expect(host.state.scores).toEqual([100, 100, 0, 100]);
    expect(host.state.reveal).toEqual({
      answer: question.oddIndex,
      label: `Item #${question.oddIndex + 1} (${question.attr})`,
    });

    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.oddIndex);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(question.oddIndex);
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(question.oddIndex);
    rooms[2]!.submit(question.oddIndex);
    rooms[3]!.submit(question.oddIndex);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();
    const answers = host.state.answers.slice();

    rooms[1]!.submit(question.oddIndex);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.oddIndex });
    expect(host.state.answers).toEqual(answers);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances after a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.oddIndex);
    rooms[1]!.submit(question.oddIndex);
    rooms[2]!.submit(question.oddIndex);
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
    const fresh = new RaceRoom<OddOneOutLevel, number>(context, raceOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).oddIndex);
    expect(host.state.answers).toHaveLength(1);
  });
});
