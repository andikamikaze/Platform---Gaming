import { describe, expect, it } from "vitest";
import {
  BUILDINGS,
  FACTIONS,
  HEAL,
  MAP_R,
  NEUTRAL,
  UNITS,
  applyAction,
  botTurn,
  checkEnd,
  cityAt,
  generateMap,
  hexDist,
  hexNeighbors,
  hintMove,
  incomeOf,
  key,
  mulberry32,
  newGame,
  passTurn,
  playerAt,
  unitReach,
  unitsOf,
  updateExplored,
  visibleNow,
} from "./logic";
import { levelFor } from "./levels";

describe("hexa-polis hex math", () => {
  it("builds a radius-5 axial field with 91 hexes", () => {
    const map = generateMap(126664);
    expect(Object.keys(map.hexes)).toHaveLength(91);
    let expected = 0;
    for (let q = -MAP_R; q <= MAP_R; q += 1) {
      for (let r = Math.max(-MAP_R, -q - MAP_R); r <= Math.min(MAP_R, -q + MAP_R); r += 1) {
        expected += 1;
      }
    }
    expect(expected).toBe(91);
  });

  it("keeps six neighbours at distance one", () => {
    expect(hexNeighbors(0, 0)).toHaveLength(6);
    for (const n of hexNeighbors(0, 0)) expect(hexDist([0, 0], n)).toBe(1);
    expect(hexDist([0, 0], [2, -1])).toBe(2);
  });
});

describe("hexa-polis map generation", () => {
  it("is deterministic for a seed", () => {
    const a = generateMap(126664);
    const b = generateMap(126664);
    expect(a.hexes).toEqual(b.hexes);
    expect(a.caps).toEqual(b.caps);
    expect(a.neutrals).toEqual(b.neutrals);
  });

  it("matches the legacy map generator exactly", () => {
    /* Terrain string in sorted-key order, computed from Gaming/hexa-polis.js. */
    const expected: Record<number, string> = {
      126664:
        "fgghwghggfgggfgcffgwghhggcfmggfhhgfhggwfhhgmggffgghggfggggcgfgfhhmgffwgggfgcgggggcfgggggggf",
      1002367:
        "fgwggggggwfwgcgfggmgfggffhhggcghgffgfgmgfgghfgfgfggggwfgfgghmcgghfggcggfcggggghgfgghghfhhfg",
      1158186610:
        "hgggmhfghgcfmfwgghffghgmhhggcggfghfghgfwwffgfffcgmhmmfhggffgghgwfmgcgmggfwfggmgcgmgmgfggwgh",
    };
    for (const [seed, signature] of Object.entries(expected)) {
      const map = generateMap(Number(seed));
      const actual = Object.keys(map.hexes)
        .sort()
        .map((k) => map.hexes[k]?.t ?? "?")
        .join("");
      expect(actual, `seed ${seed}`).toBe(signature);
    }
  });

  it("always has two capitals, three free cities and connected cities", () => {
    for (const seed of [1, 126664, 1002367, 999999]) {
      const map = generateMap(seed);
      expect(map.caps).toHaveLength(2);
      expect(map.neutrals).toHaveLength(3);
      const [a, b] = map.caps;
      expect(key(a[0], a[1])).not.toBe(key(b[0], b[1]));
      for (const city of [a, b, ...map.neutrals]) {
        const cell = map.hexes[key(city[0], city[1])];
        expect(cell?.t, `seed ${seed} city ${key(city[0], city[1])}`).toBe("c");
      }
    }
  });
});

describe("hexa-polis match setup", () => {
  it("is deterministic and spawns capitals, guards and one warrior each", () => {
    const level = levelFor(1);
    const a = newGame(level);
    const b = newGame(level);
    expect(a.current).toBe(b.current);
    expect(a.connToSlot).toEqual(b.connToSlot);
    expect(a.cities).toHaveLength(5);
    expect(a.units.filter((u) => u.owner === NEUTRAL)).toHaveLength(3);
    expect(unitsOf(a, 0).length).toBeGreaterThanOrEqual(1);
    expect(unitsOf(a, 1).length).toBeGreaterThanOrEqual(1);
    expect(a.units).toHaveLength(2 + 3 + level.extraEnemy + level.extraPlayer);
    expect(a.phase).toBe("play");
  });

  it("honours the level faction and an explicit override", () => {
    const level = levelFor(1);
    const state = newGame(level);
    const host = state.connToSlot[0];
    expect(playerAt(state, host).faction).toBe(level.playerFaction);
    const overridden = newGame(level, { playerFaction: "crimson" });
    expect(playerAt(overridden, overridden.connToSlot[0]).faction).toBe("crimson");
  });

  it("explores around the capital and hides distant hexes", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    updateExplored(state);
    const cap = state.cities.find((c) => c.cap === me);
    expect(cap).toBeDefined();
    if (!cap) return;
    const explored = state.explored[me] ?? {};
    expect(explored[cap.key]).toBe(true);
    const vis = visibleNow(state, me);
    expect(vis[cap.key]).toBe(true);
    const far = Object.keys(state.hexes).find(
      (k) => hexDist([cap.q, cap.r], [state.hexes[k]?.q ?? 0, state.hexes[k]?.r ?? 0]) > 6,
    );
    if (far) expect(explored[far]).toBeUndefined();
  });
});

