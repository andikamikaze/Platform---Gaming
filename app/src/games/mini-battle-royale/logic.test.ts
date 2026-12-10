import { describe, expect, it } from "vitest";
import {
  EMPTY_INPUT,
  HEROES,
  HERO_IDS,
  PLAYER_COUNT,
  PR,
  RECTS,
  WEAPONS,
  applyCheat,
  castSkill,
  circleRectPush,
  createMatch,
  damage,
  doDodge,
  lineOfSight,
  mulberry32,
  pointSolid,
  stepMatch,
  usePotion,
  zoneAt,
} from "./logic";
import { levelConfig } from "./levels";

describe("mini-battle-royale logic", () => {
  it("mulberry32 is deterministic per seed", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(99);
    const first = [a(), a(), a()];
    expect(first).toEqual([b(), b(), b()]);
    expect(first).not.toEqual([c(), c(), c()]);
  });

  it("defines the three legacy heroes and six weapons", () => {
    expect(HERO_IDS).toEqual(["max", "ted", "tani"]);
    for (const id of HERO_IDS) {
      const hero = HEROES[id];
      expect(hero.hp).toBeGreaterThan(0);
      expect(hero.spd).toBeGreaterThan(0);
      expect(hero.s1.cd).toBeGreaterThan(0);
      expect(hero.s2.cd).toBeGreaterThan(0);
      expect(hero.ult.dur).toBeGreaterThan(0);
      expect(WEAPONS[hero.wpn].dmg).toBeGreaterThan(0);
    }
    for (const weapon of Object.values(WEAPONS)) {
      expect(weapon.dmg).toBeGreaterThan(0);
      expect(weapon.range).toBeGreaterThan(0);
      expect(weapon.rof).toBeGreaterThan(0);
    }
  });

  it("drops 12 players inside the world", () => {
    const S = createMatch({ seed: 42, hero: "ted" });
    expect(S.players).toHaveLength(PLAYER_COUNT);
    expect(S.players[0]?.bot).toBe(false);
    expect(S.players[0]?.hero).toBe("ted");
    expect(S.players[0]?.name).toBe("You");
    expect(S.players.filter((p) => p.bot)).toHaveLength(PLAYER_COUNT - 1);
    expect(new Set(S.players.map((p) => p.id)).size).toBe(PLAYER_COUNT);
    for (const p of S.players) {
      expect(p.x).toBeGreaterThanOrEqual(PR);
      expect(p.x).toBeLessThanOrEqual(1200 - PR);
      expect(p.y).toBeGreaterThanOrEqual(PR);
      expect(p.y).toBeLessThanOrEqual(1200 - PR);
      expect(pointSolid(p.x, p.y)).toBe(false);
    }
  });

  it("builds a five-phase zone plan that keeps shrinking", () => {
    const S = createMatch({ seed: 7, hero: "max", zoneScale: 1.2 });
    expect(S.zonePlan).toHaveLength(5);
    expect(S.zonePlan[0]?.r).toBeCloseTo(1020);
    for (let i = 1; i < S.zonePlan.length; i += 1) {
      expect(S.zonePlan[i]?.r).toBeLessThan(S.zonePlan[i - 1]?.r ?? 0);
    }
    expect(zoneAt(S.zonePlan, 0).r).toBeCloseTo(1020);
    expect(zoneAt(S.zonePlan, 130).r).toBeLessThan(zoneAt(S.zonePlan, 0).r);
    const late = zoneAt(S.zonePlan, 280);
    expect(late.phase).toBe(5);
    expect(late.r).toBeLessThan(zoneAt(S.zonePlan, 130).r);
    expect(late.dmg).toBeGreaterThan(0);
  });

  it("pushes circles out of buildings and inside the map", () => {
    const building = RECTS[0];
    if (!building) throw new Error("missing building");
    const p = { x: building.x + building.w / 2, y: building.y + building.h / 2 };
    circleRectPush(p);
    const inside =
      p.x >= building.x &&
      p.x <= building.x + building.w &&
      p.y >= building.y &&
      p.y <= building.y + building.h;
    expect(inside).toBe(false);
    expect(pointSolid(building.x + 10, building.y + 10)).toBe(true);

    const edge = { x: -50, y: 600 };
    circleRectPush(edge);
    expect(edge.x).toBe(PR);
  });

  it("computes line of sight through solids", () => {
    expect(lineOfSight(30, 130, 250, 130)).toBe(false);
    expect(lineOfSight(30, 130, 30, 300)).toBe(true);
  });

  it("blocks damage during the spawn shield", () => {
    const S = createMatch({ seed: 3, hero: "max" });
    const me = S.players[0];
    if (!me) throw new Error("missing player");
    const before = me.hp;
    damage(S, null, me, 25);
    expect(me.hp).toBe(before);
  });

  it("spends shield points before HP", () => {
    const S = createMatch({ seed: 3, hero: "max" });
    const me = S.players[0];
    if (!me) throw new Error("missing player");
    me.spawnT = 0;
    me.invT = 0;
    me.sh = 10;
    damage(S, null, me, 16);
    expect(me.sh).toBe(0);
    expect(me.hp).toBeCloseTo(me.mhp - 6);
  });

  it("eliminates a player, drops loot and credits the killer", () => {
    const S = createMatch({ seed: 5, hero: "max" });
    const killer = S.players[0];
    const victim = S.players[1];
    if (!killer || !victim) throw new Error("missing players");
    victim.spawnT = 0;
    victim.invT = 0;
    victim.hp = 5;
    const lootBefore = S.loot.length;
    damage(S, killer, victim, 50);
    expect(victim.alive).toBe(false);
    expect(victim.place).toBe(12);
    expect(S.alive).toBe(11);
    expect(killer.kills).toBe(1);
    expect(killer.kb).toBe(1);
    expect(killer.dmg).toBeGreaterThan(0);
    expect(S.loot.length).toBeGreaterThan(lootBefore);
  });

  it("picks up loot on contact", () => {
    const S = createMatch({ seed: 9, hero: "max" });
    S.cd = 0;
    const me = S.players[0];
    if (!me) throw new Error("missing player");
    S.loot.length = 0;
    S.loot.push({ id: 999, type: "coin", x: me.x, y: me.y, lock: 0, bob: 0, val: 7 });
    const coins = me.coins;
    stepMatch(S, 1 / 60);
    expect(me.coins).toBe(coins + 7);
    expect(S.loot).toHaveLength(0);
  });

  it("enforces the two-slot potion cap", () => {
    const S = createMatch({ seed: 9, hero: "max" });
    S.cd = 0;
    const me = S.players[0];
    if (!me) throw new Error("missing player");
    me.ph = 2;
    me.pe = 0;
    S.loot.length = 0;
    S.loot.push({ id: 1000, type: "hp", x: me.x, y: me.y, lock: 0, bob: 0 });
    stepMatch(S, 1 / 60);
    expect(S.loot).toHaveLength(1);
    expect(me.ph).toBe(2);
  });

  it("counts down before the match starts", () => {
    const S = createMatch({ seed: 11, hero: "max" });
    stepMatch(S, 1);
    expect(S.t).toBe(0);
    stepMatch(S, 2.3);
    expect(S.cd).toBeLessThanOrEqual(0);
    stepMatch(S, 0.5);
    expect(S.t).toBeCloseTo(0.5);
  });

  it("applies zone damage outside the circle", () => {
    const S = createMatch({ seed: 15, hero: "max" });
    S.cd = 0;
    S.t = 100;
    S.zone = zoneAt(S.zonePlan, S.t);
    const me = S.players[0];
    if (!me) throw new Error("missing player");
    for (const p of S.players) if (p.id !== 0) p.alive = false;
    me.spawnT = 0;
    me.invT = 0;
    me.x = 20;
    me.y = 20;
    const hp = me.hp;
    for (let i = 0; i < 60; i += 1) stepMatch(S, 1 / 60);
    expect(me.hp).toBeLessThan(hp);
  });

  it("ends the match at the five minute mark", () => {
    const S = createMatch({ seed: 21, hero: "max" });
    S.cd = 0;
    S.t = 299.99;
    stepMatch(S, 0.02);
    expect(S.over).toBe(true);
    expect(S.results).toHaveLength(PLAYER_COUNT);
    expect(S.winner).toBeGreaterThanOrEqual(0);
  });

  it("is deterministic for the same seed and input", () => {
    const a = createMatch({ seed: 123, hero: "max" });
    const b = createMatch({ seed: 123, hero: "max" });
    a.cd = 0;
    b.cd = 0;
    const input = { moveX: 0.5, moveY: 0, fire: true, aim: null };
    for (let i = 0; i < 180; i += 1) {
      stepMatch(a, 1 / 60, input);
      stepMatch(b, 1 / 60, input);
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("applies cheat effects", () => {
    const S = createMatch({ seed: 31, hero: "max" });
    const me = S.players[0];
    if (!me) throw new Error("missing player");
    me.hp = 1;
    applyCheat(S, me, "hp");
    expect(me.hp).toBe(me.mhp);
    const coins = me.coins;
    applyCheat(S, me, "coins");
    expect(me.coins).toBe(coins + 200);
    const loot = S.loot.length;
    applyCheat(S, me, "crate");
    expect(S.loot.length).toBe(loot + 1);
  });

  it("builds a playable match from every sampled campaign level", () => {
    for (const index of [1, 50, 100, 101, 250]) {
      const level = levelConfig(index);
      const S = createMatch({
        seed: level.seed,
        hero: "max",
        zoneScale: level.zone,
        lootScale: level.loot,
        mods: { botSkill: level.skill, botDmg: level.dmg, botHp: level.hp },
      });
      expect(S.players).toHaveLength(PLAYER_COUNT);
      expect(S.zonePlan[0]?.r).toBeCloseTo(850 * level.zone);
      expect(S.loot.length).toBeGreaterThan(0);
    }
  });

  it("accepts empty input without moving the player", () => {
    const S = createMatch({ seed: 44, hero: "max" });
    S.cd = 0;
    const me = S.players[0];
    if (!me) throw new Error("missing player");
    const x = me.x;
    const y = me.y;
    stepMatch(S, 1 / 60, EMPTY_INPUT);
    expect(me.x).toBeCloseTo(x);
    expect(me.y).toBeCloseTo(y);
  });

  it("casts every hero skill and ultimate", () => {
    for (const hero of HERO_IDS) {
      const S = createMatch({ seed: 5, hero });
      S.cd = 0;
      const me = S.players[0];
      if (!me) throw new Error("missing player");
      me.spawnT = 0;
      me.invT = 0;
      castSkill(S, me, "s1");
      castSkill(S, me, "s2");
      me.ult = 100;
      castSkill(S, me, "ult");
      expect(me.cd.s1).toBeGreaterThan(0);
      expect(me.cd.s2).toBeGreaterThan(0);
      expect(me.ultT).toBeGreaterThan(0);
      me.pe = 1;
      usePotion(S, me, "pe");
      expect(me.pe).toBe(0);
      doDodge(S, me);
      expect(me.cd.dodge).toBeGreaterThan(0);
    }
  });

  it("plays a full bot match to completion", () => {
    const S = createMatch({
      seed: 77,
      hero: "tani",
      mods: { botSkill: 1.25, botDmg: 1.2, botHp: 1.5 },
    });
    S.cd = 0;
    let steps = 0;
    while (!S.over && steps < 18_500) {
      stepMatch(S, 1 / 60, EMPTY_INPUT);
      steps += 1;
    }
    expect(S.over).toBe(true);
    expect(S.results).toHaveLength(PLAYER_COUNT);
    expect(S.winner).toBeGreaterThanOrEqual(0);
    for (const row of S.results ?? []) expect(row.place).toBeGreaterThanOrEqual(1);
  }, 120_000);
});
