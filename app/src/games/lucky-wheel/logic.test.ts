import { describe, expect, it } from "vitest";
import {
  COLLECT_KEYS,
  LuckyWheelEngine,
  SEGMENT_COUNT,
  SEGMENT_DEGREES,
  SEGMENTS,
  SCRIPTED_MYSTERY_PAY,
  collectionComplete,
  generateLevelData,
  isTargetMet,
  makeRng,
  mysteryDelta,
  nextWheelRotation,
  simulateLevel,
  spinIndex,
  targetText,
  type LuckyWheelLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

function testLevel(overrides: Partial<LuckyWheelLevel>): LuckyWheelLevel {
  return {
    num: 1,
    endless: false,
    name: "Test",
    modal: 100,
    spinCost: 10,
    maxSpins: 10,
    target: { type: "balance", value: 120 },
    seed: 1,
    script: [4, 0, 1, 2, 3, 7],
    ...overrides,
  };
}

describe("lucky-wheel wheel", () => {
  it("keeps the eight legacy wedges", () => {
    expect(SEGMENTS).toHaveLength(SEGMENT_COUNT);
    expect(SEGMENT_COUNT).toBe(8);
    expect(SEGMENTS.map((segment) => segment.weight)).toEqual([2, 2, 2, 2, 3, 1, 1, 3]);
    expect(SEGMENTS[6]?.icon).toBe("jackpot");
    expect(SEGMENTS[7]?.icon).toBe("mystery");
    expect(COLLECT_KEYS).toHaveLength(6);
  });

  it("is deterministic thanks to the seeded mulberry32 rng", () => {
    const a = makeRng(1234);
    const b = makeRng(1234);
    const first = Array.from({ length: 12 }, () => a());
    const second = Array.from({ length: 12 }, () => b());
    expect(first).toEqual(second);

    const wheelA = makeRng(99);
    const wheelB = makeRng(99);
    expect(Array.from({ length: 8 }, () => spinIndex(wheelA))).toEqual(
      Array.from({ length: 8 }, () => spinIndex(wheelB)),
    );
  });

  it("lands the chosen wedge under the top pointer", () => {
    for (const wedge of [0, 1, 2, 3, 4, 5, 6, 7]) {
      for (const current of [0, 777, 1440]) {
        const rotation = nextWheelRotation(wedge, current);
        expect(rotation).toBeGreaterThan(current);
        const normalized = ((rotation % 360) + 360) % 360;
        const landed = Math.round((((360 - normalized) % 360) / SEGMENT_DEGREES)) % SEGMENT_COUNT;
        expect(landed, `wedge ${wedge} from ${current}`).toBe(wedge);
      }
    }
  });

  it("keeps the weighted mystery table", () => {
    const rng = makeRng(7);
    const deltas = new Set(Array.from({ length: 200 }, () => mysteryDelta(rng)));
    for (const delta of deltas) expect([-20, -10, 5, 15, 30]).toContain(delta);
  });
});

describe("lucky-wheel targets", () => {
  const state = { coins: 130, collected: ["star", "candy"] as const, hitJackpot: false };

  it("checks every legacy target type", () => {
    expect(isTargetMet({ type: "balance", value: 130 }, { ...state, collected: [] })).toBe(true);
    expect(isTargetMet({ type: "balance", value: 131 }, { ...state, collected: [] })).toBe(false);
    expect(isTargetMet({ type: "collect", count: 2 }, state)).toBe(true);
    expect(isTargetMet({ type: "collect", count: 3 }, state)).toBe(false);
    expect(isTargetMet({ type: "all" }, state)).toBe(false);
    expect(isTargetMet({ type: "all" }, { ...state, collected: COLLECT_KEYS })).toBe(true);
    expect(isTargetMet({ type: "jackpot" }, state)).toBe(false);
    expect(isTargetMet({ type: "jackpot" }, { ...state, hitJackpot: true })).toBe(true);
    expect(isTargetMet(null, state)).toBe(false);
    expect(collectionComplete(COLLECT_KEYS)).toBe(true);
  });

  it("describes targets for the HUD and help", () => {
    expect(targetText({ type: "balance", value: 140 })).toContain("140");
    expect(targetText({ type: "collect", count: 3 })).toContain("3");
    expect(targetText({ type: "all" })).toContain("6");
    expect(targetText({ type: "jackpot" })).toContain("Jackpot");
    expect(targetText(undefined)).toBe("Reach the goal");
  });
});

describe("lucky-wheel engine", () => {
  it("pays a spin from the scripted wedge", () => {
    const engine = new LuckyWheelEngine(levelConfig(1));
    expect(engine.canSpin).toBe(true);
    const start = engine.startSpin();
    expect(start?.idx).toBe(4);
    expect(engine.player.coins).toBe(110);
    expect(engine.player.spins).toBe(9);
    expect(engine.canSpin).toBe(false);

    const result = engine.resolveSpin();
    expect(result?.kind).toBe("continue");
    expect(engine.player.coins).toBe(130);
    expect(engine.player.collected).toEqual(["coin"]);
    expect(engine.last).toMatchObject({ idx: 4, pay: 20, isNew: true, label: "Coin x2" });
    expect(engine.canSpin).toBe(true);
  });

  it("pays the deterministic scripted mystery bonus", () => {
    const engine = new LuckyWheelEngine(
      testLevel({ modal: 100, spinCost: 10, maxSpins: 1, target: { type: "balance", value: 105 }, script: [7] }),
    );
    engine.startSpin();
    const result = engine.resolveSpin();
    expect(result?.kind).toBe("win");
    expect(engine.player.coins).toBe(100 - 10 + SCRIPTED_MYSTERY_PAY);
    expect(engine.won).toBe(true);
    expect(engine.phase).toBe("over");
  });

  it("applies the legacy cheats and blocks them mid-spin", () => {
    const engine = new LuckyWheelEngine(levelConfig(5));
    expect(engine.cheat("coins")).toBe("applied");
    expect(engine.player.coins).toBe(levelConfig(5).modal + 100);
    expect(engine.cheat("spins")).toBe("applied");
    expect(engine.player.spins).toBe(levelConfig(5).maxSpins + 5);
    expect(engine.cheat("grant")).toBe("applied");
    expect(engine.player.collected).toHaveLength(1);

    engine.startSpin();
    expect(engine.cheat("coins")).toBe("blocked");
    engine.resolveSpin();

    expect(engine.cheat("jackpot")).toBe("applied");
    expect(engine.player.forced).toBe(6);
    expect(engine.startSpin()?.idx).toBe(6);
  });

  it("ends the level when a cheat completes the target", () => {
    const engine = new LuckyWheelEngine(
      testLevel({ target: { type: "collect", count: 2 }, script: [0, 1] }),
    );
    expect(engine.cheat("grant")).toBe("applied");
    expect(engine.cheat("grant")).toBe("ended");
    expect(engine.won).toBe(true);
    expect(engine.phase).toBe("over");
  });

  it("hints at the next scripted wedge or the missing goal", () => {
    const engine = new LuckyWheelEngine(levelConfig(1));
    expect(engine.hint()).toContain("x2");
    engine.startSpin();
    expect(engine.hint()).toContain("spinning");
    engine.resolveSpin();
    const collectLevel = new LuckyWheelEngine(
      testLevel({ target: { type: "collect", count: 3 }, script: [] , maxSpins: 5 }),
    );
    collectLevel.cheat("grant");
    expect(collectLevel.hint()).toContain("missing");
  });
});

describe("lucky-wheel simulation and generator", () => {
  it("solves every legacy level with its script", () => {
    for (const level of luckyWheelCampaignLevels()) {
      const simulation = simulateLevel(level);
      expect(simulation.met, level.name).toBe(true);
      expect(simulation.spins, level.name).toBeLessThanOrEqual(level.maxSpins);
    }
  });

  it("generates deterministic, solvable endless levels", () => {
    for (let index = CAMPAIGN_LEVELS + 1; index <= CAMPAIGN_LEVELS + 900; index += 1) {
      const first = generateLevelData(index);
      const second = generateLevelData(index);
      expect(first).toEqual(second);
      expect(first.script).toHaveLength(first.maxSpins);
      expect(first.script.every((wedge) => wedge >= 0 && wedge < SEGMENT_COUNT)).toBe(true);
      expect(simulateLevel(first).met, `endless ${index}`).toBe(true);
    }
    for (const index of [2000, 5000, 20000]) {
      expect(simulateLevel(generateLevelData(index)).met, `deep endless ${index}`).toBe(true);
    }
  });

  it("keeps level 101+ deterministic through the campaign envelope", () => {
    const level = levelConfig(CAMPAIGN_LEVELS + 1);
    expect(level.num).toBe(CAMPAIGN_LEVELS + 1);
    expect(level.endless).toBe(true);
    expect(level).toEqual(levelConfig(CAMPAIGN_LEVELS + 1));
  });
});

function luckyWheelCampaignLevels(): LuckyWheelLevel[] {
  return Array.from({ length: CAMPAIGN_LEVELS }, (_, index) => levelConfig(index + 1));
}
