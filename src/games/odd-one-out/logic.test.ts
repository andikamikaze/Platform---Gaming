import { describe, expect, it } from "vitest";
import {
  ATTRS,
  BASES,
  type OddAttr,
  type OddItem,
  type OddRound,
  attrLabel,
  buildRound,
  colsFor,
  isSolvable,
  makeRound,
  mulberry32,
  promptFor,
  shapeSvg,
  shapeTextureKey,
} from "./logic";

function baseItem(): OddItem {
  return { shape: "fish", color: "#f97316", size: 1, flip: false, rot: 0, detail: 0 };
}

function round(attr: OddAttr, odd: Partial<OddItem> = {}, count = 4): OddRound {
  const base = baseItem();
  const items = Array.from({ length: count }, () => ({ ...base }));
  const target = items[1];
  if (target) items[1] = { ...target, ...odd };
  return { base: "fish", attr, items, oddIdx: 1 };
}

describe("odd one out rules", () => {
  it("produces the same seeded sequence every time", () => {
    const first = mulberry32(1234);
    const second = mulberry32(1234);
    const values = Array.from({ length: 8 }, () => first());
    expect(values).toEqual(Array.from({ length: 8 }, () => second()));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it("builds identical rounds for identical seeds", () => {
    for (const attr of ATTRS) {
      expect(buildRound(777, attr)).toEqual(buildRound(777, attr));
    }
  });

  it("generates a solvable round for every attribute and seed", () => {
    for (const attr of ATTRS) {
      for (let seed = 1; seed <= 40; seed += 1) {
        const generated = makeRound(seed * 7919, attr);
        expect(isSolvable(generated), `${attr} seed ${seed}`).toBe(true);
        expect(generated.items).toHaveLength(6);
        expect(generated.attr).toBe(attr);
        const odd = generated.items[generated.oddIdx];
        const others = generated.items.filter((_, index) => index !== generated.oddIdx);
        const reference = others[0];
        if (!odd || !reference) throw new Error("round is missing pictures");
        for (const other of others) expect(other).toEqual(reference);
        expect(odd).not.toEqual(reference);
      }
    }
  });

  it("clamps tiny boards to four pictures and treats 0 as the default", () => {
    expect(makeRound(5, "color", 1).items).toHaveLength(4);
    expect(makeRound(5, "color", 3).items).toHaveLength(4);
    expect(makeRound(5, "color", 0).items).toHaveLength(6);
  });

  it("accepts a round whose odd picture differs in exactly one attribute", () => {
    expect(isSolvable(round("color", { color: "#22c55e" }))).toBe(true);
    expect(isSolvable(round("size", { size: 0.6 }))).toBe(true);
    expect(isSolvable(round("flip", { flip: true }))).toBe(true);
    expect(isSolvable(round("shape", { shape: "star" }))).toBe(true);
    expect(isSolvable(round("tilt", { rot: 30 }))).toBe(true);
    expect(isSolvable(round("detail", { detail: 1 }))).toBe(true);
  });

  it("rejects rounds with no visible difference", () => {
    expect(isSolvable(round("color"))).toBe(false);
    expect(isSolvable(round("size"))).toBe(false);
  });

  it("rejects rounds with a second difference", () => {
    expect(isSolvable(round("color", { color: "#22c55e", size: 0.5 }))).toBe(false);
    expect(isSolvable(round("flip", { flip: true, rot: 30 }))).toBe(false);
  });

  it("rejects a bigger odd picture and a barely tilted one", () => {
    expect(isSolvable(round("size", { size: 1.2 }))).toBe(false);
    expect(isSolvable(round("tilt", { rot: 10 }))).toBe(false);
    expect(isSolvable(round("tilt", { rot: -15 }))).toBe(true);
  });

  it("rejects broken odd indexes and short rounds", () => {
    expect(isSolvable({ ...round("color", { color: "#22c55e" }), oddIdx: 9 })).toBe(false);
    expect(isSolvable(round("color", { color: "#22c55e" }, 3))).toBe(false);
    expect(isSolvable(null)).toBe(false);
  });

  it("lays out two columns for four pictures and three for six", () => {
    expect(colsFor(4)).toBe(2);
    expect(colsFor(6)).toBe(3);
  });

  it("describes every attribute", () => {
    for (const attr of ATTRS) {
      expect(promptFor(attr).length).toBeGreaterThan(5);
      expect(attrLabel(attr).length).toBeGreaterThan(2);
    }
    expect(attrLabel("flip")).toBe("Mirror");
    expect(attrLabel("tilt")).toBe("Tilt");
  });

  it("draws every base shape with its color and a distinct detail variant", () => {
    for (const shape of BASES) {
      const plain = shapeSvg({ ...baseItem(), shape, detail: 0 });
      const stripped = shapeSvg({ ...baseItem(), shape, detail: 1 });
      expect(plain).toContain("#f97316");
      expect(stripped).toContain("#f97316");
      expect(plain.length).toBeGreaterThan(10);
      expect(stripped).not.toBe(plain);
      expect(shapeTextureKey({ ...baseItem(), shape, detail: 0 })).not.toBe(
        shapeTextureKey({ ...baseItem(), shape, detail: 1 }),
      );
    }
  });
});
