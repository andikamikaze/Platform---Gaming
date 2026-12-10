import { describe, expect, it } from "vitest";
import {
  type ActiveLevel,
  type QuestLevelDef,
  type RunState,
  CAMPAIGN_LEVELS,
  attack,
  bestSelection,
  buyFace,
  canBuyFace,
  chestFx,
  comboOf,
  compute,
  freshCombos,
  freshFaces,
  generateEndlessLevel,
  grantChest,
  hint,
  newRun,
  nextRandom,
  payEquipment,
  rollDice,
  runCheat,
  startFight,
  toggleChosen,
  toggleHeld,
  usePotion,
} from "./logic";
import { LEGACY_LEVELS, levelConfig } from "./levels";

function makeLevel(overrides: Partial<QuestLevelDef> = {}, levelNum = 1): ActiveLevel {
  return {
    act: 1,
    name: "Test Foe",
    threshold: 10,
    boss: false,
    note: "test",
    reward: { gold: 0, chest: false },
    event: "none",
    levelNum,
    endless: false,
    ...overrides,
  };
}

function runWithDice(values: readonly number[], hero = "adventurer"): RunState {
  const state = newRun(hero, 42);
  state.dice = values.map((v) => ({ v }));
  state.chosen = values.map((_value, index) => index);
  return state;
}

describe("comboOf", () => {
  it("recognises every Yahtzee-style combo", () => {
    expect(comboOf([6, 6])).toBe(0); // pair
    expect(comboOf([6, 6, 2, 2])).toBe(1); // two pair
    expect(comboOf([6, 6, 6, 2])).toBe(2); // three of a kind
    expect(comboOf([1, 2, 3, 4, 5])).toBe(3); // party
    expect(comboOf([6, 6, 6, 2, 2])).toBe(4); // full house
    expect(comboOf([6, 6, 6, 6, 2])).toBe(5); // four of a kind
    expect(comboOf([6, 6, 6, 6, 6])).toBe(6); // five of a kind
  });

  it("returns -1 for single dice and non-combos", () => {
    expect(comboOf([6])).toBe(-1);
    expect(comboOf([])).toBe(-1);
    expect(comboOf([1, 2, 3, 4, 6])).toBe(3);
    // Six values is an edge case never reached in play; the legacy order
    // checks "five distinct groups" before pairs, so this reports Party.
    expect(comboOf([1, 2, 3, 4, 6, 6])).toBe(3);
  });
});

describe("compute", () => {
  it("scores five sixes with the base tables", () => {
    const state = runWithDice([6, 6, 6, 6, 6]);
    const result = compute(state, state.chosen);
    // faces: 5 x (4 STR, 3 ACC, 3 gold); five-of-a-kind: +20 STR, +20 ACC, +10 gold
    expect(result).toMatchObject({ combo: 6, str: 40, acc: 35, gold: 25, score: 1400 });
  });

  it("applies hero perks per die", () => {
    const hunter = runWithDice([6, 6, 6, 6, 6], "hunter");
    expect(compute(hunter, hunter.chosen).str).toBe(50); // 40 + 5 x 2
    const scholar = runWithDice([6, 6, 6, 6, 6], "scholar");
    expect(compute(scholar, scholar.chosen).acc).toBe(45); // 35 + 5 x 2
  });

  it("drops ACC from even faces in act 2", () => {
    const state = runWithDice([2, 2, 2, 2, 2]);
    state.act = 2;
    const result = compute(state, state.chosen);
    // face 2 gives 1 ACC each, all skipped; five-of-a-kind still gives 20
    expect(result.acc).toBe(20);
  });

  it("adds blood-moon STR on odd faces and blocks face-1 gold under curse", () => {
    const state = runWithDice([1, 3]);
    state.temp.event = "blood";
    const blood = compute(state, state.chosen);
    // face 1: 1 STR, face 3: 2 STR, plus 1 per odd die; no combo for [1, 3]
    expect(blood.str).toBe(1 + 2 + 2);
    const faceOne = state.faces[1];
    if (faceOne) faceOne.gold = 4;
    state.temp.event = "none";
    expect(compute(state, state.chosen).gold).toBe(4 + 1);
    state.temp.event = "curse";
    expect(compute(state, state.chosen).gold).toBe(0 + 1);
  });

  it("applies equipment effects", () => {
    const plain = runWithDice([5, 6]);
    const greaves = runWithDice([5, 6]);
    greaves.equipment = ["serpent-greaves"];
    const withGreaves = compute(greaves, greaves.chosen);
    expect(withGreaves.values).toEqual([6, 6]);
    expect(withGreaves.combo).toBe(0);
    expect(withGreaves.str).toBeGreaterThan(compute(plain, plain.chosen).str);

    const cloak = runWithDice([6, 6, 6, 6, 6]);
    cloak.equipment = ["boar-cloak"];
    expect(compute(cloak, cloak.chosen).str).toBe(42);
    expect(compute(cloak, cloak.chosen).acc).toBe(36);
  });

  it("applies chest effects", () => {
    const state = runWithDice([6, 6, 6, 6, 6]);
    state.chests = ["iron", "focus"];
    expect(chestFx(state, "faceStr")).toBe(1);
    const result = compute(state, state.chosen);
    expect(result.str).toBe(45); // 40 + 5 x 1
    expect(result.score).toBe(Math.round(45 * 35 * 1.08));
  });

  it("ignores equipment while it is disabled", () => {
    const state = runWithDice([6, 6, 6, 6, 6]);
    state.equipment = ["boar-cloak"];
    state.equipDisabled = true;
    expect(compute(state, state.chosen).str).toBe(40);
  });
});

