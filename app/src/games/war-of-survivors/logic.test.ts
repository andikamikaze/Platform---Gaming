import { describe, expect, it } from "vitest";
import {
  ACTS,
  BOARD_COST,
  BOARD_DEF,
  MAX_BOARDS,
  ZONES,
  createRunState,
  estimateDefense,
  hintFor,
  levelProblems,
  makeParty,
  newGame,
  resolveDay,
  rng,
  scoreOf,
  simPolicy,
  verifyLevel,
  type WarLevelData,
} from "./logic";
import { levelConfig } from "./levels";

describe("war-of-survivors logic", () => {
  it("keeps the seeded RNG deterministic and bounded", () => {
    const a = rng(1234);
    const b = rng(1234);
    const first = [a(), a(), a(), a()];
    const second = [b(), b(), b(), b()];
    expect(first).toEqual(second);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(rng(1)()).not.toBe(rng(2)());
  });

  it("builds the same party for the same level seed", () => {
    const first = makeParty(42);
    const second = makeParty(42);
    expect(first).toEqual(second);
    expect(first).toHaveLength(3);
    for (const survivor of first) {
      expect(survivor.hp).toBeGreaterThanOrEqual(90);
      expect(survivor.hp).toBeLessThanOrEqual(100);
      expect(survivor.hunger).toBeGreaterThanOrEqual(20);
      expect(survivor.fatigue).toBeGreaterThanOrEqual(15);
      expect(survivor.alive).toBe(true);
      expect(survivor.action).toEqual({ type: "rest", zone: null });
    }
  });

  it("boards up windows with wood and heals with meds", () => {
    const st = createRunState(levelConfig(1), 1, ["human"]);
    st.inv.wood = 8;
    st.party[0]!.action = { type: "board", zone: null };
    const boarded = resolveDay(st).next;
    expect(boarded.security).toBe(1);
    expect(boarded.inv.wood).toBe(8 - BOARD_COST);

    const hurt = createRunState(levelConfig(1), 1, ["human"]);
    hurt.party[0]!.hp = 40;
    hurt.inv.meds = 2;
    hurt.party[0]!.action = { type: "heal", zone: null };
    const healed = resolveDay(hurt).next;
    expect(healed.party[0]!.hp).toBe(75);
    expect(healed.inv.meds).toBe(1);
  });

  it("repels a raid when defense matches the forecast", () => {
    const level: WarLevelData = { ...levelConfig(1), days: 2, raids: { 1: 10 } };
    const st = createRunState(level, 1, ["human"]);
    st.security = 1;
    const resolution = resolveDay(st);
    expect(resolution.report.some((line) => line.includes("repelled"))).toBe(true);
    expect(resolution.gain).toBe(15);
  });

  it("lets an overwhelming raid break in and tear supplies", () => {
    const level: WarLevelData = { ...levelConfig(1), days: 2, raids: { 1: 500 } };
    const st = createRunState(level, 1, ["human"]);
    const foodBefore = st.inv.food;
    const resolution = resolveDay(st);
    expect(resolution.report.some((line) => line.includes("broke in"))).toBe(true);
    expect(resolution.next.inv.food).toBeLessThan(foodBefore);
  });

  it("eats at dawn and drains exhausted survivors", () => {
    const st = createRunState(levelConfig(1), 1, ["human"]);
    const survivor = st.party[0]!;
    survivor.hunger = 90;
    survivor.fatigue = 90;
    survivor.action = { type: "guard", zone: null };
    st.inv.food = 5;
    const resolution = resolveDay(st);
    expect(resolution.next.inv.food).toBeLessThan(5);
    expect(resolution.report.some((line) => line.includes("ate"))).toBe(true);
    expect(resolution.report.some((line) => line.includes("exhausted"))).toBe(true);
  });

  it("ends the run when the last day passes or the whole party falls", () => {
    const lastDay: WarLevelData = { ...levelConfig(1), days: 1, raids: { 1: 0 } };
    const won = resolveDay(createRunState(lastDay, 1, ["human"])).next;
    expect(won.phase).toBe("won");
    expect(won.day).toBe(2);

    const doomed = createRunState(levelConfig(1), 1, ["human"]);
    doomed.inv.food = 0;
    for (const survivor of doomed.party) {
      survivor.hp = 1;
      survivor.hunger = 100;
    }
    const lost = resolveDay(doomed).next;
    expect(lost.phase).toBe("lost");
    expect(lost.party.every((survivor) => !survivor.alive)).toBe(true);
  });

  it("keeps everyone alive in god mode", () => {
    const st = createRunState(levelConfig(1), 1, ["human"]);
    st.inv.food = 0;
    for (const survivor of st.party) {
      survivor.hp = 1;
      survivor.hunger = 100;
    }
    const next = resolveDay(st, { god: true }).next;
    expect(next.phase).toBe("play");
    expect(next.party.every((survivor) => survivor.alive && survivor.hp >= 1)).toBe(true);
  });

  it("wins level 1 with the reference policy and never mutates static data", () => {
    const level = levelConfig(1);
    const snapshot = JSON.parse(JSON.stringify(level)) as WarLevelData;
    expect(verifyLevel(level)).toBe(true);
    expect(simPolicy(level, 0).phase).toBe("won");
    const run = newGame(level, 1, ["human"]);
    expect(level).toEqual(snapshot);
    expect(run.level).not.toBe(level);
    expect(run.level).toEqual(level);
  });

  it("scores the day for the active seat and defends with guards and boards", () => {
    const st = createRunState(levelConfig(1), 1, ["human"]);
    expect(scoreOf(st)).toBe(0);
    st.security = 2;
    st.party[0]!.action = { type: "guard", zone: null };
    expect(estimateDefense(st)).toBe(2 * BOARD_DEF + 26);
    const resolution = resolveDay(st);
    expect(scoreOf(resolution.next)).toBe(resolution.gain);
    expect(resolution.next.security).toBeLessThanOrEqual(MAX_BOARDS);
  });

  it("suggests a legal hint and accepts only well-formed levels", () => {
    const st = createRunState(levelConfig(3), 3, ["human"]);
    const hint = hintFor(st);
    expect(hint).not.toBeNull();
    if (hint) {
      expect(ACTS).toContain(hint.action.type);
      expect(hint.text.length).toBeGreaterThan(0);
      if (hint.action.type === "scavenge") {
        expect(Object.keys(ZONES)).toContain(hint.action.zone ?? "market");
      }
    }
    expect(levelProblems(levelConfig(1))).toEqual([]);
  });
});
