import { describe, expect, it } from "vitest";
import {
  Battle,
  GRID_SIZE,
  MAX_TIER,
  TROOP_KEYS,
  armyPower,
  canMerge,
  comboMultiplier,
  createSeededRandom,
  emptyGrid,
  findGridHint,
  maxArmy,
  mergeCards,
  simulateBattle,
  troopPower,
  type EnemyWave,
  type TroopCard,
} from "./logic";
import { levelConfig } from "./levels";

const grunt: EnemyWave = { kind: "grunt", count: 3, hp: 100, atk: 10, spd: 1, range: 1, name: "Raider" };

describe("clash quest merge rules", () => {
  it("merges only identical troops below max tier", () => {
    const one: TroopCard = { type: "barbarian", tier: 1 };
    const two: TroopCard = { type: "barbarian", tier: 1 };
    expect(canMerge(one, two)).toBe(true);
    expect(canMerge(one, { type: "archer", tier: 1 })).toBe(false);
    expect(canMerge(one, { type: "barbarian", tier: 2 })).toBe(false);
    expect(canMerge({ type: "giant", tier: MAX_TIER }, { type: "giant", tier: MAX_TIER })).toBe(false);
    expect(canMerge(null, two)).toBe(false);
  });

  it("creates the next tier", () => {
    expect(mergeCards({ type: "wizard", tier: 1 }, { type: "wizard", tier: 1 })).toEqual({
      type: "wizard",
      tier: 2,
    });
    expect(mergeCards({ type: "wizard", tier: 3 }, { type: "wizard", tier: 3 })).toEqual({
      type: "wizard",
      tier: 4,
    });
  });

  it("doubles troop power per tier and sums the army", () => {
    expect(troopPower("barbarian", 2)).toBe(troopPower("barbarian", 1) * 2);
    const grid = emptyGrid();
    grid[0] = { type: "barbarian", tier: 1 };
    grid[1] = { type: "archer", tier: 2 };
    expect(armyPower(grid)).toBe(
      troopPower("barbarian", 1) + troopPower("archer", 2),
    );
  });

  it("caps the combo multiplier at x2", () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(1)).toBeCloseTo(1.2);
    expect(comboMultiplier(5)).toBe(2);
    expect(comboMultiplier(99)).toBe(2);
  });

  it("suggests a merge, then recruit, then battle", () => {
    const grid = emptyGrid();
    expect(findGridHint(grid).kind).toBe("recruit");
    grid[0] = { type: "archer", tier: 1 };
    grid[7] = { type: "archer", tier: 1 };
    expect(findGridHint(grid)).toEqual({ kind: "merge", from: 0, to: 7 });
    for (let index = 0; index < GRID_SIZE; index += 1) {
      grid[index] = { type: TROOP_KEYS[index % TROOP_KEYS.length] ?? "barbarian", tier: MAX_TIER };
    }
    expect(findGridHint(grid).kind).toBe("battle");
  });
});

describe("clash quest battle simulation", () => {
  it("is deterministic for the same army and waves", () => {
    const cards: TroopCard[] = [
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 2 },
    ];
    const first = simulateBattle(cards, [grunt], 1.4, 60);
    const second = simulateBattle(cards, [grunt], 1.4, 60);
    expect(first).toEqual(second);
  });

  it("lets the maxed army clear the first campaign level", () => {
    const level = levelConfig(1);
    expect(simulateBattle(maxArmy(), level.waves, 1, level.timeLimit).win).toBe(true);
  });

  it("loses when the army is wiped out", () => {
    const boss: EnemyWave = { kind: "boss", count: 1, hp: 100_000, atk: 10_000, spd: 1, range: 1, name: "Boss" };
    const outcome = simulateBattle([{ type: "barbarian", tier: 1 }], [boss], 1, 30);
    expect(outcome.win).toBe(false);
    expect(outcome.playerLeft).toBe(0);
  });

  it("splash damage hits a second target", () => {
    const battle = new Battle(
      [{ type: "wizard", tier: 4 }],
      [
        { kind: "grunt", count: 2, hp: 1000, atk: 1, spd: 1, range: 1, name: "A" },
      ],
      1,
      30,
    );
    battle.step();
    const [first, second] = battle.enemy;
    expect(first?.hp).toBeLessThan(first?.maxHp ?? 0);
    expect(second?.hp).toBeLessThan(second?.maxHp ?? 0);
  });

  it("builds a full tier-4 army", () => {
    const army = maxArmy();
    expect(army).toHaveLength(GRID_SIZE);
    expect(army.every((card) => card.tier === MAX_TIER)).toBe(true);
  });
});

describe("clash quest seeded random", () => {
  it("repeats the same sequence for the same seed", () => {
    const first = createSeededRandom(1234);
    const second = createSeededRandom(1234);
    const a = [first(), first(), first()];
    const b = [second(), second(), second()];
    expect(a).toEqual(b);
    expect(new Set(a).size).toBeGreaterThan(1);
  });
});