describe("seeded rng", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = { seed: 1234 };
    const b = { seed: 1234 };
    const first = Array.from({ length: 12 }, () => nextRandom(a));
    const second = Array.from({ length: 12 }, () => nextRandom(b));
    expect(first).toEqual(second);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

describe("fight flow", () => {
  it("sets up a fight with reroll bonuses and act rules", () => {
    const state = newRun("adventurer", 7);
    startFight(state, makeLevel({ act: 1, event: "haste" }));
    expect(state.dice).toHaveLength(5);
    expect(state.rollsLeft).toBe(2 + 1 + 1); // base + adventurer + haste
    expect(state.act).toBe(1);
    expect(state.equipDisabled).toBe(false);

    const act3 = newRun("adventurer", 7);
    startFight(act3, makeLevel({ act: 3 }));
    expect(act3.equipDisabled).toBe(true);
  });

  it("rerolls only dice that are not held", () => {
    const state = newRun("adventurer", 9);
    startFight(state, makeLevel());
    state.held[0] = true;
    const kept = state.dice[0]?.v;
    const rolls = state.rollsLeft;
    expect(rollDice(state)).toBe(true);
    expect(state.rollsLeft).toBe(rolls - 1);
    expect(state.dice[0]?.v).toBe(kept);
  });

  it("refuses to reroll with no rerolls left", () => {
    const state = newRun("adventurer", 9);
    startFight(state, makeLevel());
    state.rollsLeft = 0;
    expect(rollDice(state)).toBe(false);
  });

  it("toggles chosen dice and held dice", () => {
    const state = runWithDice([1, 2, 3, 4, 5]);
    toggleChosen(state, 2);
    expect(state.chosen).toEqual([0, 1, 3, 4]);
    toggleChosen(state, 2);
    expect(state.chosen).toEqual([0, 1, 3, 4, 2]);
    toggleHeld(state, 3);
    expect(state.held[3]).toBe(true);
  });

  it("wins a fight, opens the shop and marks the level cleared", () => {
    const state = runWithDice([6, 6, 6, 6, 6]);
    const gold = state.gold;
    const outcome = attack(state, makeLevel({ threshold: 25 }));
    expect(outcome?.win).toBe(true);
    expect(outcome?.critical).toBe(true);
    expect(state.phase).toBe("shop");
    expect(state.cleared).toBe(1);
    expect(state.chests.length).toBe(1);
    expect(state.gold).toBeGreaterThan(gold);
  });

  it("keeps fighting after a normal defeat and pays consolation gold", () => {
    const state = runWithDice([1, 1, 1, 1, 1]);
    const gold = state.gold;
    const outcome = attack(state, makeLevel({ threshold: 999999 }));
    expect(outcome?.win).toBe(false);
    expect(state.phase).toBe("fight");
    expect(state.result?.win).toBe(false);
    // The legacy game pays face/combo gold on a loss, then half of it again
    // as consolation: 10 combo gold + floor(10 / 2).
    expect(state.gold).toBe(gold + 15);
  });

  it("ends the run when a boss wins", () => {
    const state = runWithDice([1, 1, 1, 1, 1]);
    const outcome = attack(state, makeLevel({ threshold: 999999, boss: true }));
    expect(outcome?.defeatedRun).toBe(true);
    expect(state.phase).toBe("end");
    expect(state.won).toBe(false);
  });

  it("applies the act 1 combo penalty on non-critical wins", () => {
    const state = runWithDice([6, 6, 6, 6, 6]);
    const before = state.combos[0]?.str ?? 0;
    attack(state, makeLevel({ threshold: 1000 })); // 1400 wins but is not critical
    expect(state.combos[0]?.str).toBe(before - 1);
  });

  it("pays 40 gold to re-enable equipment in act 3", () => {
    const state = newRun("mercenary", 11);
    startFight(state, makeLevel({ act: 3 }));
    state.gold = 100;
    expect(state.equipDisabled).toBe(true);
    expect(payEquipment(state)).toBe(true);
    expect(state.gold).toBe(60);
    expect(state.equipDisabled).toBe(false);
  });

  it("uses potions and consumes them", () => {
    const state = newRun("adventurer", 13);
    state.potions["amplified-vial"] = 1;
    const before = state.faces[1]?.str ?? 0;
    expect(usePotion(state, "amplified-vial")).toBe(true);
    expect(state.faces[1]?.str).toBe(before + 1);
    expect(state.potions["amplified-vial"]).toBeUndefined();
    expect(usePotion(state, "amplified-vial")).toBe(false);
  });
});

describe("merchant", () => {
  it("spends shopping dice and gold on upgrades", () => {
    const state = newRun("mercenary", 21);
    state.phase = "shop";
    state.shopDice = [3, 3, 1];
    state.shopAssign = [null, null, null];
    expect(canBuyFace(state, 3)).toBe(true);
    const gold = state.gold;
    const before = state.faces[3]?.str ?? 0;
    expect(buyFace(state, 3)).toBe(true);
    expect(state.gold).toBe(gold - 14);
    expect(state.faces[3]?.str).toBe(before + 3);
    expect(state.shopAssign[0]).toBe("face3");
    // One matching die is left but 11 gold is not enough for the 14 gold face.
    expect(canBuyFace(state, 3)).toBe(false);
  });
});

describe("hints and cheats", () => {  it("finds the best selection from the current dice", () => {
    const state = runWithDice([6, 6, 6, 6, 6]);
    const best = bestSelection(state);
    expect(best.chosen).toEqual([0, 1, 2, 3, 4]);
    expect(best.score).toBe(1400);
  });

  it("recommends an attack when the best score beats the threshold", () => {
    const state = runWithDice([6, 6, 6, 6, 6]);
    const result = hint(state, makeLevel({ threshold: 25 }));
    expect(result.chosen).toEqual([0, 1, 2, 3, 4]);
    expect(result.message).toContain("Attack");
  });

  it("wins the current fight with the win cheat", () => {
    const state = runWithDice([1, 2, 3, 4, 5]);
    runCheat(state, "win", makeLevel({ threshold: 500 }));
    expect(state.phase).toBe("shop");
    expect(state.cleared).toBe(1);
    expect(state.result?.win).toBe(true);
    expect(state.lastScore).toBe(501);
  });

  it("grants deterministic chests from the seeded rng", () => {
    const a = newRun("adventurer", 99);
    const b = newRun("adventurer", 99);
    grantChest(a);
    grantChest(b);
    expect(a.chests).toEqual(b.chests);
    expect(a.chests).toHaveLength(1);
  });
});

describe("campaign data", () => {
  it("keeps 100 handcrafted levels and serves them by index", () => {
    expect(LEGACY_LEVELS).toHaveLength(CAMPAIGN_LEVELS);
    expect(levelConfig(1).name).toBe("Spore Lurker");
    expect(levelConfig(100).name).toBe("The One-Page Overlord");
    const endless = levelConfig(101);
    expect(endless.endless).toBe(true);
    expect(endless.threshold).toBeGreaterThan(levelConfig(100).threshold);
  });

  it("generates endless encounters deterministically", () => {
    const first = generateEndlessLevel(101, 385000);
    const second = generateEndlessLevel(101, 385000);
    expect(first).toEqual(second);
    expect(first.act).toBe(1);
    expect(first.boss).toBe(false);
    expect(first.threshold).toBe(Math.round((385000 * 1.045) / 10) * 10);
    expect(first.name).toBe("Void Remnant 1");
    const boss = generateEndlessLevel(104, 385000);
    expect(boss.boss).toBe(true);
    expect(boss.name).toContain("Apex");
    expect(generateEndlessLevel(105, 385000).act).toBe(2);
  });

  it("starts every stat block fresh", () => {
    const faces = freshFaces();
    const combos = freshCombos();
    expect(faces[6]).toEqual({ str: 4, acc: 3, gold: 3 });
    expect(combos[6]).toEqual({ str: 20, acc: 20, gold: 10 });
  });
});
