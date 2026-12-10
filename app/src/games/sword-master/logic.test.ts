import { describe, expect, it } from "vitest";
import {
  advanceLevel,
  buy,
  cardText,
  chooseReward,
  computeAttack,
  costOf,
  eff,
  endTurn,
  enterLevel,
  eventChoice,
  hitUnit,
  leaveEvent,
  leaveShop,
  levelProblems,
  mkInst,
  newRun,
  openShop,
  playCard,
  previewInst,
  referenceWinnable,
  removeCard,
  restHeal,
  smith,
  startCombat,
  usePotion,
} from "./logic";
import { levelConfig, type SwordLevelData } from "./levels";
import { mulberry32 } from "./rng";
import { SwordSession, type SwordResult } from "./session";

describe("sword-master combat math", () => {
  it("applies weak and vulnerable the legacy way", () => {
    expect(computeAttack(10, false, false)).toBe(10);
    expect(computeAttack(10, true, false)).toBe(7);
    expect(computeAttack(10, false, true)).toBe(15);
    expect(computeAttack(10, true, true)).toBe(10);
    expect(computeAttack(1, true, false)).toBe(0);
  });

  it("soaks damage with block first", () => {
    const unit = { hp: 10, block: 4 };
    expect(hitUnit(unit, 6)).toBe(2);
    expect(unit).toEqual({ hp: 8, block: 0 });
    expect(hitUnit(unit, 3)).toBe(3);
    expect(unit.hp).toBe(5);
  });
});

describe("sword-master cards", () => {
  it("reads base and upgraded effects", () => {
    const strike = previewInst("strike");
    expect(costOf(strike)).toBe(1);
    expect(eff(strike).dmg).toBe(6);
    expect(cardText(strike)).toContain("Deal 6");
    strike.up = true;
    expect(eff(strike).dmg).toBe(9);
    expect(cardText(strike)).toContain("Deal 9");
  });

  it("lets Limit Break become free when upgraded", () => {
    const limit = previewInst("limit");
    expect(costOf(limit)).toBe(1);
    limit.up = true;
    expect(costOf(limit)).toBe(0);
  });

  it("starts a run with the legacy starter deck", () => {
    const run = newRun(7, 0, 1);
    expect(run.deck).toHaveLength(10);
    expect(run.deck.filter((card) => card.id === "strike")).toHaveLength(5);
    expect(run.deck.filter((card) => card.id === "defend")).toHaveLength(4);
    expect(run.deck.filter((card) => card.id === "bash")).toHaveLength(1);
    expect(run.hp).toBe(72);
    expect(run.gold).toBe(99);
  });

  it("cuts max HP on ascension 5", () => {
    const run = newRun(7, 5, 1);
    expect(run.maxHp).toBe(64);
    expect(run.hp).toBe(64);
  });
});

describe("sword-master combat", () => {
  it("starts a level-1 fight with a full hand and energy", () => {
    const run = newRun(1, 0, 1);
    run.levelDef = levelConfig(1);
    startCombat(run, mulberry32(1));
    const combat = run.combat;
    expect(combat).not.toBeNull();
    if (!combat) return;
    expect(combat.enemies[0]?.name).toBe("Rat");
    expect(combat.hand).toHaveLength(5);
    expect(combat.energy).toBe(3);
    expect(combat.turn).toBe(1);
  });

  it("plays an attack card for damage and energy", () => {
    const run = newRun(1, 0, 1);
    run.levelDef = levelConfig(1);
    startCombat(run, mulberry32(1));
    const combat = run.combat;
    if (!combat) return;
    const uid = combat.hand.find((id) => {
      const inst = combat.byId[id];
      return inst !== undefined && eff(inst).dmg !== undefined;
    });
    expect(uid).toBeDefined();
    if (uid === undefined) return;
    const inst = combat.byId[uid];
    if (!inst) return;
    const cost = costOf(inst);
    const enemy = combat.enemies[0];
    const before = enemy?.hp ?? 0;
    expect(playCard(run, uid)).toBe(true);
    expect(combat.energy).toBe(3 - cost);
    expect(enemy?.hp ?? 0).toBeLessThan(before);
    expect(combat.discard).toContain(uid);
  });

  it("runs the enemy turn and starts the next player turn", () => {
    const run = newRun(1, 0, 1);
    run.levelDef = levelConfig(1);
    startCombat(run, mulberry32(2));
    const combat = run.combat;
    if (!combat) return;
    const hpBefore = combat.p.hp;
    endTurn(run);
    expect(run.screen).toBe("combat");
    expect(combat.turn).toBe(2);
    // The Rat opens with a 7-damage attack and no block was played.
    expect(combat.p.hp).toBe(hpBefore - 7);
    expect(combat.hand).toHaveLength(5);
  });

  it("uses potions and consumes the slot", () => {
    const run = newRun(1, 0, 1);
    run.potions[0] = "fire";
    run.levelDef = levelConfig(1);
    startCombat(run, mulberry32(3));
    const combat = run.combat;
    if (!combat) return;
    const before = combat.enemies[0]?.hp ?? 0;
    expect(usePotion(run, 0)).toBe(true);
    expect(run.potions[0]).toBeNull();
    expect(combat.enemies[0]?.hp ?? 0).toBe(before - 15);
  });

  it("turns a won fight into a reward and advances", () => {
    const run = newRun(1, 0, 1);
    run.levelDef = levelConfig(1);
    startCombat(run, mulberry32(4));
    const combat = run.combat;
    if (!combat) return;
    const enemy = combat.enemies[0];
    if (!enemy) return;
    enemy.hp = 1;
    const strike = mkInst(run, "strike");
    combat.byId[strike.uid] = strike;
    combat.hand.push(strike.uid);
    expect(playCard(run, strike.uid)).toBe(true);
    expect(run.screen).toBe("reward");
    expect(run.reward?.cards).toHaveLength(3);
    expect(run.gold).toBe(99 + 12);
    const deckBefore = run.deck.length;
    chooseReward(run, 0);
    expect(run.deck).toHaveLength(deckBefore + 1);
    expect(run.screen).toBe("map");
    expect(run.level).toBe(2);
  });

  it("heals a quarter of max HP when the act changes", () => {
    const run = newRun(1, 0, 33);
    run.hp = 10;
    run.act = 1;
    advanceLevel(run);
    expect(run.level).toBe(34);
    expect(run.act).toBe(2);
    expect(run.hp).toBe(10 + Math.floor(72 * 0.25) + 15);
  });
});

