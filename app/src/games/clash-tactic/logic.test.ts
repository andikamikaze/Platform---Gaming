import { describe, expect, it } from "vitest";
import {
  COLS,
  MAX_UNIT_LEVEL,
  ROWS,
  TRAITS,
  TRAIT_IDS,
  UNITS,
  UNIT_IDS,
  addUnitToBoard,
  applyMerges,
  countBoardUnits,
  createPlayer,
  damageForLoss,
  effectiveStats,
  findMerge,
  firstBenchSlot,
  firstBoardSlot,
  generateEndlessLevel,
  hydrateUnit,
  isStageSolvable,
  levelMultiplier,
  makeShop,
  makeUnit,
  seededRand,
  simulateBattle,
  stars,
  traitBonuses,
  unitCapForRound,
  unitDef,
} from "./logic";
import { LEGACY_LEVELS } from "./levels";

describe("clash-tactic units and traits", () => {
  it("ports all 10 legacy units", () => {
    expect(UNITS).toHaveLength(10);
    expect(UNIT_IDS).toHaveLength(10);
    expect(unitDef("behemoth").hp).toBe(480);
    expect(unitDef("bombard").range).toBe(4);
    for (const unit of UNITS) {
      expect(unit.traits.length).toBeGreaterThan(0);
      for (const trait of unit.traits) expect(TRAIT_IDS).toContain(trait);
    }
  });

  it("activates trait thresholds from board units", () => {
    const player = createPlayer("p", "P", true);
    player.board.push({ x: 0, y: 2, unit: makeUnit("slinger", 1, "a") });
    player.board.push({ x: 1, y: 2, unit: makeUnit("brute", 1, "b") });
    const bonuses = traitBonuses(player);
    expect(bonuses.goblin.n).toBe(2);
    expect(bonuses.goblin.tier).toBe(1);
    expect(bonuses.goblin.bonus.atkSpd).toBeCloseTo(0.2);
    expect(bonuses.knight.n).toBe(1);
    expect(bonuses.knight.tier).toBe(0);
    expect(TRAITS.mage.label).toBe("Mage");
  });

  it("scales units by level (x1.8 per star)", () => {
    expect(levelMultiplier(1)).toBe(1);
    expect(levelMultiplier(2)).toBeCloseTo(1.8);
    expect(levelMultiplier(3)).toBeCloseTo(2.6);
    const unit = makeUnit("knight", 2, "u");
    expect(unit.hpMax).toBe(Math.round(300 * 1.8));
    expect(unit.hp).toBe(unit.hpMax);
    unit.level = 3;
    hydrateUnit(unit);
    expect(unit.hpMax).toBe(Math.round(300 * 2.6));
    expect(stars(1)).toBe("*");
    expect(stars(2)).toBe("**");
    expect(stars(3)).toBe("***");
  });

  it("applies trait bonuses to effective stats", () => {
    const player = createPlayer("p", "P", true);
    player.board.push({ x: 0, y: 2, unit: makeUnit("mage", 1, "a") });
    player.board.push({ x: 1, y: 2, unit: makeUnit("shaman", 1, "b") });
    const bonuses = traitBonuses(player);
    expect(bonuses.mage.tier).toBe(1);
    const stats = effectiveStats(player.board[0]!.unit, bonuses);
    expect(stats.dmg).toBe(Math.round(34 * 1.2));
  });
});

