import { describe, expect, it } from "vitest";
import { CandyLandSession } from "./session";
import { mulberry32 } from "./logic";

function seededSession(): CandyLandSession {
  const session = new CandyLandSession({}, mulberry32(7));
  session.setup("vsBot", 2, 7);
  return session;
}

describe("candy-land session", () => {
  it("starts vs bot with You to move and a full deck", () => {
    const session = seededSession();
    expect(session.seats).toHaveLength(2);
    expect(session.seats[0]?.name).toBe("You");
    expect(session.seats[1]?.kind).toBe("bot");
    expect(session.turn).toBe(0);
    expect(session.deck).toHaveLength(52);
  });

  it("draws, moves automatically and passes the turn", () => {
    const session = seededSession();
    const outcome = session.draw();
    expect(outcome).not.toBeNull();
    expect(outcome?.seat).toBe(0);
    expect(outcome?.card).not.toBeNull();
    expect(session.turn).toBe(1);
    expect(session.seats[0]?.draws).toBe(1);
  });

  it("plays a full game to a winner with repeated draws", () => {
    const session = seededSession();
    let guard = 0;
    while (!session.over && guard < 500) {
      expect(session.draw()).not.toBeNull();
      guard += 1;
    }
    expect(session.over).toBe(true);
    expect(session.winner).not.toBeNull();
    expect(session.seats[session.winner as number]?.pos).toBe(119);
  });

  it("supports pass-and-play seats and sticky skips", () => {
    const session = new CandyLandSession({}, mulberry32(3));
    session.setup("pass", 4, 3);
    expect(session.seats.map((s) => s.kind)).toEqual(["human", "human", "human", "human"]);
    // Force a sticky landing for the first seat.
    const sticky = session.path.find((s) => s.sticky);
    (session.seats[0] as { pos: number }).pos = (sticky as { index: number }).index;
    (session.seats[0] as { skipNext: boolean }).skipNext = true;
    const outcome = session.draw();
    expect(outcome?.skipped).toBe(true);
    expect(session.seats[0]?.skipNext).toBe(false);
    expect(session.turn).toBe(1);
  });

  it("instant win ends the game on the castle", () => {
    const session = seededSession();
    session.instantWin();
    expect(session.over).toBe(true);
    expect(session.winner).toBe(0);
    expect(session.draw()).toBeNull();
  });
});