describe("sword-master nodes", () => {
  it("buys, removes and leaves a shop", () => {
    const run = newRun(5, 0, 1);
    run.gold = 1000;
    openShop(run, mulberry32(9));
    const shop = run.shop;
    expect(shop?.cards).toHaveLength(3);
    if (!shop) return;
    const price = shop.cards[0]?.price ?? 0;
    const deckBefore = run.deck.length;
    expect(buy(run, "card", 0, false)).toBe(true);
    expect(run.deck).toHaveLength(deckBefore + 1);
    expect(run.gold).toBe(1000 - price);
    expect(buy(run, "card", 0, false)).toBe(false);
    expect(buy(run, "remove", 0, false)).toBe(true);
    expect(run.removeMode).toBe(true);
    const first = run.deck[0];
    if (first) removeCard(run, first.uid);
    expect(run.removeMode).toBe(false);
    leaveShop(run);
    expect(run.level).toBe(2);
  });

  it("rests for HP or smiths a card", () => {
    const run = newRun(1, 0, 4);
    run.hp = 10;
    run.levelDef = levelConfig(4);
    enterLevel(run, mulberry32(1));
    expect(run.screen).toBe("rest");
    restHeal(run);
    expect(run.hp).toBe(10 + Math.floor(72 * 0.3));
    expect(run.level).toBe(5);

    const run2 = newRun(1, 0, 4);
    run2.levelDef = levelConfig(4);
    enterLevel(run2, mulberry32(1));
    const card = run2.deck[0];
    if (card) smith(run2, card.uid);
    expect(card?.up).toBe(true);
    expect(run2.level).toBe(5);
  });

  it("resolves an event and continues", () => {
    const run = newRun(1, 0, 8);
    run.levelDef = levelConfig(8);
    run.event = { idx: 0, done: false, msg: "" };
    run.screen = "event";
    const maxBefore = run.maxHp;
    const hpBefore = run.hp;
    eventChoice(run, 0, mulberry32(1));
    expect(run.maxHp).toBe(maxBefore + 5);
    expect(run.hp).toBe(hpBefore + 5);
    expect(run.event?.done).toBe(true);
    leaveEvent(run);
    expect(run.level).toBe(9);
  });

  it("flags malformed level data", () => {
    const broken: SwordLevelData = {
      id: 0,
      act: 0,
      type: "fight",
      enemies: [{ name: " ", hp: 0, dmg: -1, pat: [["atk", 0]] }],
      gold: -5,
    };
    expect(levelProblems(broken).length).toBeGreaterThan(3);
    expect(levelProblems(levelConfig(1))).toEqual([]);
  });

  it("proves early and boss encounters winnable with the reference pilot", () => {
    expect(referenceWinnable(1, levelConfig(1))).toBe(true);
    expect(referenceWinnable(33, levelConfig(33))).toBe(true);
    expect(referenceWinnable(10, levelConfig(10))).toBe(true);
  });
});

describe("sword-master session", () => {
  it("stays silent in the constructor and reports run progress", () => {
    let hud = 0;
    let result: SwordResult | null = null;
    const session = new SwordSession(
      {
        onHud: () => {
          hud += 1;
        },
        onResult: (value) => {
          result = value;
        },
      },
      () => 0.42,
    );
    expect(hud).toBe(0);
    expect(session.run).toBeNull();

    session.start(0, 1);
    expect(session.run?.level).toBe(1);
    expect(hud).toBeGreaterThan(0);
    session.enterLevel();
    expect(session.run?.screen).toBe("combat");

    session.applyCheatAction("win");
    expect(session.run?.screen).toBe("reward");
    session.chooseReward(-1);
    expect(session.run?.screen).toBe("map");
    expect(session.run?.level).toBe(2);
    expect(session.unlocked).toBe(2);
    expect(result).toBeNull();
  });

  it("reports a defeat once and keeps the best level", () => {
    let result: SwordResult | null = null;
    const session = new SwordSession(
      {
        onResult: (value) => {
          result = value;
        },
      },
      () => 0.5,
    );
    session.start(0, 1);
    session.enterLevel();
    const combat = session.run?.combat;
    if (combat) {
      combat.p.hp = 1;
      const enemy = combat.enemies[0];
      if (enemy) {
        enemy.dmg = 99;
        enemy.intent = ["atk", 1];
      }
    }
    session.endTurn();
    expect(session.run?.screen).toBe("over");
    expect(result).not.toBeNull();
    expect((result as SwordResult | null)?.kind).toBe("lost");
  });
});
