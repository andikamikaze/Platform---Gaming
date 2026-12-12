import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "./race-room";
import type { RoomAction, RoomContext, RoomPlayer } from "./types";

class FakeRaceRoom implements RoomContext<RaceState<number, number>, RaceAction<number>> {
  readonly code = "ABC123";
  readonly gameId = "race-test";
  readonly maxPlayers = 2;
  readonly seat = 0;
  readonly isHost = true;

  players_list: RoomPlayer[] = [
    { uid: "u0", name: "Host", seat: 0, role: "host", joinedAt: 1, lastSeen: 1 },
    { uid: "u1", name: "Guest", seat: 1, role: "guest", joinedAt: 1, lastSeen: 1 },
  ];
  published: RaceState<number, number>[] = [];
  private stateHandler:
    | ((state: RaceState<number, number>, version: number) => void)
    | null = null;
  private actionHandler: ((action: RoomAction<RaceAction<number>>) => void) | null = null;

  players(): RoomPlayer[] {
    return this.players_list;
  }
  sendAction(type: string, payload: RaceAction<number>): void {
    this.emitAction({ id: `a${Date.now()}`, uid: "u0", seat: 0, type, payload, createdAt: Date.now() });
  }
  publishState(state: RaceState<number, number>): void {
    this.published.push(state);
    this.stateHandler?.(state, state.version);
  }
  swapSeats(): void {}
  publishSecret(): void {}
  onSecret(): () => void {
    return () => {};
  }
  onState(
    handler: (state: RaceState<number, number>, version: number) => void,
  ): () => void {
    this.stateHandler = handler;
    return () => {};
  }
  onAction(handler: (action: RoomAction<RaceAction<number>>) => void): () => void {
    this.actionHandler = handler;
    return () => {};
  }
  onPlayers(): () => void {
    return () => {};
  }
  async leave(): Promise<void> {}

  emitAction(action: RoomAction<RaceAction<number>>): void {
    this.actionHandler?.(action);
  }
}

function setup(): { room: FakeRaceRoom; race: RaceRoom<number, number> } {
  const room = new FakeRaceRoom();
  const race = new RaceRoom<number, number>(room, {
    rounds: 2,
    timeLimitMs: 1000,
    createQuestion: (round) => round,
    judge: (question, answer) =>
      answer === question ? { correct: true, points: 10 } : { correct: false, points: 0 },
    reveal: (question) => ({ answer: question, label: `Round ${question}` }),
    onChange: () => {},
  });
  return { room, race };
}

function answer(seat: number, value: number): RoomAction<RaceAction<number>> {
  return {
    id: `a-${seat}-${value}`,
    uid: `u${seat}`,
    seat: seat as 0 | 1,
    type: "answer",
    payload: { type: "answer", answer: value },
    createdAt: Date.now(),
  };
}

describe("RaceRoom", () => {
  it("starts a round and hides answers until everyone answers", () => {
    const { room, race } = setup();
    race.start();
    expect(race.state.phase).toBe("question");
    expect(race.state.question).toBe(1);
    expect(room.published.at(-1)?.answers).toEqual([]);

    race.submit(1);
    expect(race.state.answers).toHaveLength(1);
    expect(race.state.phase).toBe("question");

    room.emitAction(answer(1, 2));
    expect(race.state.phase).toBe("reveal");
    expect(race.state.scores[0]).toBe(10);
    expect(race.state.scores[1]).toBe(0);
    expect(race.state.reveal?.label).toBe("Round 1");
  });

  it("advances rounds, finishes and rematches", () => {
    const { room, race } = setup();
    race.start();
    race.submit(1);
    room.emitAction(answer(1, 2));
    race.next();
    expect(race.state.round).toBe(2);

    race.submit(1);
    room.emitAction(answer(1, 2));
    race.next();
    expect(race.state.phase).toBe("done");

    race.rematch();
    expect(race.state.phase).toBe("question");
    expect(race.state.round).toBe(1);
    expect(race.state.scores).toEqual([0, 0, 0, 0]);
  });

  it("reveals on the host clock when the deadline passes", () => {
    const { race } = setup();
    race.start();
    race.state.endsAt = Date.now() - 1;
    race.tick();
    expect(race.state.phase).toBe("reveal");
    expect(race.state.answers).toHaveLength(0);
  });
});
