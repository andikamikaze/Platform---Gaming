/*
 * Nusantara RPG prototype rules (pure): one island slice — a village,
 * a forest edge, an elder who knows the creature's grievance, and a
 * turn-based battle that can be won by force, by pusaka skill, by
 * healing through attrition, or by diplomacy using the elder's clue.
 */

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Direction = "up" | "down" | "left" | "right";

export const MAP_W = 15;
export const MAP_H = 8;
export const START = { x: 2, y: 4 } as const;
export const ELDER = { x: 3, y: 3 } as const;
export const HERB = { x: 3, y: 6 } as const;
export const CREATURE = { x: 12, y: 3 } as const;

const WATER = new Set(["7,2", "7,3", "7,5", "7,6"]);
export const TREES_TILES = new Set(["5,1", "10,1", "11,5", "13,6", "6,6"]);

export function isBlocked(x: number, y: number): boolean {
  if (x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1) return true;
  if (WATER.has(`${x},${y}`)) return true;
  if (TREES_TILES.has(`${x},${y}`)) return true;
  if (x === ELDER.x && y === ELDER.y) return true;
  return false;
}

export function stepPos(pos: { x: number; y: number }, dir: Direction): { x: number; y: number } {
  const next = { ...pos };
  if (dir === "up") next.y -= 1;
  if (dir === "down") next.y += 1;
  if (dir === "left") next.x -= 1;
  if (dir === "right") next.x += 1;
  if (isBlocked(next.x, next.y)) return pos;
  return next;
}

export function adjacent(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 1;
}

/* ------------------------------- battle ------------------------------- */

export type HeroId = "jaka" | "raka" | "sinta" | "wulan" | "dara";
export type BattleAction = "attack" | "pusaka" | "heal" | "herb" | "diplomacy";

export interface Hero {
  id: HeroId;
  name: string;
  role: string;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  charge: number;
}

export interface BattleState {
  party: Hero[];
  enemy: { name: string; hp: number; maxHp: number; atk: number };
  turnIndex: number; // 0..2 party order index; internal enemy turn handled inside step
  herbs: number;
  clueKnown: boolean;
  over: boolean;
  won: boolean;
  peaceful: boolean;
  notice: string;
}

export const TURN_ORDER: readonly HeroId[] = ["jaka", "raka", "dara", "sinta", "wulan"];

export const SHRINE = { x: 13, y: 5 } as const;

export function createBattle(herbs: number, clueKnown: boolean, stage = 1): BattleState {
  const bonus = stage >= 2 ? 3 : 0;
  const hpBonus = stage >= 2 ? 20 : 0;
  return {
    party: [
      { id: "jaka", name: "Jaka", role: "Penjaga", hp: 90 + hpBonus, maxHp: 90 + hpBonus, atk: 12 + bonus, speed: 30, charge: 0 },
      { id: "raka", name: "Raka", role: "Penyerang", hp: 75 + hpBonus, maxHp: 75 + hpBonus, atk: 17 + bonus, speed: 25, charge: 0 },
      { id: "dara", name: "Dara", role: "Pengintai", hp: 65 + hpBonus, maxHp: 65 + hpBonus, atk: 15 + bonus, speed: 28, charge: 0 },
      { id: "sinta", name: "Sinta", role: "Penyembuh", hp: 70 + hpBonus, maxHp: 70 + hpBonus, atk: 9 + bonus, speed: 20, charge: 0 },
      { id: "wulan", name: "Wulan", role: "Penjelajah", hp: 80 + hpBonus, maxHp: 80 + hpBonus, atk: 14 + bonus, speed: 22, charge: 0 },
    ],
    enemy: stage >= 2
      ? { name: "Penjaga Kuil Kabut", hp: 165, maxHp: 165, atk: 18 }
      : { name: "Makhluk Hutan Kabut", hp: 95, maxHp: 95, atk: 14 },
    turnIndex: 0,
    herbs,
    clueKnown,
    over: false,
    won: false,
    peaceful: false,
    notice: "Makhluk Hutan Kabut menghadang jalan setapak. Giliran Jaka (Penjaga).",
  };
}

export function activeHero(state: BattleState): Hero {
  const id = TURN_ORDER[state.turnIndex] ?? "jaka";
  return state.party.find((h) => h.id === id) ?? state.party[0]!;
}

function livingParty(state: BattleState): Hero[] {
  return state.party.filter((h) => h.hp > 0);
}

