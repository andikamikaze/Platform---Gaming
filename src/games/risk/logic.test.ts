import { describe, expect, it } from "vitest";
import {
  CONTINENT_BONUS,
  TERRITORIES,
  baseReinforcements,
  buildCardDeck,
  connectedThroughOwn,
  findSet,
  isValidSet,
  resolveBattle,
  startingArmies,
  territoriesOfContinent,
  territoryById,
  tradeInValue,
} from "./logic";

describe("risk world map", () => {
  it("has the classic 42 territories in 6 continents with the classic bonuses", () => {
    expect(TERRITORIES).toHaveLength(42);
    expect(territoriesOfContinent("north-america")).toHaveLength(9);
    expect(territoriesOfContinent("south-america")).toHaveLength(4);
    expect(territoriesOfContinent("europe")).toHaveLength(7);
    expect(territoriesOfContinent("asia")).toHaveLength(12);
    expect(CONTINENT_BONUS).toMatchObject({ "north-america": 5, "south-america": 2, europe: 5, africa: 3, asia: 7, oceania: 2 });
    expect(startingArmies(3)).toBe(35);
  });

  it("keeps adjacency symmetric including sea links", () => {
    for (const territory of TERRITORIES) {
      for (const neighbour of territory.adjacent) {
        expect(territoryById(neighbour).adjacent, `${territory.id} -> ${neighbour}`).toContain(territory.id);
      }
    }
    expect(territoryById("alaska").adjacent).toContain("kamchatka");
    expect(territoryById("brazil").adjacent).toContain("north-africa");
  });

  it("reinforces by territory count with a floor of 3 plus continents", () => {
    expect(baseReinforcements(["brazil"])).toBe(3);
    const southAmerica = territoriesOfContinent("south-america").map((t) => t.id);
    expect(baseReinforcements(southAmerica)).toBe(3 + 2); // 4 territories -> max(3,1)=3, +2 bonus
    const nine = TERRITORIES.slice(0, 9).map((t) => t.id); // all of North America
    expect(baseReinforcements(nine)).toBe(3 + 5);
  });
});

describe("risk cards", () => {
  it("builds 44 cards (42 territories + 2 wild) and validates sets", () => {
    const deck = buildCardDeck();
    expect(deck).toHaveLength(44);
    const byIcon = deck.filter((c) => c.icon !== "wild");
    const infantry = byIcon.filter((c) => c.icon === "infantry").slice(0, 3);
    const mixed = [
      byIcon.find((c) => c.icon === "infantry") as (typeof deck)[number],
      byIcon.find((c) => c.icon === "cavalry") as (typeof deck)[number],
      byIcon.find((c) => c.icon === "cannon") as (typeof deck)[number],
    ];
    const wild = deck.find((c) => c.icon === "wild") as (typeof deck)[number];
    expect(isValidSet(infantry)).toBe(true);
    expect(isValidSet(mixed)).toBe(true);
    // Two of one icon plus one different (no wild) is NOT a set.
    expect(isValidSet([infantry[0] as (typeof deck)[number], infantry[1] as (typeof deck)[number], mixed[1] as (typeof deck)[number]])).toBe(false);
    expect(isValidSet([wild, mixed[0] as (typeof deck)[number], mixed[0] as (typeof deck)[number]])).toBe(true);
    expect(isValidSet(mixed.slice(0, 2))).toBe(false);
    expect(findSet(deck) !== null).toBe(true);
    expect([1, 2, 3, 4, 5, 6, 7].map(tradeInValue)).toEqual([4, 6, 8, 10, 12, 15, 20]);
  });
});

describe("risk battles", () => {
  it("compares sorted dice with ties to the defender", () => {
    // Attacker 6,4,2 vs defender 5,3: attacker wins both comparisons.
    expect(resolveBattle([2, 6, 4], [5, 3])).toEqual({ attackerLosses: 0, defenderLosses: 2 });
    // Tie loses for the attacker.
    expect(resolveBattle([5], [5])).toEqual({ attackerLosses: 1, defenderLosses: 0 });
    // 6v6 tie (attacker loses) and 1v6 (attacker loses).
    expect(resolveBattle([6, 1], [6, 6])).toEqual({ attackerLosses: 2, defenderLosses: 0 });
  });

  it("fortify connectivity runs only through own territories", () => {
    const owned = new Set(["brazil", "peru", "argentina"]);
    expect(connectedThroughOwn(owned, "brazil", "argentina")).toBe(true);
    expect(connectedThroughOwn(owned, "argentina", "venezuela")).toBe(false);
  });
});
