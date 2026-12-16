import { describe, expect, it } from "vitest";
import {
  COSTS,
  buildDevDeck,
  buildHexBoard,
  canAfford,
  emptyHand,
  longestRoadLength,
  mulberry32,
  pips,
} from "./logic";

describe("catan board generation", () => {
  it("builds a 19-tile island with a token on every non-desert tile", () => {
    const board = buildHexBoard(42);
    expect(board.tiles).toHaveLength(19);
    const deserts = board.tiles.filter((t) => t.terrain === "desert");
    expect(deserts).toHaveLength(1);
    expect(deserts[0]?.number ?? null).toBeNull();
    const numbers = board.tiles
      .map((t) => t.number)
      .filter((n): n is number => n !== null)
      .sort((a, b) => a - b);
    expect(numbers).toEqual([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
    expect(board.harbors).toHaveLength(9);
    expect(board.vertices.length).toBeGreaterThan(40);
    expect(board.edges.length).toBeGreaterThan(50);
  });

  it("is deterministic per seed and never places 6 next to 8", () => {
    const a = buildHexBoard(7);
    const b = buildHexBoard(7);
    expect(a.tiles.map((t) => [t.terrain, t.number])).toEqual(b.tiles.map((t) => [t.terrain, t.number]));
    const byCoord = new Map(a.tiles.map((t) => [`${t.q},${t.r}`, t.number]));
    // Adjacent check via shared vertices: two hot tiles sharing a vertex are neighbours or near.
    for (const tile of a.tiles) {
      if (tile.number !== 6 && tile.number !== 8) continue;
      for (const other of a.tiles) {
        if (other.id === tile.id || (other.number !== 6 && other.number !== 8)) continue;
        const dq = Math.abs(other.q - tile.q);
        const dr = Math.abs(other.r - tile.r);
        const ds = Math.abs(-other.q - other.r - (-tile.q - tile.r));
        const hexDistance = Math.max(dq, dr, ds);
        expect(hexDistance).toBeGreaterThan(1);
      }
    }
    void byCoord;
  });

  it("scores production pips 6-|7-n|", () => {
    expect([2, 5, 6, 8, 11, 12].map(pips)).toEqual([1, 4, 5, 5, 2, 1]);
  });
});

describe("catan cards and costs", () => {
  it("builds the 25-card development deck", () => {
    const deck = buildDevDeck(mulberry32(1));
    expect(deck).toHaveLength(25);
    expect(deck.filter((c) => c === "knight")).toHaveLength(14);
    expect(deck.filter((c) => c === "victory")).toHaveLength(5);
    expect(buildDevDeck(mulberry32(1))).toEqual(deck);
  });

  it("checks build costs against a hand", () => {
    const hand = emptyHand();
    hand.lumber = 1;
    hand.brick = 1;
    expect(canAfford(hand, COSTS.road)).toBe(true);
    expect(canAfford(hand, COSTS.settlement)).toBe(false);
    hand.wool = 1;
    hand.grain = 1;
    expect(canAfford(hand, COSTS.settlement)).toBe(true);
  });

  it("measures longest road and respects opponent settlement blocks", () => {
    const board = buildHexBoard(3);
    // Take a vertex and walk two distinct edges from it.
    const start = board.vertices.find((v) => (board.edgesAtVertex.get(v.id) ?? []).length >= 2) as (typeof board.vertices)[number];
    const incident = (board.edgesAtVertex.get(start.id) ?? []).slice(0, 2);
    const roads = new Map<string, number>(incident.map((id) => [id, 0]));
    expect(longestRoadLength(board, roads, 0, new Map())).toBe(2);
    // Blocking the shared start vertex still allows each single edge (ends
    // there) but not the two-edge trail through it.
    const blocked = new Map<string, number>([[start.id, 1]]);
    expect(longestRoadLength(board, roads, 0, blocked)).toBe(1);
  });
});