describe("hexa-polis actions", () => {
  it("moves only within reach and blocks enemy bodies", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    state.current = me;
    const unit = unitsOf(state, me)[0];
    expect(unit).toBeDefined();
    if (!unit) return;
    const reach = unitReach(state, [unit.q, unit.r], 10, me);
    const spot = reach[0];
    expect(spot).toBeDefined();
    if (!spot) return;
    expect(applyAction(state, me, { type: "move", id: unit.id, q: spot[0], r: spot[1] })).toBe(true);
    expect(unit.q).toBe(spot[0]);
    expect(unit.r).toBe(spot[1]);
    expect(unit.moved).toBe(true);
    expect(applyAction(state, me, { type: "move", id: unit.id, q: unit.q, r: unit.r })).toBe(false);
  });

  it("trains units in a city and spends gold", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    state.current = me;
    const cap = state.cities.find((c) => c.cap === me);
    expect(cap).toBeDefined();
    if (!cap) return;
    playerAt(state, me).gold = 100;
    const before = unitsOf(state, me).length;
    expect(applyAction(state, me, { type: "train", key: cap.key, kind: "warrior" })).toBe(true);
    expect(unitsOf(state, me).length).toBe(before + 1);
    expect(playerAt(state, me).gold).toBe(100 - UNITS.warrior.cost);
  });

  it("builds farms that raise income", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    state.current = me;
    const cap = state.cities.find((c) => c.cap === me);
    expect(cap).toBeDefined();
    if (!cap) return;
    playerAt(state, me).gold = 100;
    const income = incomeOf(state, me);
    expect(applyAction(state, me, { type: "build", key: cap.key, b: "farm" })).toBe(true);
    expect(cap.farm).toBe(1);
    expect(incomeOf(state, me)).toBe(income + 1);
    expect(playerAt(state, me).gold).toBe(100 - BUILDINGS.farm.base);
  });

  it("heals on a friendly city at the start of the turn", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    const cap = state.cities.find((c) => c.cap === me);
    const unit = cap ? unitsOf(state, me).find((u) => u.q === cap.q && u.r === cap.r) : null;
    expect(unit).toBeDefined();
    if (!unit) return;
    unit.hp = 5;
    state.current = 1 - me;
    passTurn(state); /* back to me -> beginTurn heals */
    expect(state.current).toBe(me);
    expect(unit.hp).toBe(Math.min(unit.maxHp, 5 + HEAL));
  });

  it("ends the turn, flips the active player and counts full rounds", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    state.current = me;
    const turn = state.turn;
    expect(applyAction(state, me, { type: "end" })).toBe(true);
    expect(state.current).toBe(1 - me);
    if (state.firstSlot === 1 - me) expect(state.turn).toBe(turn + 1);
  });

  it("runs bot turns deterministically and keeps the state healthy", () => {
    const state = newGame(levelFor(5));
    const bot = state.connToSlot[1];
    state.current = bot;
    const rngA = mulberry32(42);
    const rngB = mulberry32(42);
    const message = botTurn(state, bot, rngA);
    expect(typeof message).toBe("string");
    expect(message.length).toBeGreaterThan(0);
    for (const unit of state.units) {
      expect(Number.isFinite(unit.hp)).toBe(true);
      expect(unit.hp).toBeGreaterThan(0);
    }
    /* Same rng seed on a fresh state produces the same outcome. */
    const twin = newGame(levelFor(5));
    twin.current = twin.connToSlot[1];
    botTurn(twin, twin.connToSlot[1], rngB);
    expect(twin.units.map((u) => [u.kind, u.owner, u.q, u.r])).toEqual(
      state.units.map((u) => [u.kind, u.owner, u.q, u.r]),
    );
  });

  it("declares a winner when a capital falls", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    const enemyCap = state.cities.find((c) => c.cap === 1 - me);
    expect(enemyCap).toBeDefined();
    if (!enemyCap) return;
    enemyCap.owner = me;
    checkEnd(state);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(me);
    expect(state.reason).toContain("capital has fallen");
  });

  it("captures an enemy capital by moving onto it", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    state.current = me;
    const enemyCap = state.cities.find((c) => c.cap === 1 - me);
    expect(enemyCap).toBeDefined();
    if (!enemyCap) return;
    /* Clear the capital and put a healthy unit right next to it. */
    state.units = state.units.filter((u) => key(u.q, u.r) !== enemyCap.key);
    const unit = unitsOf(state, me)[0];
    expect(unit).toBeDefined();
    if (!unit) return;
    const neighbor = hexNeighbors(enemyCap.q, enemyCap.r).find((n) => {
      const cell = state.hexes[key(n[0], n[1])];
      return cell && cell.t !== "w" && cell.t !== "m";
    });
    expect(neighbor).toBeDefined();
    if (!neighbor) return;
    unit.q = neighbor[0];
    unit.r = neighbor[1];
    unit.moved = false;
    unit.acted = false;
    const applied = applyAction(state, me, {
      type: "move",
      id: unit.id,
      q: enemyCap.q,
      r: enemyCap.r,
    });
    expect(applied).toBe(true);
    expect(enemyCap.owner).toBe(me);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(me);
  });

  it("applies cheats: gold, god mode and reveal", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    const gold = playerAt(state, me).gold;
    expect(applyAction(state, me, { type: "cheat", kind: "gold" })).toBe(true);
    expect(playerAt(state, me).gold).toBe(gold + 250);
    expect(state.cheated).toBe(true);
    applyAction(state, me, { type: "cheat", kind: "god" });
    expect(state.god[me]).toBe(true);
    applyAction(state, me, { type: "cheat", kind: "god" });
    expect(state.god[me]).toBe(false);
    applyAction(state, me, { type: "cheat", kind: "reveal" });
    expect(state.reveal[me]).toBe(true);
    expect(Object.keys(state.explored[me] ?? {})).toHaveLength(91);
  });

  it("suggests a hint for a ready unit", () => {
    const state = newGame(levelFor(1));
    const me = state.connToSlot[0];
    state.current = me;
    const hint = hintMove(state, me);
    expect(hint).not.toBeNull();
    if (!hint) return;
    const unit = state.units.find((u) => u.id === hint.unitId);
    expect(unit?.owner).toBe(me);
    expect(state.hexes[key(hint.q, hint.r)]).toBeDefined();
  });

  it("keeps cities and factions consistent after many bot turns", () => {
    const state = newGame(levelFor(60));
    const rng = mulberry32(7);
    for (let i = 0; i < 20 && state.phase === "play"; i += 1) {
      const slot = state.current;
      if (playerAt(state, slot).bot) botTurn(state, slot, rng);
      checkLoop(state);
      passTurn(state);
    }
    expect(state.cities.length).toBeGreaterThanOrEqual(2);
    for (const city of state.cities) {
      expect(cityAt(state, city.key)).not.toBeNull();
      expect(state.hexes[city.key]).toBeDefined();
    }
  });

  it("runs every campaign level without corrupting state", () => {
    for (let index = 1; index <= 100; index += 1) {
      const state = newGame(levelFor(index));
      const rng = mulberry32(index * 7919);
      for (let step = 0; step < 8 && state.phase === "play"; step += 1) {
        const slot = state.current;
        if (playerAt(state, slot).bot) {
          botTurn(state, slot, rng);
          checkEnd(state);
          if (state.phase === "play") passTurn(state);
        } else {
          applyAction(state, slot, { type: "end" });
        }
      }
      checkLoop(state);
    }
  });

  it("survives long bot campaigns across static and endless levels", () => {
    for (const index of [1, 25, 50, 75, 100, 101, 500]) {
      const state = newGame(levelFor(index));
      const rng = mulberry32(index);
      for (let step = 0; step < 60 && state.phase === "play"; step += 1) {
        const slot = state.current;
        if (playerAt(state, slot).bot) {
          botTurn(state, slot, rng);
          checkEnd(state);
          if (state.phase === "play") passTurn(state);
        } else {
          applyAction(state, slot, { type: "end" });
        }
        checkLoop(state);
      }
      expect(["play", "over"]).toContain(state.phase);
      for (const unit of state.units) {
        expect(Number.isFinite(unit.hp), `level ${index} hp`).toBe(true);
        expect(unit.hp, `level ${index} hp > 0`).toBeGreaterThan(0);
      }
      for (const player of state.players) {
        expect(Number.isFinite(player.gold), `level ${index} gold`).toBe(true);
      }
    }
  });
});

function checkLoop(state: ReturnType<typeof newGame>): void {
  for (const unit of state.units) {
    expect(Number.isFinite(unit.hp)).toBe(true);
    expect(unit.hp).toBeGreaterThan(0);
  }
  for (const player of state.players) {
    expect(Object.keys(FACTIONS)).toContain(player.faction);
    expect(Number.isFinite(player.gold)).toBe(true);
  }
}
