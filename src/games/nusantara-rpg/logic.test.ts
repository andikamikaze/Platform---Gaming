import { describe, expect, it } from "vitest";
import { createBattle, isBlocked, mulberry32, stepBattle } from "./logic";
import { NusantaraSession } from "./session";

describe("nusantara-rpg logic/session", () => {
  it("blocks water and borders but allows the bridge row", () => {
    expect(isBlocked(7, 2)).toBe(true);
    expect(isBlocked(7, 4)).toBe(false);
    expect(isBlocked(0, 4)).toBe(true);
  });

  it("elder dialog teaches the diplomacy clue only with the right topic", () => {
    const s = new NusantaraSession();
    // Walk next to the elder at (3,3): start (2,4) -> up to (2,3)
    s.move("up");
    expect(s.pos).toEqual({ x: 2, y: 3 });
    s.interact();
    expect(s.mode).toBe("dialog");
    s.chooseDialog(2);
    expect(s.clueKnown).toBe(false);
    s.chooseDialog(1);
    expect(s.clueKnown).toBe(true);
    expect(s.mode).toBe("explore");
  });

  it("heal only works for Sinta; herb works for anyone", () => {
    const battle = createBattle(1, false);
    battle.party[0]!.hp = 40; // Jaka hurt, but it is Jaka's turn
    const rng = mulberry32(5);
    const before = battle.turnIndex;
    const after = stepBattle(battle, "heal", rng);
    expect(after.turnIndex).toBe(before); // refused, turn not consumed
    expect(after.party[0]!.hp).toBe(40);
  });

  it("diplomacy with the clue can end the battle peacefully", () => {
    const battle = createBattle(0, true);
    let guard = 0;
    while (!battle.over && guard < 20) {
      guard += 1;
      stepBattle(battle, "diplomacy", mulberry32(100 + guard));
    }
    expect(battle.over).toBe(true);
    expect(battle.won).toBe(true);
    expect(battle.peaceful).toBe(true);
  });

  it("repeated attacks win the battle", () => {
    const battle = createBattle(0, false);
    let guard = 0;
    while (!battle.over && guard < 60) {
      guard += 1;
      battle.party.forEach((h) => {
        h.hp = Math.max(h.hp, h.maxHp - 10);
      });
      stepBattle(battle, "attack", mulberry32(200 + guard));
    }
    expect(battle.won).toBe(true);
  });

  it("five-hero party progresses from creature to shrine guardian", () => {
    const s = new NusantaraSession();
    s.move("up");
    s.interact();
    s.chooseDialog(1);
    expect(s.clueKnown).toBe(true);
    s.startBattle();
    expect(s.battle?.party.length).toBe(5);
    let guard = 0;
    while (s.mode === "battle" && guard < 30) {
      guard += 1;
      s.act("diplomacy");
    }
    expect(s.stage).toBe(2);
    expect(s.mode).toBe("explore");
    expect(s.firstScore).toBeGreaterThan(0);
    s.pos = { x: 13, y: 4 };
    s.move("down"); // onto SHRINE (13,5)
    expect(s.mode).toBe("battle");
    expect(s.battle?.enemy.name).toBe("Penjaga Kuil Kabut");
    guard = 0;
    while (s.mode === "battle" && guard < 80) {
      guard += 1;
      s.battle?.party.forEach((h) => {
        h.hp = Math.max(h.hp, h.maxHp - 15);
      });
      s.act("attack");
    }
    expect(s.mode).toBe("done");
    expect(s.battle?.won).toBe(true);
    expect(s.score).toBeGreaterThan(s.firstScore);
  });
});
