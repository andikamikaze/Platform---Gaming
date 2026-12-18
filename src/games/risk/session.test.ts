import { describe, expect, it } from "vitest";
import { RiskSession } from "./session";
import { mulberry32, territoryById } from "./logic";

function seeded(mode: "vsBot" | "pass" = "vsBot", seats = 3): RiskSession {
  const session = new RiskSession({}, mulberry32(41));
  session.setup(mode, seats, 41);
  return session;
}

function placeAll(session: RiskSession): void {
  let guard = 0;
  while (session.phase === "reinforce" && session.reinforcementsLeft > 0 && guard < 200) {
    guard += 1;
    if (session.mustTradeFirst) {
      const seat = session.current as (typeof session.seats)[number];
      // Trade any valid trio via the session's finder on ids.
      const chosen = findAnySet(session, seat.hand);
      if (!chosen) break;
      if (session.tradeCards(chosen) === 0) break;
      continue;
    }
    const owned = session.ownedTerritories(session.turn);
    const target = owned[0] as string;
    if (!session.placeArmies(target, 1)) break;
  }
}

function findAnySet(session: RiskSession, ids: readonly string[]): string[] | null {
  const cards = ids
    .map((id) => session.cardById.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  for (let i = 0; i < cards.length; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      for (let k = j + 1; k < cards.length; k += 1) {
        const trio = [cards[i], cards[j], cards[k]] as typeof cards;
        const icons = trio.map((c) => c.icon);
        const wilds = icons.filter((x) => x === "wild").length;
        const unique = new Set(icons);
        if (wilds > 0 || unique.size === 1 || unique.size === 3) {
          return trio.map((c) => c.id);
        }
      }
    }
  }
  return null;
}

describe("risk session setup", () => {
  it("deals every territory and the classic army pools", () => {
    const session = seeded("vsBot", 3);
    const totalArmies = (seat: number): number =>
      session.ownedTerritories(seat).reduce((sum, id) => sum + session.armiesOf(id), 0);
    expect(session.ownedTerritories(0).length + session.ownedTerritories(1).length + session.ownedTerritories(2).length).toBe(42);
    expect(totalArmies(0)).toBe(35);
    expect(session.phase).toBe("reinforce");
    expect(session.reinforcementsLeft).toBeGreaterThanOrEqual(3);
  });

  it("places reinforcements and advances to the attack phase", () => {
    const session = seeded("pass", 3);
    placeAll(session);
    expect(session.reinforcementsLeft).toBe(0);
    expect(session.finishReinforce()).toBe(true);
    expect(session.phase).toBe("attack");
  });

  it("trades a valid card set for the escalating value", () => {
    const session = seeded("pass", 3);
    const seat = session.seats[0] as (typeof session.seats)[number];
    // Hand-craft a valid set in hand.
    const deck = [...session.cardById.values()];
    const infantry = deck.filter((c) => c.icon === "infantry").slice(0, 3);
    seat.hand = infantry.map((c) => c.id);
    const before = session.reinforcementsLeft;
    const value = session.tradeCards(seat.hand);
    expect(value).toBe(4);
    expect(session.reinforcementsLeft).toBe(before + 4);
    expect(seat.hand).toHaveLength(0);
    expect(session.setsTraded).toBe(1);
  });

  it("starts a fresh default game on new game", () => {
    const session = seeded("pass", 4);
    placeAll(session);
    session.finishReinforce();
    session.cheated = true;

    session.newGame();
    expect(session.setupKind).toBe("vsBot");
    expect(session.seatCount).toBe(3);
    expect(session.turn).toBe(0);
    expect(session.phase).toBe("reinforce");
    expect(session.cheated).toBe(false);
    expect(session.setsTraded).toBe(0);
    expect(session.winner).toBeNull();
    expect(session.seats).toHaveLength(3);
  });
});

describe("risk battles", () => {
  it("conquers a 1-army neighbour and requires a move-in", () => {
    const session = seeded("pass", 3);
    placeAll(session);
    session.finishReinforce();
    // Find an attackable border with a weak defender and stack the attacker.
    let from = "";
    let to = "";
    for (const candidate of session.ownedTerritories(0)) {
      const target = territoryById(candidate).adjacent.find(
        (nb) => session.ownerOf(nb) !== 0,
      );
      if (target) {
        from = candidate;
        to = target;
        break;
      }
    }
    expect(from).not.toBe("");
    session.armies.set(from, 10);
    session.armies.set(to, 1);
    let outcome = session.blitz(from, to);
    let guard = 0;
    while (outcome && !outcome.conquered && guard < 5) {
      guard += 1;
      outcome = session.blitz(from, to);
    }
    expect(outcome?.conquered).toBe(true);
    expect(session.ownerOf(to)).toBe(0);
    expect(session.pendingMoveIn).not.toBeNull();
    const pending = session.pendingMoveIn as { min: number; from: string };
    expect(session.moveIn(pending.min)).toBe(true);
    expect(session.armiesOf(to)).toBeGreaterThanOrEqual(pending.min);
  });

  it("plays a full VS Bot game to domination", () => {
      const session = seeded("vsBot", 3);
      let guard = 0;
      while (!session.over && guard < 20000) {
        guard += 1;
        const current = session.current;
        if (!current || current.eliminated) break;
        if (current.kind === "bot") {
          if (!session.botStep()) break;
          continue;
        }
        // Deterministic human driver through public APIs.
        if (session.phase === "reinforce") {
          const seat = session.seats[0] as (typeof session.seats)[number];
          const set = findAnySet(session, seat.hand);
          if ((session.mustTradeFirst || set !== null) && set !== null) {
            session.tradeCards(set);
            continue;
          }
          if (session.reinforcementsLeft > 0) {
            const owned = session.ownedTerritories(0);
            const border = owned.find((id) =>
              territoryById(id).adjacent.some((nb) => session.ownerOf(nb) !== 0),
            );
            session.placeArmies(border ?? (owned[0] as string), 1);
          } else {
            session.finishReinforce();
          }
          continue;
        }
        if (session.phase === "attack") {
          if (session.pendingForcedTrades > 0) {
            const set = findAnySet(session, (session.seats[0] as (typeof session.seats)[number]).hand);
            if (set) session.tradeCards(set);
            continue;
          }
          if (session.pendingMoveIn) {
            session.moveIn(session.pendingMoveIn.min);
            continue;
          }
          // Attack the weakest adjacent enemy from our strongest stack.
          let bestFrom = "";
          let bestTo = "";
          let bestScore = -Infinity;
          for (const from of session.ownedTerritories(0)) {
            if (session.armiesOf(from) < 3) continue;
            for (const to of territoryById(from).adjacent) {
              if (session.ownerOf(to) === 0) continue;
              const score = session.armiesOf(from) - session.armiesOf(to);
              if (score > bestScore) {
                bestScore = score;
                bestFrom = from;
                bestTo = to;
              }
            }
          }
          if (bestFrom && bestScore > 0) {
            const outcome = session.blitz(bestFrom, bestTo);
            if (!outcome) session.endAttack();
          } else {
            session.endAttack();
          }
          continue;
        }
        if (session.phase === "fortify") {
          session.endTurn();
          continue;
        }
        break;
      }
      expect(session.over).toBe(true);
      expect(session.winner).not.toBeNull();
    }, 120_000);
});
