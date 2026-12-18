import { describe, expect, it } from "vitest";
import { LifeSession, START_ID } from "./session";
import { mulberry32 } from "./logic";

function seeded(): LifeSession {
  const session = new LifeSession({}, mulberry32(11));
  session.setup("vsBot", 2, 11);
  return session;
}

function drive(session: LifeSession, guardLimit = 2000): void {
  let guard = 0;
  while (!session.over && guard < guardLimit) {
    guard += 1;
    const seat = session.current;
    if (!seat) break;
    if (session.pending) {
      if (seat.kind === "bot") session.botDecide();
      else break;
    } else if (seat.kind === "bot") {
      session.botAct();
    } else {
      break;
    }
  }
}

describe("game-of-life session", () => {
  it("opens the path choice before the first spin", () => {
    const session = seeded();
    expect(session.seats[0]?.money).toBe(200_000);
    const outcome = session.spin();
    expect(outcome?.spun).toBe(0);
    expect(session.pending?.kind).toBe("pathChoice");
    session.choosePath(false);
    expect(session.pending?.kind).toBe("pickCareer");
    session.chooseCareer(0);
    expect(session.seats[0]?.career).not.toBeNull();
    expect(session.pending).toBeNull();
  });

  it("college path charges tuition and gates graduation behind the stop chain", () => {
    const session = seeded();
    session.spin();
    session.choosePath(true);
    expect(session.seats[0]?.money).toBe(100_000);
    expect(session.pending).toBeNull();
    const outcome = session.spin();
    expect(outcome).not.toBeNull();
    expect(session.seats[0]?.pos).not.toBe(0);
  });

  it("plays a full bot-vs-human game to retirement with auto decisions", () => {
    const session = seeded();
    let guard = 0;
    // Drive the bot seat whenever it is its turn; drive the human with
    // simple deterministic choices so the whole match completes headlessly.
    while (!session.over && guard < 6000) {
      guard += 1;
      const seat = session.current;
      if (!seat) break;
      if (session.pending) {
        if (seat.kind === "bot") session.botDecide();
        else if (session.pending.kind === "pathChoice") session.choosePath(false);
        else if (session.pending.kind === "pickCareer") session.chooseCareer(0);
        else if (session.pending.kind === "houseOffer") session.buyHouse(false);
        else if (session.pending.kind === "investPick") session.chooseInvestment(7);
        else if (session.pending.kind === "yesNo") session.answerYesNo(session.pending.topic !== "retireEarly");
        else if (session.pending.kind === "graduateSpin") session.spinToGraduate();
      } else {
        session.spin();
      }
    }
    expect(session.over).toBe(true);
    expect(session.seats.every((s) => s.finished)).toBe(true);
    expect(session.seats.map((s) => s.retireOrder).sort()).toEqual([0, 1]);
    drive(session); // no-op after the game ends; keeps helper referenced
  });

  it("loans cover payments the cash cannot", () => {
    const session = seeded();
    const seat = session.seats[0] as (typeof session.seats)[number];
    seat.money = 10_000;
    seat.loans = 0;
    session.spin();
    session.choosePath(true); // $100K tuition from $10K cash
    expect(seat.loans).toBeGreaterThanOrEqual(80_000);
    expect(seat.money).toBeGreaterThanOrEqual(0);
  });

  it("starts a brand-new run on new game", () => {
    const session = seeded();
    session.spin();
    session.choosePath(false);
    session.chooseCareer(0);
    session.cheats.nextSpin = 10;
    session.cheated = true;

    session.newGame();
    expect(session.setupKind).toBe("vsBot");
    expect(session.seatCount).toBe(2);
    expect(session.turn).toBe(0);
    expect(session.pending).toBeNull();
    expect(session.over).toBe(false);
    expect(session.cheated).toBe(false);
    expect(session.cheats).toEqual({ nextSpin: null, noLoans: false });
    expect(session.seats[0]?.pos).toBe(START_ID);
    expect(session.seats[0]?.money).toBe(200_000);
    expect(session.seats.every((seat) => !seat.finished)).toBe(true);
  });
});
