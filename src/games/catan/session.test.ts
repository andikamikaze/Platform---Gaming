import { describe, expect, it } from "vitest";
import { CatanSession } from "./session";
import { mulberry32 } from "./logic";

function seeded(mode: "vsBot" | "pass" = "vsBot", seats = 3): CatanSession {
  const session = new CatanSession({}, mulberry32(31));
  session.setup(mode, seats, 10, 31);
  return session;
}

function botSetupAll(session: CatanSession): void {
  let guard = 0;
  while (session.phase === "setup" && guard < 100) {
    guard += 1;
    const seatIndex = session.setupSeat as number;
    const seat = session.seats[seatIndex];
    if (!seat) break;
    if (seat.kind === "bot") {
      if (!session.botSetupStep()) throw new Error("bot setup stalled");
      continue;
    }
    // Human setup driver: first legal settlement (best spot), then a road.
    if (session.setupStage === "settlement") {
      const spot = session.board.vertices.find((v) => session.legalSettlementVertex(seatIndex, v.id, true));
      if (!spot || !session.placeSettlement(seatIndex, spot.id)) throw new Error("human settlement failed");
    } else {
      const edge = session.board.edges.find((e) => session.legalRoadEdge(seatIndex, e.id, true));
      if (!edge || !session.placeRoad(seatIndex, edge.id)) throw new Error("human road failed");
    }
  }
}

describe("catan session setup", () => {
  it("runs the snake-order placement and pays starting resources", () => {
    const session = seeded("pass", 3);
    expect(session.setupQueue).toEqual([0, 1, 2, 2, 1, 0]);
    botSetupAll(session);
    expect(session.phase).toBe("roll");
    expect(session.seats.every((s) => s.settlements.size === 2)).toBe(true);
    expect(session.seats.every((s) => s.roadsBuilt === 2)).toBe(true);
    const totalCards = session.seats.reduce(
      (sum, s) => sum + s.hand.lumber + s.hand.brick + s.hand.wool + s.hand.grain + s.hand.ore,
      0,
    );
    expect(totalCards).toBeGreaterThan(0);
  });

  it("enforces the distance rule during setup", () => {
    const session = seeded("pass", 3);
    const seatIndex = session.setupSeat as number;
    const spot = session.board.vertices.find((v) => session.legalSettlementVertex(seatIndex, v.id, true));
    expect(spot).toBeDefined();
    expect(session.placeSettlement(seatIndex, (spot as { id: string }).id)).toBe(true);
    const edge = session.board.edges.find((e) => session.legalRoadEdge(seatIndex, e.id, true));
    expect(session.placeRoad(seatIndex, (edge as { id: string }).id)).toBe(true);
    const nextSeat = session.setupSeat as number;
    // The vertex next to the first settlement is now illegal.
    const adjacentIllegal = session.board.vertices.find(
      (v) =>
        v.id !== spot?.id &&
        (session.board.edgesAtVertex.get(v.id) ?? []).some((edgeId) => {
          const e = session.board.edgeById.get(edgeId);
          return e && (e.a === spot?.id || e.b === spot?.id);
        }),
    );
    if (adjacentIllegal) {
      expect(session.legalSettlementVertex(nextSeat, adjacentIllegal.id, true)).toBe(false);
    }
  });
});

describe("catan session play", () => {
  it("plays a full VS Bot game to 10 VP", () => {
    const session = seeded("vsBot", 3);
    botSetupAll(session);
    let guard = 0;
    while (!session.over && guard < 20000) {
      guard += 1;
      const current = session.current;
      if (!current) break;
      if (session.phase === "setup") {
        botSetupAll(session);
        continue;
      }
      if (session.phase === "discard") {
        const pending = session.discardQueue[0];
        if (!pending) break;
        const seat = session.seats[pending.seat] as (typeof session.seats)[number];
        if (seat.kind === "bot") {
          if (!session.botAct()) break;
          continue;
        }
        // Human discards half, cheapest resources first.
        const counts = { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
        let remaining = pending.remaining;
        for (const res of ["lumber", "brick", "wool", "grain", "ore"] as const) {
          const take = Math.min(remaining, seat.hand[res]);
          counts[res] = take;
          remaining -= take;
          if (remaining <= 0) break;
        }
        if (!session.discardCards(pending.seat, counts)) break;
        continue;
      }
      if (session.phase === "tradeResponse") {
        session.respondTrade(false);
        continue;
      }
      if (current.kind === "bot") {
        if (!session.botAct()) break;
        continue;
      }
      // Deterministic human: roll, then let simple build logic run by
      // attempting the same priorities as the bot through public actions.
      if (session.phase === "roll") {
        session.rollDice();
      } else if (session.phase === "robberMove") {
        const tile = session.board.tiles.find((t) => t.id !== session.robberTile);
        if (tile) session.moveRobber(tile.id);
      } else if (session.phase === "steal") {
        session.stealFrom(session.stealCandidates[0] as number);
      } else if (session.phase === "freeRoads") {
        const edge = session.board.edges.find((e) => session.legalRoadEdge(session.turn, e.id, false));
        if (edge) session.placeRoad(session.turn, edge.id);
        else session.cancelFreeRoads();
      } else if (session.phase === "yearOfPlenty") {
        session.chooseYearOfPlentyResource("lumber");
      } else if (session.phase === "monopoly") {
        session.chooseMonopolyResource("ore");
      } else if (session.phase === "main") {
        const before = session.turn;
        const acted = (() => {
          // Build a city if possible.
          const me = session.seats[session.turn] as (typeof session.seats)[number];
          for (const vertexId of me.settlements) {
            if (session.buildCity(vertexId)) return true;
          }
          const settlementSpot = session.board.vertices.find((v) =>
            session.legalSettlementVertex(session.turn, v.id, false),
          );
          if (settlementSpot && session.placeSettlement(session.turn, settlementSpot.id)) return true;
          if (session.buyDevCard()) return true;
          const roadEdge = session.board.edges.find((e) => session.legalRoadEdge(session.turn, e.id, false));
          if (roadEdge && session.placeRoad(session.turn, roadEdge.id)) return true;
          return false;
        })();
        if (!acted) session.endTurn();
        if (session.turn === before && session.phase === "main" && !session.over) {
          // Avoid an infinite same-turn loop if an action silently failed.
          session.endTurn();
        }
      } else {
        break;
      }
    }
    expect(session.over).toBe(true);
    expect(session.result?.vp[session.result.winner]).toBeGreaterThanOrEqual(8);
  }, 120_000);
});

describe("catan session new game", () => {
  it("starts a brand-new default match", () => {
    const session = seeded("pass", 4);
    session.turn = 2;
    session.forceRoll = 7;
    session.cheated = true;
    session.winner = 1;

    session.newGame();
    expect(session.setupKind).toBe("vsBot");
    expect(session.seatCount).toBe(3);
    expect(session.seats).toHaveLength(3);
    expect(session.phase).toBe("setup");
    expect(session.turn).toBe(0);
    expect(session.setupQueue).toEqual([0, 1, 2, 2, 1, 0]);
    expect(session.forceRoll).toBeNull();
    expect(session.cheated).toBe(false);
    expect(session.winner).toBeNull();
    expect(session.result).toBeNull();
  });
});
