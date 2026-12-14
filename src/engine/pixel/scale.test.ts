import { describe, expect, it } from "vitest";
import { integerScale } from "./scale";

describe("integerScale", () => {
  it("floors whole scales so pixels stay square", () => {
    expect(integerScale(2.36)).toBe(2);
    expect(integerScale(3)).toBe(3);
  });

  it("keeps fractions below 1x for small screens", () => {
    expect(integerScale(0.72)).toBe(0.72);
  });

  it("rejects useless factors", () => {
    expect(integerScale(0)).toBe(0);
    expect(integerScale(-2)).toBe(0);
    expect(integerScale(Number.NaN)).toBe(0);
  });
});
