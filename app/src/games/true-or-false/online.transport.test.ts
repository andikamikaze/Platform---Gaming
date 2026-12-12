/*
 * Transport-level test: four RoomContext peers drive the shared RaceRoom for
 * True or False, so host authority, the hidden answer view, scoring and
 * reconnect replay are exercised on top of the pure RaceDefinition.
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
import { createSeededRandom, type TfQuestion } from "./logic";
import { TF_RACE } from "./online";

type TfState = RaceState<TfQuestion, boolean>;
type TfAction = RaceAction<boolean>;
type TfRace = RaceRoom<TfQuestion, boolean>;
type TfPair = TestRoomPair<TfState, TfAction>;

const UIDS = ["ana", "budi", "citra", "dewi"] as const;

function setup(): { pair: TfPair; host: TfRace; races: TfRace[] } {
  const pair = createTestRoomPair<TfState, TfAction>({
    gameId: "true-or-false",
    players: UIDS.map((uid, seat) => ({ uid, name: uid, seat })),
  });
  const random = createSeededRandom(2026);
  const make = (room: TfPair["host"]): TfRace =>
    new RaceRoom<TfQuestion, boolean>(room, { ...TF_RACE, random, onChange: () => {} });
  const host = make(pair.host);
  const races = pair.peers.map((peer, seat) => (seat === 0 ? host : make(peer.context)));
  return { pair, host, races };
}

function raceAt(races: readonly TfRace[], seat: number): TfRace {
  const race = races[seat];
  if (!race) throw new Error(`No race attached to seat ${seat}`);
  return race;
}

function peerAt(pair: TfPair, seat: number): TestRoomPeer<TfState, TfAction> {
  const peer = pair.peers[seat];
  if (!peer) throw new Error(`No peer for seat ${seat}`);
  return peer;
}

function questionOf(host: TfRace): TfQuestion {
  const question = host.state.question;
  if (!question) throw new Error("Host has no active question");
  return question;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("true-or-false online transport", () => {
  it("opens round 1 for all four peers and hides answers in the public view", () => {
    const { pair, host, races } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    const question = host.state.question;
    expect(question).not.toBeNull();
    for (const race of races) {
      expect(race.state.phase).toBe("question");
      expect(race.state.question).toEqual(question);
    }

    raceAt(races, 0).submit(questionOf(host).a);
    expect(host.state.answers).toHaveLength(1);
    expect(pair.state()?.answers).toEqual([]);
    for (const seat of [1, 2, 3]) {
      expect(raceAt(races, seat).state.answers).toEqual([]);
    }
  });

  it("reveals after the last seat answers and keeps every peer in sync with the host", () => {
    const { host, races } = setup();
    host.start();
    const question = questionOf(host);
    const truth = question.a;

    raceAt(races, 0).submit(truth);
    raceAt(races, 1).submit(!truth);
    raceAt(races, 2).submit(truth);
    expect(host.state.phase).toBe("question");
    raceAt(races, 3).submit(!truth);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 0, 100, 0]);
    expect(host.state.reveal).toEqual({ answer: truth, label: question.w });
    for (const race of races) {
      expect(race.state).toEqual(host.state);
    }
  });

  it("rejects a duplicate answer and an answer after the reveal", () => {
    const { pair, host, races } = setup();
    host.start();
    const truth = questionOf(host).a;

    raceAt(races, 1).submit(truth);
    raceAt(races, 1).submit(!truth);
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]).toMatchObject({ seat: 1, answer: truth });

    raceAt(races, 0).submit(truth);
    raceAt(races, 2).submit(truth);
    raceAt(races, 3).submit(truth);
    expect(host.state.phase).toBe("reveal");
    const revealed = host.state;

    peerAt(pair, 3).context.sendAction("answer", { type: "answer", answer: !truth });
    expect(host.state).toEqual(revealed);
  });

  it("catches a peer that dropped mid-round up to the host after reconnecting", async () => {
    const { pair, host, races } = setup();
    host.start();
    const truth = questionOf(host).a;

    raceAt(races, 0).submit(truth);
    raceAt(races, 1).submit(truth);
    raceAt(races, 2).submit(!truth);
    const dropped = peerAt(pair, 3);
    dropped.disconnect();

    host.state.endsAt = Date.now() - 1;
    host.tick();
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([100, 100, 0, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);

    const reconnected = pair.reconnectPeer(dropped.uid);
    const fresh = new RaceRoom<TfQuestion, boolean>(reconnected, {
      ...TF_RACE,
      random: createSeededRandom(7),
      onChange: () => {},
    });
    expect(fresh.state.phase).toBe("idle");
    await flush();
    expect(fresh.state).toEqual(host.state);
  });
});
