/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * ClashOnline controller, so host authority, guest intents, the battle clock
 * and reconnect are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import {
  BATTLE_TICK_MS,
  ClashOnline,
  type OnlineClashAction,
  type OnlineClashState,
} from "./online";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup() {
  const pair = createTestRoomPair<OnlineClashState, OnlineClashAction>({
    gameId: "clash-quest",
    maxPlayers: 2,
  });
  const host = new ClashOnline(pair.host);
  const guest = new ClashOnline(pair.guest);
  host.start();
  return { pair, host, guest };
}

describe("clash-quest online transport", () => {
  it("publishes the opening state when the host starts", () => {
    const { pair, host, guest } = setup();
    expect(pair.state()).not.toBeNull();
    expect(guest.state).toEqual(host.state);
    expect(guest.state.seats[0].grid.filter(Boolean).length).toBeGreaterThan(0);
  });

  it("applies the host's own intent and mirrors it to the guest", () => {
    const { host, guest } = setup();
    const before = host.state.seats[0].grid.filter(Boolean).length;
    host.send({ type: "recruit" });
    expect(host.state.seats[0].grid.filter(Boolean).length).toBeGreaterThan(before);
    expect(guest.state).toEqual(host.state);
  });

  it("applies guest intents on the host and syncs both seats", () => {
    const { host, guest } = setup();
    const before = host.state.seats[1].grid.filter(Boolean).length;
    guest.send({ type: "recruit" });
    expect(host.state.seats[1].grid.filter(Boolean).length).toBeGreaterThan(before);
    expect(guest.state).toEqual(host.state);
  });

  it("drops an invalid intent without publishing", () => {
    const { pair, host, guest } = setup();
    const version = pair.version();
    guest.send({ type: "tap", index: 999 });
    expect(pair.version()).toBe(version);
    expect(host.state.seats[1].selected).toBeNull();
    expect(guest.state).toEqual(host.state);
  });

  it("streams the host's battle ticks to the guest", () => {
    const { host, guest } = setup();
    host.send({ type: "battle" });
    guest.send({ type: "battle" });
    expect(host.state.seats[0].phase).toBe("battle");
    expect(host.state.seats[1].phase).toBe("battle");
    host.tick(BATTLE_TICK_MS);
    expect(host.state.seats[0].battle?.ticks).toBe(1);
    expect(guest.state.seats[0].battle?.ticks).toBe(1);
    expect(guest.state.seats[1].battle?.ticks).toBe(1);
  });

  it("reconnects mid-match with the latest state and accepts the next intent", async () => {
    const { pair, host } = setup();
    host.send({ type: "recruit" });
    pair.disconnectGuest();
    host.send({ type: "recruit" });

    const room = pair.reconnectGuest();
    const guest = new ClashOnline(room);
    await flush();
    expect(guest.state).toEqual(host.state);

    guest.send({ type: "tap", index: 0 });
    expect(host.state.seats[1].selected).toBe(0);
  });

  it("stops receiving updates after destroy", () => {
    const { host, guest } = setup();
    guest.destroy();
    const before = guest.state;
    host.send({ type: "recruit" });
    expect(guest.state).toBe(before);
  });
});
