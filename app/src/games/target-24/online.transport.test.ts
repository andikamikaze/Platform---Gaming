/*
 * Transport-level test: four RoomContexts (host + three guests) drive the real
 * RaceRoom, so host authority, the hidden-answer public view, answer
 * rejection and reconnect are exercised on top of the Target 24 definition.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { mulberry32 } from "./logic";
import { TARGET24_RACE, type T24RaceQuestion } from "./online";

type T24State = RaceState<T24RaceQuestion, string>;
type T24Action = RaceAction<string>;

const PLAYERS = [
  { uid: "host-uid", name: "Host", seat: 0 },
  { uid: "guest-1", name: "Guest 1", seat: 1 },
  { uid: "guest-2", name: "Guest 2", seat: 2 },
  { uid: "guest-3", name: "Guest 3", seat: 3 },
];

function setup() {
  const pair = createTestRoomPair<T24State, T24Action>({
    gameId: "target-24",
    players: PLAYERS,
  });
  const random = mulberry32(2024);
  const races = pair.peers.map(
    (peer) =>
      new RaceRoom<T24RaceQuestion, string>(peer.context, {
        ...TARGET24_RACE,
        random,
        onChange: () => {},
      }),
  );
  return { pair, races };
}

describe("target-24 online transport", () => {
  it("opens round 1 for all four peers and hides answers during the question phase", () => {
    const { pair, races } = setup();
    const host = races[0]!;
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = host.state.question;
    if (!question) throw new Error("expected a question");

    for (const race of races) {
      expect(race.state.phase).toBe("question");
      expect(race.state.question).toEqual(question);
      expect(race.state.answers).toEqual([]);
    }

    races[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]?.answer).toBe(question.answer);

    // The host keeps the real answers; every public view stays empty.
    expect(pair.state()?.answers).toEqual([]);
    for (const race of races.slice(1)) expect(race.state.answers).toEqual([]);
  });

  it("reveals after the last seat answers and every peer matches the host", () => {
    const { pair, races } = setup();
    const host = races[0]!;
    host.start();
    const question = host.state.question;
    if (!question) throw new Error("expected a question");
    const wrong = question.options.find((option) => option !== question.answer) ?? "0";

    races[0]!.submit(question.answer);
    races[1]!.submit(wrong);
    races[2]!.submit(wrong);
    races[3]!.submit(wrong);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.reveal).toEqual({
      answer: question.answer,
      label: `${question.answer} = 24`,
    });
    expect(host.state.scores).toEqual([150, 0, 0, 0]);
    expect(host.state.answers.map((entry) => entry.points)).toEqual([150, 0, 0, 0]);
    expect(host.state.answers.map((entry) => entry.correct)).toEqual([true, false, false, false]);
    expect(pair.state()?.answers).toHaveLength(4);

    for (const race of races) expect(race.state).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and answers after the reveal", () => {
    const { pair, races } = setup();
    const host = races[0]!;
    host.start();
    const question = host.state.question;
    if (!question) throw new Error("expected a question");

    races[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    // The seat still sees the open question, so the intent reaches the host.
    races[1]!.submit(question.answer);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]?.seat).toBe(1);

    races[2]!.submit("nope");
    races[3]!.submit("nope");
    races[0]!.submit("nope");
    expect(host.state.phase).toBe("reveal");
    const revealed = host.state.answers.length;

    // A raw intent that bypasses the client guard is still ignored by the host.
    pair.peers[1]!.context.sendAction("answer", { type: "answer", answer: question.answer });
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(revealed);
    expect(host.state.scores).toEqual([0, 150, 0, 0]);
  });

  it("catches a reconnected seat up after a mid-round disconnect", async () => {
    const { pair, races } = setup();
    const host = races[0]!;
    host.start();
    const question = host.state.question;
    if (!question) throw new Error("expected a question");

    pair.peers[3]!.disconnect();
    races[0]!.submit(question.answer);
    races[1]!.submit("nope");
    races[2]!.submit("nope");

    // The disconnected seat still counts as a player, so only the host clock can reveal.
    expect(host.state.phase).toBe("question");
    expect(host.state.answers).toHaveLength(3);
    host.tick(host.state.endsAt ?? Date.now());
    expect(host.state.phase).toBe("reveal");
    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);

    const context = pair.reconnectPeer("guest-3");
    const fresh = new RaceRoom<T24RaceQuestion, string>(context, {
      ...TARGET24_RACE,
      random: mulberry32(99),
      onChange: () => {},
    });
    await Promise.resolve();
    expect(fresh.state).toEqual(host.state);

    fresh.destroy();
    for (const race of races) race.destroy();
  });
});
