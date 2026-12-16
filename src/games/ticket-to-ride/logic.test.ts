import { describe, expect, it } from "vitest";
import {
  DESTINATION_DECK,
  buildRoutes,
  buildTrainDeck,
  canClaimDouble,
  emptyHand,
  longestPathLength,
  mulberry32,
  planClaim,
  routePoints,
  ticketCompleted,
  type CardColor,
} from "./logic";

function handWith(entries: Partial<Record<CardColor, number>>): Record<CardColor, number> {
  const hand = emptyHand();
  for (const [key, value] of Object.entries(entries)) {
    hand[key as CardColor] = value as number;
  }
  return hand;
}

describe("ticket-to-ride map and deck", () => {
  it("builds the 110-card train deck with a seeded shuffle", () => {
    const deck = buildTrainDeck(mulberry32(3));
    expect(deck).toHaveLength(110);
    expect(deck.filter((c) => c === "loco")).toHaveLength(14);
    expect(deck.filter((c) => c === "red")).toHaveLength(12);
    expect(deck).not.toContain("gray");
    expect(buildTrainDeck(mulberry32(3))).toEqual(deck);
  });

  it("has a connected route network with double tracks linked", () => {
    const routes = buildRoutes();
    expect(routes.length).toBeGreaterThan(80);
    const doubles = routes.filter((r) => r.doubleOf);
    expect(doubles.length).toBeGreaterThan(10);
    for (const route of doubles) {
      const partner = routes.find((r) => r.id === route.doubleOf);
      expect(partner?.from).toBe(route.from);
      expect(partner?.to).toBe(route.to);
    }
    const cities = new Set(routes.flatMap((r) => [r.from, r.to]));
    expect(cities.size).toBe(36);
  });

  it("scores routes 1/2/4/7/10/15", () => {
    expect([1, 2, 3, 4, 5, 6].map(routePoints)).toEqual([1, 2, 4, 7, 10, 15]);
  });

  it("keeps 30 destination tickets between real cities", () => {
    expect(DESTINATION_DECK).toHaveLength(30);
  });
});

describe("ticket-to-ride claiming", () => {
  it("plans colour-first payment with locomotives as substitutes", () => {
    const routes = buildRoutes();
    const red3 = routes.find((r) => r.color === "red" && r.length === 3) as (typeof routes)[number];
    expect(planClaim(handWith({ red: 2, loco: 1 }), red3)).toEqual({
      color: "red",
      colorCards: 2,
      locos: 1,
    });
    expect(planClaim(handWith({ red: 2 }), red3)).toBeNull();
  });

  it("gray routes accept the largest single colour stack", () => {
    const routes = buildRoutes();
    const gray2 = routes.find((r) => r.color === "gray" && r.length === 2) as (typeof routes)[number];
    expect(planClaim(handWith({ blue: 1, green: 2 }), gray2)?.color).toBe("green");
    expect(planClaim(handWith({ loco: 2 }), gray2)).toEqual({ color: null, colorCards: 0, locos: 2 });
  });

  it("blocks the second double track for the same player and in 2-3P games", () => {
    const routes = buildRoutes();
    const second = routes.find((r) => r.doubleOf) as (typeof routes)[number];
    const partnerId = second.doubleOf as string;
    expect(canClaimDouble(second, new Map([[partnerId, 0]]), 0, 4)).toBe(false);
    expect(canClaimDouble(second, new Map([[partnerId, 1]]), 0, 2)).toBe(false);
    expect(canClaimDouble(second, new Map([[partnerId, 1]]), 0, 4)).toBe(true);
  });
});

describe("ticket-to-ride paths", () => {
  it("checks ticket completion through owned routes only", () => {
    const routes = buildRoutes();
    const link = (a: string, b: string) =>
      routes.find((r) => (r.from === a && r.to === b) || (r.from === b && r.to === a)) as (typeof routes)[number];
    const owned = [link("seattle", "portland"), link("portland", "san-francisco")];
    expect(ticketCompleted(owned, "seattle", "san-francisco")).toBe(true);
    expect(ticketCompleted(owned, "seattle", "los-angeles")).toBe(false);
  });

  it("measures the longest continuous trail without reusing routes", () => {
    const routes = buildRoutes();
    const link = (a: string, b: string) =>
      routes.find((r) => (r.from === a && r.to === b) || (r.from === b && r.to === a)) as (typeof routes)[number];
    const owned = [
      link("seattle", "portland"), // 1
      link("portland", "san-francisco"), // 5 (first track)
      link("san-francisco", "los-angeles"), // 3 (first track)
    ];
    expect(longestPathLength(owned)).toBe(9);
  });
});
