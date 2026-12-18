// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MAX_TIER } from "./logic";
import { loadTankChoice, saveTankChoice } from "./loadout";

describe("tank-battle loadout", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to the scout", () => {
    expect(loadTankChoice()).toBe(0);
  });

  it("persists and clamps the chosen tier", () => {
    expect(saveTankChoice(3)).toBe(3);
    expect(loadTankChoice()).toBe(3);
    expect(saveTankChoice(99)).toBe(MAX_TIER);
    expect(loadTankChoice()).toBe(MAX_TIER);
    expect(saveTankChoice(-5)).toBe(0);
    expect(loadTankChoice()).toBe(0);
  });

  it("ignores corrupt saved values", () => {
    localStorage.setItem("gamespace.v2.tank-battle.loadout", "not-a-number");
    expect(loadTankChoice()).toBe(0);
  });
});
