import { describe, expect, it } from "vitest";
import {
  CROPS,
  WORLD_H,
  WORLD_W,
  advanceCrop,
  applyCheat,
  cropStage,
  doUse,
  generateEndlessLevel,
  generateWorld,
  makeFarmState,
  mulberry32,
  simStep,
  tileAt,
  validateFarmLevel,
  type FarmPlot,
} from "./logic";
import { levelConfig } from "./levels";

describe("farming-mini world", () => {
  it("seeded RNG is deterministic", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("generated worlds are connected, repeatable and contain pond, bin and house", () => {
    const first = generateWorld(2654435761);
    const second = generateWorld(2654435761);
    expect(first).toEqual(second);
    expect(first.tiles).toHaveLength(WORLD_W * WORLD_H);
    expect(first.tiles).toContain("W");
    expect(first.tiles).toContain("B");
    expect(first.tiles).toContain("H");
  });

  it("a level inside the ceiling passes validation, an absurd one does not", () => {
    const level = levelConfig(1);
    expect(validateFarmLevel(level)).toEqual([]);
    expect(validateFarmLevel({ ...level, target: 0 })).not.toEqual([]);
    expect(validateFarmLevel({ ...level, seasonMs: 1000 })).not.toEqual([]);
    expect(validateFarmLevel({ ...level, startMoney: 1 })).not.toEqual([]);
  });
});

describe("crop lifecycle", () => {
  it("grows only while wet and ripens", () => {
    const dry: FarmPlot = { crop: "carrot", st: "planted", water: 500, growth: 0, dry: 0 };
    const afterDry = advanceCrop(dry, 600);
    expect(afterDry?.st).toBe("planted");
    expect(afterDry?.water).toBe(0);
    expect(afterDry?.growth).toBe(0);

    const wet: FarmPlot = { crop: "carrot", st: "planted", water: 12000, growth: 0, dry: 0 };
    const ripe = advanceCrop(wet, CROPS.carrot.growMs);
    expect(ripe?.st).toBe("ripe");
    expect(ripe?.growth).toBe(CROPS.carrot.growMs);
    expect(cropStage(ripe)).toBe(3);
  });

  it("withers after staying dry for the grace period", () => {
    let plot: FarmPlot = { crop: "carrot", st: "planted", water: 100, growth: 1000, dry: 0 };
    plot = advanceCrop(plot, 100) ?? plot;
    expect(plot.water).toBe(0);
    plot = advanceCrop(plot, 4000) ?? plot;
    expect(plot.st).toBe("withered");
    expect(cropStage(plot)).toBe(-1);
  });

  it("keeps ripe crops ripe", () => {
    const ripe: FarmPlot = { crop: "tomato", st: "ripe", water: 0, growth: CROPS.tomato.growMs, dry: 0 };
    expect(advanceCrop(ripe, 5000)).toBe(ripe);
  });
});

describe("farm actions", () => {
  it("tills, plants, waters, ripens, harvests and sells at the bin", () => {
    const state = makeFarmState(levelConfig(1), "Tester");
    const index = state.tiles.indexOf("G");
    expect(index).toBeGreaterThanOrEqual(0);
    const tx = index % WORLD_W;
    const ty = Math.floor(index / WORLD_W);
    state.player.x = tx + 0.5;
    state.player.y = ty + 0.5;

    const tilled = doUse(state, "hoe", "carrot", tx, ty);
    expect(tilled.ok).toBe(true);
    expect(tileAt(state, tx, ty)).toBe("S");

    const planted = doUse(state, "seed", "carrot", tx, ty);
    expect(planted.ok).toBe(true);
    const plot = state.plots[ty * WORLD_W + tx];
    expect(plot?.st).toBe("planted");
    expect(state.player.money).toBe(levelConfig(1).startMoney - CROPS.carrot.cost);

    const watered = doUse(state, "can", "carrot", tx, ty);
    expect(watered.ok).toBe(true);
    expect(state.player.can).toBe(levelConfig(1).canMax - 1);

    if (plot) {
      plot.growth = CROPS.carrot.growMs - 1;
      plot.water = CROPS.carrot.waterMs;
    }
    simStep(state, 100, { x: 0, y: 0 });
    expect(state.plots[ty * WORLD_W + tx]?.st).toBe("ripe");

    const harvested = doUse(state, "hand", "carrot", tx, ty);
    expect(harvested.ok).toBe(true);
    expect(state.player.inv.carrot).toBe(1);
    expect(state.plots[ty * WORLD_W + tx]).toBeUndefined();

    state.player.x = state.bin[0] + 0.5;
    state.player.y = state.bin[1] + 0.5;
    const before = state.player.money;
    const sold = doUse(state, "hand", "carrot", state.bin[0], state.bin[1]);
    expect(sold.ok).toBe(true);
    expect(sold.sold).toBe(CROPS.carrot.sell);
    expect(state.player.money).toBe(before + CROPS.carrot.sell);
    expect(state.player.inv.carrot).toBe(0);
  });

  it("refuses actions out of reach", () => {
    const state = makeFarmState(levelConfig(1), "Tester");
    const result = doUse(state, "hoe", "carrot", 0, 0);
    expect(result.ok).toBe(false);
  });

  it("wins when the coin target is reached", () => {
    const state = makeFarmState(levelConfig(1), "Tester");
    state.player.money = state.target - 1;
    state.player.inv.carrot = 1;
    state.player.x = state.bin[0] + 0.5;
    state.player.y = state.bin[1] + 0.5;
    doUse(state, "hand", "carrot", state.bin[0], state.bin[1]);
    expect(state.phase).toBe("over");
    expect(state.result?.win).toBe(true);
    expect(state.result?.reason).toBe("target");
  });

  it("ends the season when the timer runs out", () => {
    const state = makeFarmState(levelConfig(2), "Tester");
    simStep(state, state.seasonMs, { x: 0, y: 0 });
    expect(state.remain).toBe(0);
    expect(state.phase).toBe("over");
    expect(state.result?.win).toBe(false);
    expect(state.result?.reason).toBe("season");
  });
});

describe("farm cheats and events", () => {
  it("applies one-shot and toggle cheats", () => {
    const state = makeFarmState(levelConfig(1), "Tester");
    const money = state.player.money;
    applyCheat(state, "coins");
    expect(state.player.money).toBe(money + 100);
    applyCheat(state, "water");
    expect(state.cheats.water).toBe(true);
    expect(state.player.can).toBe(state.canMax);
    applyCheat(state, "speed");
    expect(state.cheats.speed).toBe(true);
    applyCheat(state, "freeze");
    expect(state.cheats.freeze).toBe(true);
    expect(state.cheated).toBe(true);
  });

  it("fires rain, gift, market and drought events once", () => {
    const state = makeFarmState(levelConfig(1), "Tester");
    state.events = [
      { at: 100, type: "rain", amount: 0, duration: 0, fired: false },
      { at: 100, type: "gift", amount: 15, duration: 0, fired: false },
      { at: 100, type: "market", amount: 20, duration: 0, fired: false },
      { at: 100, type: "drought", amount: 3000, duration: 0, fired: false },
    ];
    state.player.can = 0;
    const money = state.player.money;
    const messages = simStep(state, 100, { x: 0, y: 0 });
    expect(messages).toHaveLength(4);
    expect(state.player.can).toBe(state.canMax);
    expect(state.player.money).toBe(money + 15);
    expect(state.marketBonus).toBe(20);
    const again = simStep(state, 100, { x: 0, y: 0 });
    expect(again).toHaveLength(0);
  });
});

describe("endless levels", () => {
  it("generates the same level for the same index", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.id).toBe(101);
    expect(first.target).toBeGreaterThan(0);
    expect(first.events.length).toBeGreaterThanOrEqual(1);
  });

  it("differs between indexes and clamps below 101", () => {
    expect(generateEndlessLevel(120).seed).not.toBe(generateEndlessLevel(121).seed);
    expect(generateEndlessLevel(1).id).toBe(101);
  });
});
