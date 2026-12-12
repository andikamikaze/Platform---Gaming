import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "./testing-room";
import { OnlineTurnRoom, type OnlineApplyResult, type OnlineTurnOptions, type OnlineTurnState } from "./turn-room";

interface TestState extends OnlineTurnState {
  log: string[];
}

type TestAction = { type: "move" } | { type: "rematch" };

function createState(round = 1, scores: number[] = [0, 0, 0, 0]): TestState {
  return { turn: 0, over: false, winner: null, round, scores, log: [] };
}

function apply(state: TestState, seat: number, action: TestAction): OnlineApplyResult<TestState> {
  if (state.over) return { state, error: "Match selesai." };
  if (state.turn !== seat) return { state, error: "Bukan giliranmu." };
  if (action.type === "rematch") return { state };
  return { state: { ...state, turn: (seat + 1) % 2, log: [...state.log, `p${seat}`] } };
}

function setup(
  playerCount = 2,
  options: Partial<OnlineTurnOptions<TestState, TestAction>> = {},
) {
  const players = Array.from({ length: playerCount }, (_, index) => ({
    uid: `u${index}`,
    name: `P${index + 1}`,
    seat: index,
  }));
  const pair = createTestRoomPair<TestState, TestAction>({ gameId: "timer-test", players });
  let now = 1000;
  const changes: TestState[] = [];
  const room = new OnlineTurnRoom(pair.host, {
    createState,
    apply,
    onChange: (state) => changes.push(state),
    turnMs: 1000,
    now: () => now,
    ...options,
  });
  return {
    pair,
    room,
    changes,
    advance: (ms: number) => {
      now += ms;
    },
    now: () => now,
  };
}

describe("OnlineTurnRoom turn clock", () => {
  it("passes the turn when the clock expires", () => {
    const { room, advance } = setup(2, { timeout: "pass" });
    room.start();
    expect(room.secondsLeft()).toBe(1);

    advance(1100);
    expect(room.secondsLeft()).toBe(0);
    room.tick();
    expect(room.state.turn).toBe(1);
    room.destroy();
  });

  it("forfeits a 2P match on timeout by default", () => {
    const { room, advance } = setup(2);
    room.start();
    advance(1100);
    room.tick();
    expect(room.state.over).toBe(true);
    expect(room.state.winner).toBe(1);
    room.destroy();
  });

  it("uses a custom timeout handler when the game provides one", () => {
    const { room, advance } = setup(4, {
      timeout: (state, seat) => ({
        state: { ...state, turn: 3, log: [...state.log, `timeout-${seat}`] },
      }),
    });
    room.start();
    advance(1100);
    room.tick();
    expect(room.state.turn).toBe(3);
    expect(room.state.log).toEqual(["timeout-0"]);
    room.destroy();
  });

  it("skips the turn of a player who left a 4P room", () => {
    const { pair, room } = setup(4);
    room.start();
    expect(room.state.turn).toBe(0);

    pair.leavePeer("u1");
    expect(room.state.turn).toBe(0); // seat 0 still active

    pair.leavePeer("u0"); // current seat leaves
    expect(room.state.turn).toBe(2);
    room.destroy();
  });

  it("ends a 2P match when a player leaves", () => {
    const { pair, room } = setup(2);
    room.start();
    pair.leavePeer("u1");
    expect(room.state.over).toBe(true);
    expect(room.state.winner).toBe(0);
    room.destroy();
  });

  it("never runs the clock on the guest", () => {
    const pair = createTestRoomPair<TestState, TestAction>({ gameId: "timer-test" });
    let now = 0;
    const guest = new OnlineTurnRoom(pair.guest, {
      createState,
      apply,
      onChange: () => {},
      turnMs: 1000,
      now: () => now,
    });
    now = 5000;
    guest.tick();
    expect(guest.state.turn).toBe(0);
    expect(guest.state.over).toBe(false);
    guest.destroy();
  });
});
