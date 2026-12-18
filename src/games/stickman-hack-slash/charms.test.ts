// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CHARM_NOTCHES, charmMods, loadCharms, notchesUsed, saveCharms, toggleCharm } from "./charms";
import { crestDef, crestMods, loadCrest, saveCrest } from "./crests";

describe("stickman-hack-slash charms", () => {
  beforeEach(() => localStorage.clear());

  it("persists the loadout", () => {
    expect(loadCharms()).toEqual([]);
    saveCharms(["mask", "blade"]);
    expect(loadCharms()).toEqual(["mask", "blade"]);
  });

  it("toggles charms within the notch budget", () => {
    expect(toggleCharm([], "mask")).toEqual(["mask"]);
    expect(notchesUsed(["mask"])).toBe(2);
    // mask (2) + blade (1) is exactly the 3-notch budget.
    expect(toggleCharm(["mask"], "blade")).toEqual(["mask", "blade"]);
    // No room for another one.
    expect(toggleCharm(["mask", "blade"], "soul")).toEqual(["mask", "blade"]);
    expect(toggleCharm(["mask", "blade"], "blade")).toEqual(["mask"]);
    expect(CHARM_NOTCHES).toBe(3);
  });

  it("drops unaffordable charms when loading", () => {
    localStorage.setItem("gamespace.v2.stickman-hack-slash.charms", JSON.stringify(["wing", "mask"]));
    expect(loadCharms()).toEqual(["wing"]);
  });

  it("resolves equipped charms into sim modifiers", () => {
    const mods = charmMods(["mask", "guard"]);
    expect(mods.maxHp).toBe(25);
    expect(mods.damageTakenMul).toBeCloseTo(0.8);
    const plain = charmMods([]);
    expect(plain.dmgMul).toBe(1);
    expect(plain.airJumps).toBe(0);
  });
});

describe("stickman-hack-slash crests", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to Hunter and persists the choice", () => {
    expect(loadCrest()).toBe("hunter");
    saveCrest("reaper");
    expect(loadCrest()).toBe("reaper");
    expect(crestDef("reaper").mods.dmgMul).toBeGreaterThan(1);
    expect(crestMods("wanderer").cdMul).toBeLessThan(1);
  });
});
