import { describe, expect, it } from "vitest";
import { CluedoSession } from "./session";
import { mulberry32, roomAt, suspectCard } from "./logic";

function seeded(mode: "vsBot" | "pass" = "vsBot", seats = 3): CluedoSession {
  const session = new CluedoSession({}, mulberry32(21));
  session.setup(mode, seats, 21);
  return session;
}

describe("cluedo session", () => {
  it("deals a hidden case file and even hands to Scarlett-first seats", () => {
    const session = seeded("vsBot", 3);
    expect(session.seats).toHaveLength(3);
    expect(session.seats[0]?.suspect).toBe("scarlett");
    expect(session.turn).toBe(0);
    const total = session.seats.reduce((sum, s) => sum + s.hand.length, 0);
    expect(total).toBe(18);
    expect(session.caseFile.suspect).toMatch(/^suspect:/);
    expect(session.caseFile.weapon).toMatch(/^weapon:/);
    expect(session.caseFile.room).toMatch(/^room:/);
    for (const seat of session.seats) {
      expect(seat.hand).not.toContain(session.caseFile.suspect);
    }
    expect(session.peekCaseFile().length).toBeGreaterThan(0);
  });

  it("roll highlights reachable cells and movement into a room opens suggesting", () => {
    const session = seeded();
    const dice = session.roll();
    expect(dice?.total).toBeGreaterThanOrEqual(2);
    expect(session.reachable.size).toBeGreaterThan(0);
    const roomCell = [...session.reachable.values()].find((c) => roomAt(c.x, c.y));
    if (roomCell) {
      expect(session.moveTo(roomCell.x, roomCell.y)).toBe(true);
      expect(session.phase).toBe("suggest");
      expect(session.currentRoomId()).not.toBeNull();
    } else {
      session.endTurn();
      expect(session.turn).toBe(1);
    }
  });

  it("a wrong accusation eliminates and a right one wins", () => {
    const session = seeded();
    const seat = session.seats[0] as (typeof session.seats)[number];
    // Wrong: pick the suspect the seat itself holds.
    const heldSuspect = seat.hand.find((id) => id.startsWith("suspect:"))?.replace("suspect:", "") as "scarlett";
    expect(session.accuse(heldSuspect, "rope", "hall")).toBe(false);
    expect(seat.active).toBe(false);
    expect(seat.accused).toBe(true);

    const session2 = seeded();
    const kase = session2.caseFile;
    const ok = session2.accuse(
      kase.suspect.replace("suspect:", "") as never,
      kase.weapon.replace("weapon:", "") as never,
      kase.room.replace("room:", ""),
    );
    expect(ok).toBe(true);
    expect(session2.winner).toBe(0);
    expect(session2.over).toBe(true);
  });

  it("plays a full VS Bot game with bot turns resolving refutations", () => {
    const session = seeded();
    let guard = 0;
    while (!session.over && guard < 4000) {
      guard += 1;
      const current = session.current;
      if (!current) break;
      if (session.phase === "refute") {
        const pending = session.pendingRefutation;
        if (!pending) break;
        if (pending.current !== null && pending.current !== undefined) {
          // Human refuter (seat 0): show the first candidate card.
          const candidates = pending.candidates;
          if (candidates.length > 0) session.showCard(candidates[0] as string);
          else break;
        } else {
          session.advanceRefutation();
        }
        continue;
      }
      if (current.kind === "bot") {
        if (!session.botStep()) break;
        continue;
      }
      // Deterministic human: roll, move to first reachable room if any,
      // suggest first possible cards, end turn. Accuse when deduced.
      if (session.phase === "move") {
        const deduction = session.deduce(0);
        if (deduction.suspect.size === 1 && deduction.weapon.size === 1 && deduction.room.size === 1) {
          session.accuse(
            [...deduction.suspect][0]?.replace("suspect:", "") as never,
            [...deduction.weapon][0]?.replace("weapon:", "") as never,
            [...deduction.room][0]?.replace("room:", "") as string,
          );
          continue;
        }
        if (session.canPassage() && guard % 3 === 0) {
          session.usePassage();
          continue;
        }
        if (session.canStayAndSuggest()) {
          session.stayAndSuggest();
          continue;
        }
        if (!session.dice) {
          session.roll();
          continue;
        }
        const roomCell = [...session.reachable.values()].find((c) => roomAt(c.x, c.y));
        const anyCell = [...session.reachable.values()][0];
        const target = roomCell ?? anyCell;
        if (target) session.moveTo(target.x, target.y);
        else session.endTurn();
        continue;
      }
      if (session.phase === "suggest") {
        const deduction = session.deduce(0);
        const suspectId = ([...deduction.suspect][0] ?? suspectCard("plum")).replace("suspect:", "");
        const weaponId = ([...deduction.weapon][0] ?? "weapon:rope").replace("weapon:", "");
        session.makeSuggestion(suspectId as never, weaponId as never);
        continue;
      }
      if (session.phase === "endturn") {
        session.endTurn();
        continue;
      }
      break;
    }
    expect(session.over).toBe(true);
  }, 60_000);

  it("deals a brand-new case on new game", () => {
    const session = seeded("pass", 4);
    session.roll();
    const previousCase = session.caseFile;
    session.cheated = true;

    session.newGame();
    expect(session.setupKind).toBe("pass");
    expect(session.seatCount).toBe(4);
    expect(session.turn).toBe(0);
    expect(session.phase).toBe("move");
    expect(session.dice).toBeNull();
    expect(session.winner).toBeNull();
    expect(session.over).toBe(false);
    expect(session.cheated).toBe(false);
    expect(session.caseFile).not.toBe(previousCase);
    expect(session.seats).toHaveLength(4);
    expect(session.seats.every((seat) => seat.active)).toBe(true);
  });
});
