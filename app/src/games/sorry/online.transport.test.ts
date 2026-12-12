/*
 * Transport-level test: four RoomContexts drive the real SorryOnline
 * controller, so host authority, seat rotation 0-3, intent validation and
 * reconnect are exercised on top of the real session state machine.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import {
  HOME_PROGRESS,
  PAWNS_PER_SEAT,
  isPawnOnBoard,
  mulberry32,
  type Seat,
} from "./logic";
import { redactSorryState, type OnlineSorryAction } from "./online";
import { SorryOnline } from "./online-controller";
import { SorrySession, type SorryState } from "./session";

const PLAYERS = [
  { uid: "p1", name: "Ana", seat: 0 },
  { uid: "p2", name: "Budi", seat: 1 },
  { uid: "p3", name: "Cici", seat: 2 },
  { uid: "p4", name: "Dodi", seat: 3 },
];

function setup(seed = 5) {
  const pair = createTestRoomPair<SorryState, OnlineSorryAction>({
    gameId: "sorry",
    players: PLAYERS,
  });
  const sessions: SorrySession[] = [];
  const controllers: SorryOnline[] = [];
  for (const peer of pair.peers) {
    const session = new SorrySession({}, mulberry32(seed + peer.seat));
    sessions.push(session);
    controllers.push(new SorryOnline(peer.context, session));
  }
  const hostSession = sessions[0];
  if (!hostSession) throw new Error("missing host session");
  hostSession.startOnline();
  return { pair, hostSession, sessions, controllers };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function controllerFor(controllers: readonly SorryOnline[], seat: Seat): SorryOnline {
  const controller = controllers[seat];
  if (!controller) throw new Error(`missing controller for seat ${seat}`);
  return controller;
}

function expectSynced(hostSession: SorrySession, sessions: readonly SorrySession[]): void {
  const published = redactSorryState(hostSession.state);
  for (const session of sessions) expect(session.state).toEqual(published);
}

function firstRivalPawn(
  state: SorryState,
  seat: Seat,
  predicate: (progress: number) => boolean,
): { seat: Seat; pi: number } | null {
  for (let other = 0; other < 4; other += 1) {
    if (other === seat) continue;
    const rival = other as Seat;
    for (let pi = 0; pi < PAWNS_PER_SEAT; pi += 1) {
      if (predicate(state.pawns[rival][pi] ?? -1)) return { seat: rival, pi };
    }
  }
  return null;
}

/** Drives one full turn for `seat` through that seat's own controller. */
function playTurn(
  controllers: readonly SorryOnline[],
  hostSession: SorrySession,
  seat: Seat,
): void {
  const controller = controllerFor(controllers, seat);
  for (let guard = 0; guard < 40; guard += 1) {
    const state = hostSession.state;
    if (state.turn !== seat || state.phase === "over") return;
    switch (state.phase) {
      case "draw":
        controller.send({ type: "draw" });
        break;
      case "reveal":
        controller.send({ type: "playCard" });
        break;
      case "choose": {
        const pick = state.pick;
        if (!pick) return;
        if (pick.kind === "sorry") {
          const target = firstRivalPawn(state, seat, isPawnOnBoard);
          if (!target) {
            controller.send({ type: "endTurn" });
            break;
          }
          controller.send({ type: "pick", pl: target.seat, pi: target.pi });
        } else if (pick.kind === "swipe") {
          const own = state.pawns[seat].findIndex((progress) => progress >= 0 && progress <= 39);
          if (own < 0) {
            controller.send({ type: "endTurn" });
            break;
          }
          controller.send({ type: "pick", pl: seat, pi: own });
        } else {
          const own = state.pawns[seat].findIndex((progress) => progress !== HOME_PROGRESS);
          if (own < 0) {
            controller.send({ type: "endTurn" });
            break;
          }
          controller.send({ type: "pick", pl: seat, pi: own });
        }
        break;
      }
      case "splitpick":
        controller.send({ type: "split", mode: "1+3" });
        break;
      case "leg": {
        const own = state.pawns[seat].findIndex((progress) => progress !== HOME_PROGRESS);
        if (own < 0) {
          controller.send({ type: "endTurn" });
          break;
        }
        controller.send({ type: "pick", pl: seat, pi: own });
        break;
      }
      case "anim":
        controller.send({ type: "done" });
        break;
      case "discard":
        controller.send({ type: "endTurn" });
        break;
      default:
        return;
    }
  }
  throw new Error(`seat ${seat} turn did not finish`);
}

