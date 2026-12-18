import { describe, expect, it } from "vitest";
import { RideSession } from "./session";
import { mulberry32 } from "./logic";

function seeded(): RideSession {
  const session = new RideSession({}, mulberry32(9));
  session.setup("vsBot", 2, 9);
  return session;
}

function keepSetup(session: RideSession): void {
  let guard = 0;
  while (session.pendingTickets?.setup && guard < 20) {
    guard += 1;
    const pending = session.pendingTickets;
    session.keepTickets(pending.offer.map((_, i) => i).slice(0, pending.minKeep));
  }
}

describe("ticket-to-ride session", () => {
  it("deals hands and forces setup ticket keeping before play", () => {
    const session = seeded();
    expect(session.faceUp.filter(Boolean)).toHaveLength(5);
    expect(session.pendingTickets?.setup).toBe(true);
    expect(session.keepTickets([0])).toBe(false); // below minKeep of 2
    keepSetup(session);
    expect(session.pendingTickets).toBeNull();
    expect(session.seats.every((s) => s.tickets.length >= 2)).toBe(true);
    expect(session.seats.every((s) => session.handTotal(s) === 4)).toBe(true);
  });

  it("draws two cards per turn and ends the turn", () => {
    const session = seeded();
    keepSetup(session);
    const before = session.handTotal(session.seats[0] as (typeof session.seats)[number]);
    expect(session.drawCard(true)).toBe(true);
    expect(session.turn).toBe(0);
    expect(session.drawCard(true)).toBe(true);
    expect(session.handTotal(session.seats[0] as (typeof session.seats)[number])).toBe(before + 2);
    expect(session.turn).toBe(1);
    expect(session.drawsLeft).toBe(2);
  });

  it("a face-up locomotive consumes the whole draw action", () => {
    const session = seeded();
    keepSetup(session);
    const locoIndex = session.faceUp.findIndex((c) => c === "loco");
    if (locoIndex < 0) {
      (session.faceUp as (string | null)[])[0] = "loco";
      session.drawCard(false, 0);
    } else {
      session.drawCard(false, locoIndex);
    }
    expect(session.turn).toBe(1);
  });

  it("claims a route, spends the planned cards and scores its points", () => {
    const session = seeded();
    keepSetup(session);
    const seat = session.seats[0] as (typeof session.seats)[number];
    const route = session.routes.find((r) => r.length === 1 && r.color !== "gray") as (typeof session.routes)[number];
    seat.hand[route.color] = Math.max(seat.hand[route.color] ?? 0, route.length);
    expect(session.claimRoute(route.id)).toBe(true);
    expect(session.claimedBy.get(route.id)).toBe(0);
    expect(seat.trainsLeft).toBe(44);
    expect(seat.routeScore).toBe(1);
    expect(session.turn).toBe(1);
  });

  it("plays a full bot game to a scored result", () => {
    const session = seeded();
    keepSetup(session);
    let guard = 0;
    while (!session.over && guard < 3000) {
      guard += 1;
      const current = session.current;
      if (!current) break;
      if (session.pendingTickets) {
        const pending = session.pendingTickets;
        if (current.kind === "bot" || (session.seats[pending.seat]?.kind === "bot")) {
          session.botAct();
        } else {
          session.keepTickets(pending.offer.map((_, i) => i).slice(0, pending.minKeep));
        }
        continue;
      }
      if (current.kind === "bot") {
        session.botAct();
      } else {
        // Deterministic human: claim whenever a route is affordable,
        // take tickets early, otherwise draw.
        const claimable = session.routes.find((r) => session.claimable(r));
        if (claimable && guard % 2 === 0) {
          session.claimRoute(claimable.id);
        } else if (current.tickets.length < 2 && session.drawsLeft === 2 && guard % 3 === 0) {
          session.drawTickets();
        } else if (!session.drawCard(true)) {
          session.passTurn();
        }
      }
    }
    expect(session.over).toBe(true);
    expect(session.result).not.toBeNull();
    expect(session.result?.totals).toHaveLength(2);
    expect(session.result?.winner).toBeGreaterThanOrEqual(0);
  });

  it("starts a brand-new match on new game", () => {
    const session = seeded();
    keepSetup(session);
    const seat = session.seats[0] as (typeof session.seats)[number];
    const route = session.routes.find((r) => r.length === 1 && r.color !== "gray") as
      | (typeof session.routes)[number]
      | undefined;
    if (route) {
      seat.hand[route.color] = Math.max(seat.hand[route.color] ?? 0, route.length);
      session.claimRoute(route.id);
    }
    session.cheated = true;
    session.forceLocoDraw = true;

    session.newGame();
    expect(session.claimedBy.size).toBe(0);
    expect(session.turn).toBe(0);
    expect(session.drawsLeft).toBe(2);
    expect(session.pendingTickets?.setup).toBe(true);
    expect(session.winner).toBeNull();
    expect(session.result).toBeNull();
    expect(session.cheated).toBe(false);
    expect(session.forceLocoDraw).toBe(false);
    expect(session.seats.every((entry) => session.handTotal(entry) === 4)).toBe(true);
  });
});
