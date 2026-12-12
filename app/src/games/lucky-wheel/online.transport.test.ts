/*
 * Transport-level test: four RoomContext peers drive the shared RaceRoom for
 * Lucky Wheel, so host-only wheel RNG, the hidden answer view, scoring and
 * reconnect replay are exercised on top of the pure WHEEL_RACE definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair, type TestRoomPair } from "../../core/rooms/testing-room";
import { makeRng, SEGMENTS } from "./logic";
import { WHEEL_RACE, type WheelQuestion } from "./online";

type WheelState = RaceState<WheelQuestion, number>;
type WheelAction = RaceAction<number>;
type WheelRace = RaceRoom<WheelQuestion, number>;
type WheelPair = TestRoomPair<WheelState, WheelAction>;

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

function raceOptions() {
  return { ...WHEEL_RACE, rounds: ROUNDS, random: makeRng(SEED), onChange: () => {} };
}

function setup(): { pair: WheelPair; rooms: WheelRace[]; host: WheelRace } {
  const pair = createTestRoomPair<WheelState, WheelAction>({
    gameId: "lucky-wheel",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) => new RaceRoom<WheelQuestion, number>(peer.context, raceOptions()),
  );
  const host = rooms[0];
  if (!host) throw new Error("No race attached to the host seat");
  return { pair, rooms, host };
}

function roomAt(rooms: readonly WheelRace[], seat: number): WheelRace {
  const room = rooms[seat];
  if (!room) throw new Error(`No race attached to seat ${seat}`);
  return room;
}

function questionOf(host: WheelRace): WheelQuestion {
  const question = host.state.question;
  if (!question) throw new Error("Host has no active question");
  return question;
}

function wrongOption(question: WheelQuestion): number {
  const wrong = question.options.find((option) => option !== question.index);
  if (wrong === undefined) throw new Error("Question has no wrong option");
  return wrong;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("lucky-wheel race transport", () => {
  it("opens round 1 for all four peers with the same host-rolled wheel question", () => {
    const { pair, rooms, host } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = questionOf(host);

    expect(question.options).toHaveLength(4);
    expect(new Set(question.options).size).toBe(4);
    expect(question.options).toContain(question.index);
    for (const option of question.options) {
      expect(option).toBeGreaterThanOrEqual(0);
      expect(option).toBeLessThan(SEGMENTS.length);
    }

    // Only the host consumes the RNG: round 1 equals a fresh run of the seed.
    expect(question).toEqual(WHEEL_RACE.createQuestion(1, makeRng(SEED)));

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
    expect(pair.state()?.question).toEqual(question);
  });

  it("reveals after the last seat answers and keeps every peer in sync with the host", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = questionOf(host);
    const wrong = wrongOption(question);

    roomAt(rooms, 0).submit(question.index);
    roomAt(rooms, 1).submit(wrong);
    roomAt(rooms, 2).submit(question.index);
    expect(host.state.phase).toBe("question");
    expect(host.state.answers).toHaveLength(3);

    roomAt(rooms, 3).submit(wrong);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.reveal).toEqual({
      answer: question.index,
      label: SEGMENTS[question.index]?.label ?? "?",
    });
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, false, true, false]);

    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = questionOf(host);
    const wrong = wrongOption(question);

    roomAt(rooms, 1).submit(question.index);
    roomAt(rooms, 1).submit(wrong);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]).toMatchObject({ seat: 1, answer: question.index });

    roomAt(rooms, 0).submit(question.index);
    roomAt(rooms, 2).submit(question.index);
    roomAt(rooms, 3).submit(question.index);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 100, 100]);
    const revealed = host.state;

    roomAt(rooms, 1).submit(wrong);
    pair.peers[1]?.context.sendAction("answer", { type: "answer", answer: wrong });
    expect(host.state).toEqual(revealed);
  });

  it("catches a peer that dropped mid-round up to the host after reconnecting", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = questionOf(host);

    roomAt(rooms, 0).submit(question.index);
    roomAt(rooms, 1).submit(question.index);
    roomAt(rooms, 2).submit(wrongOption(question));
    expect(host.state.answers).toHaveLength(3);

    pair.disconnectPeer("u3");
    const stale = roomAt(rooms, 3).state;

    host.tick(Date.now() + host.state.timeLimitMs + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(3);
    expect(host.state.scores).toEqual([100, 100, 0, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);
    expect(stale.round).toBe(1);
    expect(roomAt(rooms, 3).state).toBe(stale);

    const context = pair.reconnectPeer("u3");
    const fresh = new RaceRoom<WheelQuestion, number>(context, raceOptions());
    expect(fresh.state.phase).toBe("idle");
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(questionOf(host).index);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]).toMatchObject({ seat: 3, answer: questionOf(host).index });
  });
});
