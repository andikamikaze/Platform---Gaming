import { describe, expect, it } from "vitest";
import {
  CANDY_COLORS,
  CASTLE_INDEX,
  LANDMARKS,
  buildDeck,
  buildPath,
  cardLabel,
  destinationForCard,
  mulberry32,
  resolveLanding,
} from "./logic";

describe("candy-land path", () => {
  it("builds a 120-space path ending at Candy Castle", () => {
    const path = buildPath();
    expect(path).toHaveLength(120);
    expect(path[CASTLE_INDEX]?.castle).toBe(true);
    for (const color of CANDY_COLORS) {
      expect(path.some((s) => s.color === color)).toBe(true);
    }
  });

  it("marks landmarks, shortcuts and sticky spaces", () => {
    const path = buildPath();
    for (const landmark of LANDMARKS) {
      expect(path[landmark.index]?.picture).toBe(landmark.name);
    }
    expect(path.filter((s) => s.shortcutTo !== undefined)).toHaveLength(3);
    expect(path.filter((s) => s.sticky)).toHaveLength(3);
  });
});

describe("candy-land deck and movement", () => {
  it("builds a shuffled 52-card deck with seeded order", () => {
    const deck = buildDeck(mulberry32(42));
    expect(deck).toHaveLength(52);
    expect(deck.filter((c) => c.type === "single")).toHaveLength(30);
    expect(deck.filter((c) => c.type === "double")).toHaveLength(12);
    expect(deck.filter((c) => c.type === "picture")).toHaveLength(10);
    expect(buildDeck(mulberry32(42))).toEqual(deck);
  });

  it("moves to the next matching colour, or the second for doubles", () => {
    const path = buildPath();
    const first = path.findIndex((s) => s.color === "red");
    expect(destinationForCard(path, 0, { type: "single", color: "red" })).toBeGreaterThan(first);
    const single = destinationForCard(path, 0, { type: "single", color: "red" });
    const double = destinationForCard(path, 0, { type: "double", color: "red" });
    expect(double).toBeGreaterThan(single);
    expect(path[single]?.color).toBe("red");
    expect(path[double]?.color).toBe("red");
  });

  it("picture cards jump to their landmark in either direction", () => {
    const path = buildPath();
    expect(destinationForCard(path, 0, { type: "picture", landmark: "Gumdrop Mountains" })).toBe(34);
    expect(destinationForCard(path, 90, { type: "picture", landmark: "Peppermint Forest" })).toBe(14);
  });

  it("sends the token to the castle when no colour space remains ahead", () => {
    const path = buildPath();
    expect(destinationForCard(path, CASTLE_INDEX - 1, { type: "single", color: "green" })).toBe(CASTLE_INDEX);
  });

  it("applies shortcuts and sticky landings exactly once", () => {
    const path = buildPath();
    const shortcut = path.find((s) => s.shortcutTo !== undefined) as (typeof path)[number];
    const landed = resolveLanding(path, shortcut.index);
    expect(landed.shortcutTo).toBe(shortcut.shortcutTo);
    expect(landed.pos).toBe(shortcut.shortcutTo);
    const sticky = path.find((s) => s.sticky) as (typeof path)[number];
    expect(resolveLanding(path, sticky.index).sticky).toBe(true);
    expect(resolveLanding(path, CASTLE_INDEX).pos).toBe(CASTLE_INDEX);
  });

  it("labels cards for big-print display", () => {
    expect(cardLabel({ type: "single", color: "red" })).toBe("Red");
    expect(cardLabel({ type: "double", color: "blue" })).toBe("Double Blue");
    expect(cardLabel({ type: "picture", landmark: "Ice Cream Peaks" })).toBe("Ice Cream Peaks");
  });
});