describe("sorry online transport", () => {
  it("rotates seats 0-3 and keeps all four peer views in sync", () => {
    const { hostSession, sessions, controllers } = setup();
    const order: number[] = [];
    for (let turn = 0; turn < 4 && !hostSession.over; turn += 1) {
      const seat = hostSession.state.turn;
      order.push(seat);
      playTurn(controllers, hostSession, seat);
      expectSynced(hostSession, sessions.slice(1));
    }

    expect(order).toEqual([0, 1, 2, 3]);
    expect(hostSession.state.turn).toBe(0);
    expect(hostSession.seats).toEqual([0, 1, 2, 3]);
    expect(hostSession.state.pawns).toHaveLength(4);
  });

  it("rejects out-of-turn and illegal intents without changing the host state", () => {
    const { pair, hostSession, controllers } = setup();

    const before = JSON.stringify(pair.state());
    controllerFor(controllers, 2).send({ type: "draw" });
    expect(JSON.stringify(pair.state())).toBe(before);

    controllerFor(controllers, 0).send({ type: "draw" });
    expect(hostSession.state.phase).toBe("reveal");
    const afterDraw = JSON.stringify(pair.state());

    // Drawing again and picking a pawn are both illegal in the reveal phase.
    controllerFor(controllers, 0).send({ type: "draw" });
    controllerFor(controllers, 0).send({ type: "pick", pl: 0, pi: 0 });
    expect(JSON.stringify(pair.state())).toBe(afterDraw);
    expect(hostSession.state.phase).toBe("reveal");
  });

  it("keeps playing while one peer is away, then catches it up on reconnect", async () => {
    const { pair, hostSession, sessions, controllers } = setup();
    playTurn(controllers, hostSession, 0);
    expect(hostSession.state.turn).toBe(1);

    const uid = pair.peers[2]?.uid;
    if (!uid) throw new Error("missing peer");
    pair.disconnectPeer(uid);
    playTurn(controllers, hostSession, 1);
    expect(hostSession.state.turn).toBe(2);
    expectSynced(hostSession, [sessions[1], sessions[3]].filter((session) => session !== undefined));

    // A disconnected peer's intent never reaches the host.
    const before = JSON.stringify(pair.state());
    controllerFor(controllers, 2).send({ type: "draw" });
    expect(JSON.stringify(pair.state())).toBe(before);

    const room = pair.reconnectPeer(uid);
    const freshSession = new SorrySession({}, mulberry32(99));
    const fresh = new SorryOnline(room, freshSession);
    await tick();

    expect(fresh.seat).toBe(2);
    expect(freshSession.state).toEqual(redactSorryState(hostSession.state));

    playTurn([controllerFor(controllers, 0), controllerFor(controllers, 1), fresh, controllerFor(controllers, 3)], hostSession, 2);
    expect(hostSession.state.turn).toBe(3);
    expectSynced(hostSession, [sessions[1], freshSession, sessions[3]].filter((session) => session !== undefined));
  });

  it("rematch resets the board but keeps all four seats and their wins", () => {
    const { hostSession, controllers } = setup();
    hostSession.state.phase = "over";
    hostSession.state.winner = 1;
    hostSession.state.scores[1] += 1;

    controllerFor(controllers, 0).send({ type: "rematch" });

    expect(hostSession.seats).toEqual([0, 1, 2, 3]);
    expect(hostSession.state.phase).toBe("draw");
    expect(hostSession.state.winner).toBeNull();
    expect(hostSession.state.turn).toBe(0);
    expect(hostSession.state.scores).toEqual([0, 1, 0, 0]);
  });
});
