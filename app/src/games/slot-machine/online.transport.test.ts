/*
 * Transport-level test: four RoomContexts drive the real RaceRoom contract for
 * the shared-table slot machine. The host is the only RNG source, every seat
 * predicts the same reels, and a reconnected room replays the host state.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { mulberry32 } from "./logic";
import { SLOT_RACE, type SlotQuestion } from "./online";

const ROUNDS = 3;
const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

const GUEST_RANDOM = (): number => {
  throw new Error("only the host may generate slot questions");
};

function raceOptions(random: () => number = mulberry32(SEED)) {
  return { ...SLOT_RACE, rounds: ROUNDS, random, onChange: () => {} };
}

function setup() {
  const pair = createTestRoomPair<RaceState<SlotQuestion, boolean>, RaceAction<boolean>>({
    gameId: "slot-machine",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer, index) =>
      new RaceRoom<SlotQuestion, boolean>(
        peer.context,
        raceOptions(index === 0 ? mulberry32(SEED) : GUEST_RANDOM),
      ),
  );
  return { pair, rooms, host: rooms[0]! };
}

function openQuestion(host: RaceRoom<SlotQuestion, boolean>): SlotQuestion {
  const question = host.state.question;
  if (!question) throw new Error("host did not open a question");
  return question;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("slot-machine race transport", () => {
  it("opens round 1 with identical reels for every peer from the host RNG", () => {
    const { pair, rooms, host } = setup();

    rooms[1]!.start();
    expect(host.state.phase).toBe("idle");

    host.start();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = openQuestion(host);

    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.round).toBe(1);
      expect(room.state.question).toEqual(question);
      expect(room.state.answers).toEqual([]);
    }
    expect(pair.state()?.question).toEqual(question);
    expect(pair.state()?.answers).toEqual([]);
  });

  it("reveals after the last seat answers and every peer view matches the host", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);
    const answers = [question.win, !question.win, question.win, !question.win] as const;

    rooms[0]!.submit(answers[0]);
    rooms[1]!.submit(answers[1]);
    rooms[2]!.submit(answers[2]);
    expect(host.state.answers).toHaveLength(3);

    rooms[3]!.submit(answers[3]);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.answers.map((entry) => entry.seat)).toEqual([0, 1, 2, 3]);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([
      true,
      false,
      true,
      false,
    ]);

    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[1]!.submit(question.win);
    expect(host.state.answers).toHaveLength(1);
    rooms[1]!.submit(!question.win);
    expect(host.state.answers).toHaveLength(1);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: !question.win });
    expect(host.state.answers).toHaveLength(1);

    rooms[0]!.submit(question.win);
    rooms[2]!.submit(question.win);
    rooms[3]!.submit(question.win);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(4);
    const scores = host.state.scores.slice();

    rooms[1]!.submit(!question.win);
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: !question.win });
    expect(host.state.answers).toHaveLength(4);
    expect(host.state.scores).toEqual(scores);
  });

  it("advances past a mid-round disconnect and resyncs a fresh room on reconnect", async () => {
    const { pair, rooms, host } = setup();
    host.start();
    const question = openQuestion(host);

    rooms[0]!.submit(question.win);
    rooms[1]!.submit(question.win);
    rooms[2]!.submit(question.win);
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
    const fresh = new RaceRoom<SlotQuestion, boolean>(context, raceOptions());
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit(openQuestion(host).win);
    expect(host.state.answers).toHaveLength(1);
  });
});
