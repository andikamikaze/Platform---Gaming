import { describe, expect, it } from "vitest";
import {
  DECK_SIZE,
  FEATURE_COUNT,
  cardLabel,
  feature,
  findSets,
  hasSet,
  isSet,
  mulberry32,
  playout,
  shuffledDeck,
  solveSeed,
  thirdCard,
} from "./logic";

describe("triple card rules", () => {
  it("encodes all 81 unique cards from four base-3 features", () => {
    const seen = new Set<string>();
    for (let card = 0; card < DECK_SIZE; card += 1) {
      const key: number[] = [];
      for (let f = 0; f < FEATURE_COUNT; f += 1) {
        const value = feature(card, f);
        expect(value, `card ${card} feature ${f}`).toBeGreaterThanOrEqual(0);
        expect(value, `card ${card} feature ${f}`).toBeLessThan(3);
        key.push(value);
      }
      seen.add(key.join(""));
    }
    expect(seen.size).toBe(DECK_SIZE);
  });

  it("completes any pair with the unique third card", () => {
    for (let a = 0; a < DECK_SIZE; a += 7) {
      for (let b = 0; b < DECK_SIZE; b += 11) {
        const c = thirdCard(a, b);
        expect(isSet(a, b, c), `${a}+${b}`).toBe(true);
        expect(thirdCard(b, a)).toBe(c);
        expect(thirdCard(a, c)).toBe(b);
      }
    }
  });

  it("accepts all-same or all-different features only", () => {
    expect(isSet(0, 1, 2)).toBe(true);
    expect(isSet(0, 0, 0)).toBe(true);
    expect(isSet(0, 1, 3)).toBe(false);
    expect(isSet(0, 1, 1)).toBe(false);
  });

  it("shuffles deterministically and keeps all 81 cards", () => {
    const first = shuffledDeck(1001);
    expect(first).toEqual(shuffledDeck(1001));
    expect(first).not.toEqual(shuffledDeck(1002));
    expect(new Set(first).size).toBe(DECK_SIZE);
    expect([...first].sort((a, b) => a - b)).toEqual(Array.from({ length: DECK_SIZE }, (_, i) => i));
  });

  it("replays the legacy mulberry32 stream", () => {
    const rand = mulberry32(42);
    const values = [rand(), rand(), rand()];
    const again = mulberry32(42);
    expect(values).toEqual([again(), again(), again()]);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it("finds every set on the table by index", () => {
    expect(findSets([0, 1, 2])).toEqual([[0, 1, 2]]);
    expect(findSets([0, 1, 3])).toEqual([]);

    const table = [0, 1, 2, 40, 41];
    const sets = findSets(table);
    expect(sets.length).toBeGreaterThan(0);
    for (const [i, j, k] of sets) {
      const a = table[i];
      const b = table[j];
      const c = table[k];
      if (a === undefined || b === undefined || c === undefined) throw new Error("bad triple");
      expect(isSet(a, b, c)).toBe(true);
    }
  });

  it("detects whether a set is visible", () => {
    expect(hasSet([0, 1, 2])).toBe(true);
    expect(hasSet([0, 1, 3])).toBe(false);
  });

  it("solves legacy deals with the seeded playout", () => {
    expect(solveSeed(1001, 12, 3)).toBeGreaterThanOrEqual(3);
    expect(solveSeed(1001, 12, 3)).toBe(solveSeed(1001, 12, 3));
    const cleared = playout(shuffledDeck(1001), 12, 3, mulberry32(7), true);
    expect(cleared).toBeGreaterThanOrEqual(0);
    expect(cleared).toBeLessThanOrEqual(3);
  });

  it("labels cards for accessibility", () => {
    expect(cardLabel(0)).toBe("1 solid red diamond");
    expect(cardLabel(1)).toBe("1 striped red diamond");
    expect(cardLabel(80)).toBe("3 outline purple squiggles");
  });
});
