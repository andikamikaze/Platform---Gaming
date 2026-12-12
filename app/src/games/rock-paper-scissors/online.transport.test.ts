/*
 * Transport-level test: two RoomContext peers drive the shared RaceRoom for
 * Rock Paper Scissors, so host authority, hidden moves, judgeRound pair
 * scoring and reconnect replay are exercised on top of the pure RPS_RACE.
 */
import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair, type TestRoomPair } from "../../core/rooms/testing-room";
import { mulberry32, type Move } from "./logic";
import { RPS_RACE, type RpsQuestion } from "./online";

type RpsState = RaceState<RpsQuestion, Move>;
type RpsAction = RaceAction<Move>;
type RpsRace = RaceRoom<RpsQuestion, Move>;
type RpsPair = TestRoomPair<RpsState, RpsAction>;

const SEED = 2026;

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Guest", seat: 1 },
];

function setup(rounds = RPS_RACE.rounds): { pair: RpsPair; rooms: RpsRace[]; host: RpsRace } {
  const pair = createTestRoomPair<RpsState, RpsAction>({
    gameId: "rock-paper-scissors",
    players: PLAYERS,
  });
  const rooms = pair.peers.map(
    (peer) =>
      new RaceRoom<RpsQuestion, Move>(peer.context, {
        ...RPS_RACE,
        rounds,
        random: mulberry32(SEED),
        onChange: () => {},
      }),
  );
  const host = rooms[0];
  if (!host) throw new Error("No room attached to the host seat");
  return { pair, rooms, host };
}

function roomAt(rooms: readonly RpsRace[], seat: number): RpsRace {
  const room = rooms[seat];
  if (!room) throw new Error(`No race attached to seat ${seat}`);
  return room;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("rock-paper-scissors online transport", () => {
  it("opens round 1 for both seats and hides each move until the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();

    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(1);
    expect(host.state.question).toEqual({ round: 1 });
    for (const room of rooms) {
      expect(room.state.phase).toBe("question");
      expect(room.state.question).toEqual({ round: 1 });
      expect(room.state.answers).toEqual([]);
    }

    roomAt(rooms, 0).submit("rock");
    expect(host.state.answers).toHaveLength(1);
    expect(pair.state()?.answers).toEqual([]);
    expect(roomAt(rooms, 1).state.answers).toEqual([]);

    roomAt(rooms, 1).submit("paper");
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([0, 3, 0, 0]);
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);
  });

  it("scores a win, a draw and a loss across rounds and keeps both peers in sync", () => {
    const { pair, rooms, host } = setup(3);
    host.start();

    roomAt(rooms, 0).submit("rock");
    roomAt(rooms, 1).submit("scissors");
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([3, 0, 0, 0]);
    for (const room of rooms) expect(room.state).toEqual(host.state);

    host.next();
    expect(host.state.round).toBe(2);
    roomAt(rooms, 1).submit("paper");
    roomAt(rooms, 0).submit("paper");
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([4, 1, 0, 0]);
    for (const room of rooms) expect(room.state).toEqual(host.state);

    host.next();
    expect(host.state.round).toBe(3);
    roomAt(rooms, 0).submit("scissors");
    roomAt(rooms, 1).submit("rock");
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([4, 4, 0, 0]);
    for (const room of rooms) expect(room.state).toEqual(host.state);
    expect(pair.state()).toEqual(host.state);

    host.next();
    expect(host.state.phase).toBe("done");
    for (const room of rooms) expect(room.state).toEqual(host.state);
  });

  it("rejects a duplicate answer from one seat and an answer after the reveal", () => {
    const { pair, rooms, host } = setup();
    host.start();

    roomAt(rooms, 1).submit("rock");
    roomAt(rooms, 1).submit("paper");
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.answers[0]).toMatchObject({ seat: 1, answer: "rock" });

    roomAt(rooms, 0).submit("paper");
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([3, 0, 0, 0]);
    const revealed = host.state;

    roomAt(rooms, 1).submit("scissors");
    pair.peers[1]?.context.sendAction("answer", { type: "answer", answer: "scissors" });
    expect(host.state).toEqual(revealed);
  });

  it("catches a peer that dropped mid-round up to the host after reconnecting", async () => {
    const { pair, rooms, host } = setup();
    host.start();

    pair.disconnectPeer("u1");
    roomAt(rooms, 0).submit("rock");
    expect(host.state.phase).toBe("question");
    expect(host.state.answers).toHaveLength(1);

    host.tick(Date.now() + host.state.timeLimitMs + 1);
    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers).toHaveLength(1);
    expect(host.state.scores).toEqual([0, 0, 0, 0]);

    host.next();
    expect(host.state.phase).toBe("question");
    expect(host.state.round).toBe(2);

    const context = pair.reconnectPeer("u1");
    const fresh = new RaceRoom<RpsQuestion, Move>(context, {
      ...RPS_RACE,
      random: mulberry32(SEED),
      onChange: () => {},
    });
    expect(fresh.state.phase).toBe("idle");
    await flush();
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state.round).toBe(2);

    fresh.submit("paper");
    roomAt(rooms, 0).submit("rock");
    expect(host.state.phase).toBe("reveal");
    expect(host.state.scores).toEqual([0, 3, 0, 0]);
  });
});