function enemyTurn(state: BattleState, rng: RandomFn): void {
  const alive = livingParty(state);
  if (alive.length === 0 || state.enemy.hp <= 0) return;
  const target = alive.reduce((a, b) => (a.hp <= b.hp ? a : b));
  const raw = state.enemy.atk + Math.floor(rng() * 5);
  const guarded = state.party.find((h) => h.id === "jaka" && h.hp > 0);
  const dmg = Math.max(4, raw - (guarded ? 3 : 0));
  target.hp = Math.max(0, target.hp - dmg);
  state.notice = `${state.enemy.name} menyerang ${target.name} (-${dmg}).`;
  if (livingParty(state).length === 0) {
    state.over = true;
    state.won = false;
    state.notice = "Pasukan tumbang. Makhluk hutan kembali ke kabutnya.";
  }
}

export function stepBattle(state: BattleState, action: BattleAction, rng: RandomFn): BattleState {
  if (state.over) return state;
  const hero = activeHero(state);
  if (hero.hp <= 0) {
    state.turnIndex = (state.turnIndex + 1) % TURN_ORDER.length;
    return state;
  }
  hero.charge = Math.min(100, hero.charge + 15);

  if (action === "attack") {
    const dmg = hero.atk + Math.floor(rng() * 5);
    state.enemy.hp = Math.max(0, state.enemy.hp - dmg);
    state.notice = `${hero.name} menyerang (${dmg}).`;
  } else if (action === "pusaka") {
    if (hero.charge < 30) {
      state.notice = `${hero.name} belum cukup Fokus Pusaka (30).`;
      return state;
    }
    hero.charge -= 30;
    const dmg = hero.atk * 2 + 6;
    state.enemy.hp = Math.max(0, state.enemy.hp - dmg);
    state.notice = `${hero.name} melepaskan jurus pusaka (${dmg})!`;
  } else if (action === "heal") {
    if (hero.id !== "sinta") {
      state.notice = "Hanya Sinta (Penyembuh) yang bisa menyembuhkan.";
      return state;
    }
    const target = livingParty(state).reduce((a, b) => (a.hp / a.maxHp <= b.hp / b.maxHp ? a : b));
    const healed = Math.min(28, target.maxHp - target.hp);
    target.hp += healed;
    state.notice = `Sinta menyembuhkan ${target.name} (+${healed}).`;
  } else if (action === "herb") {
    if (state.herbs <= 0) {
      state.notice = "Tidak ada daun obat tersisa.";
      return state;
    }
    state.herbs -= 1;
    const target = livingParty(state).reduce((a, b) => (a.hp / a.maxHp <= b.hp / b.maxHp ? a : b));
    const healed = Math.min(20, target.maxHp - target.hp);
    target.hp += healed;
    state.notice = `${hero.name} memakai daun obat pada ${target.name} (+${healed}).`;
  } else if (action === "diplomacy") {
    if (!state.clueKnown) {
      state.notice = "Makhluk itu tidak mengerti. Kamu belum tahu keluhannya — bicara dengan Tetua dulu.";
    } else if (rng() < 0.8) {
      state.enemy.hp = 0;
      state.over = true;
      state.won = true;
      state.peaceful = true;
      state.notice = "Kamu menyampaikan keluhan hutan dari Tetua. Makhluk itu menunduk dan pergi dengan damai.";
      return state;
    } else {
      state.notice = "Katamu ditolak. Makhluk itu geram — bersiaplah bertahan!";
    }
  }

  if (state.enemy.hp <= 0) {
    state.over = true;
    state.won = true;
    if (!state.peaceful) state.notice = "Makhluk hutan kabut tumbang. Pusaka hutan kini milikmu.";
    return state;
  }

  state.turnIndex += 1;
  if (state.turnIndex > TURN_ORDER.length - 1) {
    state.turnIndex = 0;
    enemyTurn(state, rng);
  } else {
    const next = activeHero(state);
    if (next.hp <= 0) {
      // Skip fallen heroes, possibly into the enemy turn.
      state.turnIndex += 1;
      if (state.turnIndex > TURN_ORDER.length - 1) {
        state.turnIndex = 0;
        enemyTurn(state, rng);
      }
    }
  }
  return state;
}

export function battleScore(state: BattleState): number {
  if (!state.won) return 0;
  const hpBonus = state.party.reduce((sum, h) => sum + Math.max(0, h.hp), 0);
  return Math.round(300 + hpBonus + (state.peaceful ? 150 : 0) + state.herbs * 10);
}
