/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * OnlineTurnRoom controller, so host authority, co-op intents, day
 * resolution and reconnect are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  type OnlineWarAction,
  type OnlineWarState,
  applyOnlineWar,
  createOnlineWarState,
} from "./online";

const LEVEL = 3;

function options() {
  return {
    createState: (round: number, scores: number[]) => createOnlineWarState(LEVEL, round, scores),
    apply: applyOnlineWar,
    onChange: () => {},
    autoStart: false,
  };
}

function setup() {
  const pair = createTestRoomPair<OnlineWarState, OnlineWarAction>({
    gameId: "war-of-survivors",
  });
  const shared = options();
  const host = new OnlineTurnRoom<OnlineWarState, OnlineWarAction>(pair.host, shared);
  const guest = new OnlineTurnRoom<OnlineWarState, OnlineWarAction>(pair.guest, shared);
  host.start();
  return { pair, host, guest, shared };
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("war-of-survivors online transport", () => {
  it("applies host and guest assignments on the host and syncs both seats", () => {
    const { host, guest } = setup();
    const first = host.state.war.party[0];
    const second = host.state.war.party[1];
    if (!first || !second) throw new Error("The opening party should have survivors.");

    host.send({ type: "assign", pid: first.id, action: { type: "guard", zone: null } });
    expect(guest.state.war.party[0]?.action).toEqual({ type: "guard", zone: null });

    guest.send({ type: "assign", pid: second.id, action: { type: "scavenge", zone: "clinic" } });
    expect(host.state.war.party[1]?.action).toEqual({ type: "scavenge", zone: "clinic" });
    expect(guest.state).toEqual(host.state);
  });

  it("resolves the day only after both seats end it", () => {
    const { host, guest } = setup();
    const day = host.state.war.day;

    host.send({ type: "end" });
    expect(host.state.war.day).toBe(day);
    expect(guest.state.ended).toEqual([true, false]);
    expect(guest.state.turn).toBe(1);

    guest.send({ type: "end" });
    expect(host.state.war.day).toBe(day + 1);
    expect(guest.state.war.day).toBe(day + 1);
    expect(guest.state).toEqual(host.state);
  });

  it("ignores rejected guest intents without publishing", () => {
    const { host, guest } = setup();
    const before = JSON.stringify(host.state);

    guest.send({ type: "assign", pid: "nobody", action: { type: "rest", zone: null } });
    expect(JSON.stringify(host.state)).toBe(before);

    guest.send({ type: "end" });
    const afterEnd = JSON.stringify(host.state);
    guest.send({ type: "end" });
    expect(JSON.stringify(host.state)).toBe(afterEnd);
  });

  it("reconnects mid-match with the latest state and accepts the next intent", async () => {
    const { pair, host, shared } = setup();
    const first = host.state.war.party[0];
    if (!first) throw new Error("The opening party should have survivors.");

    host.send({ type: "assign", pid: first.id, action: { type: "guard", zone: null } });
    pair.disconnectGuest();
    host.send({ type: "end" });

    const room = pair.reconnectGuest();
    const reconnected = new OnlineTurnRoom<OnlineWarState, OnlineWarAction>(room, shared);
    await tick();
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "end" });
    expect(host.state.war.day).toBe(2);
    expect(reconnected.state).toEqual(host.state);
  });
});