describe("clash-tactic board rules", () => {
  it("computes the round unit cap", () => {
    expect(unitCapForRound(1)).toBe(3);
    expect(unitCapForRound(2)).toBe(3);
    expect(unitCapForRound(4)).toBe(4);
    expect(unitCapForRound(20)).toBe(6);
  });

  it("finds free board and bench slots", () => {
    const player = createPlayer("p", "P", true);
    expect(firstBenchSlot(player)).toBe(0);
    expect(firstBoardSlot(player)).toEqual({ x: 0, y: ROWS - 1 });
    player.board.push({ x: 0, y: ROWS - 1, unit: makeUnit("wolf", 1, "a") });
    expect(firstBoardSlot(player)).toEqual({ x: 1, y: ROWS - 1 });
    player.bench.push({ slot: 0, unit: makeUnit("wolf", 1, "b") });
    expect(firstBenchSlot(player)).toBe(1);
  });

  it("keeps enemy spawns on the top rows only", () => {
    const enemy = createPlayer("e", "E", false);
    expect(addUnitToBoard(enemy, makeUnit("slinger", 1, "a"), 3, 5, "enemy")).toBe(true);
    expect(enemy.board[0]).toMatchObject({ x: 3, y: 1 });
    expect(addUnitToBoard(enemy, makeUnit("slinger", 1, "b"), 3, 1, "enemy")).toBe(false);
    expect(addUnitToBoard(enemy, makeUnit("slinger", 1, "c"), 3, 1, "enemy", true)).toBe(true);
    expect(countBoardUnits(enemy)).toBe(2);
    expect(enemy.board[1]!.x).toBe(4);
  });

  it("merges three identical units into the next level", () => {
    const player = createPlayer("p", "P", true);
    player.board.push({ x: 0, y: 2, unit: makeUnit("wolf", 1, "a") });
    player.board.push({ x: 1, y: 2, unit: makeUnit("wolf", 1, "b") });
    player.bench.push({ slot: 0, unit: makeUnit("wolf", 1, "c") });
    expect(findMerge(player)).toHaveLength(3);
    let counter = 0;
    const messages = applyMerges(player, () => `m${(counter += 1)}`);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("Merged");
    const owned = [...player.board, ...player.bench];
    expect(owned).toHaveLength(1);
    expect(owned[0]?.unit.level).toBe(2);
    expect(owned[0]?.unit.defId).toBe("wolf");
  });

  it("chains merges up to max level", () => {
    const player = createPlayer("p", "P", true);
    for (let i = 0; i < 3; i += 1) player.bench.push({ slot: i, unit: makeUnit("brute", 1, `a${i}`) });
    let counter = 0;
    applyMerges(player, () => `m${(counter += 1)}`);
    expect([...player.board, ...player.bench][0]?.unit.level).toBe(2);
    for (let i = 0; i < 2; i += 1) player.bench.push({ slot: i, unit: makeUnit("brute", 2, `b${i}`) });
    const messages = applyMerges(player, () => `n${(counter += 1)}`);
    expect(messages.length).toBeGreaterThanOrEqual(1);
    expect([...player.board, ...player.bench][0]?.unit.level).toBe(MAX_UNIT_LEVEL);
  });
});

describe("clash-tactic battle", () => {
  it("is deterministic for a seeded rng", () => {
    const player = createPlayer("p", "P", true);
    player.board.push({ x: 0, y: 4, unit: makeUnit("knight", 1, "a") });
    player.board.push({ x: 1, y: 4, unit: makeUnit("archer", 1, "b") });
    const enemy = createPlayer("e", "E", false);
    enemy.board.push({ x: 3, y: 0, unit: makeUnit("wolf", 1, "c") });
    enemy.board.push({ x: 3, y: 1, unit: makeUnit("slinger", 1, "d") });
    const first = simulateBattle(player, enemy, seededRand(7));
    const second = simulateBattle(player, enemy, seededRand(7));
    expect(first).toEqual(second);
  });

  it("lets a stronger board win", () => {
    const player = createPlayer("p", "P", true);
    player.board.push({ x: 0, y: 4, unit: makeUnit("behemoth", 3, "a") });
    player.board.push({ x: 1, y: 4, unit: makeUnit("behemoth", 3, "b") });
    const enemy = createPlayer("e", "E", false);
    enemy.board.push({ x: 3, y: 0, unit: makeUnit("slinger", 1, "c") });
    expect(simulateBattle(player, enemy, seededRand(3)).winner).toBe("p");
  });

  it("computes loss damage from survivors and round", () => {
    expect(damageForLoss(0, 1)).toBe(2);
    expect(damageForLoss(3, 9)).toBe(8);
    expect(damageForLoss(6, 14)).toBe(12);
  });
});

describe("clash-tactic endless generator", () => {
  it("is deterministic and keeps enemy spawns in bounds", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.legacyId).toBe(101);
    expect(first.endless).toBe(true);
    expect(first.enemyBoard.length).toBeGreaterThan(0);
    for (const spawn of first.enemyBoard) {
      expect(spawn.x).toBeGreaterThanOrEqual(0);
      expect(spawn.x).toBeLessThan(COLS);
      expect(spawn.y).toBeGreaterThanOrEqual(0);
      expect(spawn.y).toBeLessThan(2);
      expect(spawn.level ?? 1).toBeLessThanOrEqual(MAX_UNIT_LEVEL);
    }
    for (const wave of first.waves) {
      expect(wave.round).toBeGreaterThanOrEqual(1);
      expect(wave.round).toBeLessThanOrEqual(first.maxRounds);
      expect(wave.units.length).toBeGreaterThan(0);
    }
  });

  it("stays solvable past the campaign", () => {
    for (const index of [101, 110, 150, 250]) {
      expect(isStageSolvable(generateEndlessLevel(index)), `level ${index}`).toBe(true);
    }
  });

  it("keeps every legacy stage solvable with a maxed witness army", () => {
    for (const level of LEGACY_LEVELS) {
      expect(isStageSolvable(level), `level ${level.legacyId}`).toBe(true);
    }
  });
});

describe("clash-tactic shop", () => {
  it("rolls deterministic shop cards", () => {
    const first = makeShop(seededRand(42));
    const second = makeShop(seededRand(42));
    expect(first).toEqual(second);
    expect(first).toHaveLength(3);
    for (const id of first) {
      if (id) expect(UNIT_IDS).toContain(id);
    }
  });
});
