import { describe, expect, it } from "vitest";
import {
  ALL_ACTS,
  BOARD_COST,
  BOARD_DEF,
  BUNKER_DEF,
  BUNKER_ROOMS,
  CAP,
  MAX_BOARDS,
  ZONES,
  bunkerCap,
  bunkerEventOn,
  bunkerReadiness,
  createRunState,
  estimateDefense,
  hasFacility,
  hintFor,
  levelProblems,
  makeParty,
  newGame,
  resolveDay,
  rng,
  sanitizeAction,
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
      expect(ALL_ACTS).toContain(hint.action.type);
      expect(hint.text.length).toBeGreaterThan(0);
      if (hint.action.type === "scavenge") {
        expect(Object.keys(ZONES)).toContain(hint.action.zone ?? "market");
      }
    }
    expect(levelProblems(levelConfig(1))).toEqual([]);
  });

  it("digs bunker rooms and builds facilities from supplies", () => {
    const digRun = createRunState(levelConfig(1), 1, ["human"]);
    digRun.party[0]!.action = { type: "dig", zone: null };
    const dug = resolveDay(digRun).next;
    expect(dug.bunker.rooms.filter((room) => room.dug)).toHaveLength(1);

    const buildRun = createRunState(levelConfig(1), 1, ["human"]);
    buildRun.bunker.rooms[0]!.dug = true;
    buildRun.inv.wood = 10;
    buildRun.party[0]!.action = { type: "build", zone: null, facility: "storage", room: 0 };
    const built = resolveDay(buildRun).next;
    expect(built.bunker.rooms[0]!.facility).toBe("storage");
    expect(built.inv.wood).toBe(10 - 3);
  });

  it("raises readiness from dug rooms, working facilities and stock", () => {
    const st = createRunState(levelConfig(1), 1, ["human"]);
    const before = bunkerReadiness(st);
    st.bunker.rooms[0]!.dug = true;
    const afterDig = bunkerReadiness(st);
    expect(afterDig).toBeGreaterThan(before);
    st.bunker.rooms[0]!.facility = "storage";
    expect(bunkerReadiness(st)).toBeGreaterThan(afterDig);
  });

  it("ignores damaged facilities until they are repaired", () => {
    const st = createRunState(levelConfig(1), 1, ["human"]);
    st.bunker.rooms[0] = { dug: true, facility: "generator", damaged: true, cache: false };
    expect(hasFacility(st, "generator")).toBe(false);
    expect(bunkerCap(st)).toBe(CAP);
    expect(estimateDefense(st)).toBe(0);
    st.bunker.rooms[0]!.damaged = false;
    expect(hasFacility(st, "generator")).toBe(true);
    expect(estimateDefense(st)).toBe(BUNKER_DEF);
  });

  it("scripts bunker events deterministically and keeps day one calm", () => {
    const level = levelConfig(4);
    expect(bunkerEventOn(level, 1)).toBe("calm");
    for (const day of [2, 3, 7, 9]) {
      expect(bunkerEventOn(level, day)).toBe(bunkerEventOn(level, day));
    }
  });

  it("sanitises bunker actions from the wire", () => {
    expect(
      sanitizeAction({ type: "build", zone: null, facility: "radio", room: 3 }),
    ).toEqual({ type: "build", zone: null, facility: "radio", room: 3 });
    expect(
      sanitizeAction({ type: "build", zone: null, facility: "pool" as never, room: 99 }),
    ).toEqual({ type: "build", zone: null, facility: null, room: BUNKER_ROOMS - 1 });
    expect(sanitizeAction({ type: "dig", zone: null, room: -5 })).toEqual({
      type: "dig",
      zone: null,
      room: 0,
    });
  });

  it("adds readiness defense on the invasion day", () => {
    const level: WarLevelData = { ...levelConfig(1), days: 1, raids: { 1: 5 } };
    const st = createRunState(level, 1, ["human"]);
    expect(bunkerReadiness(st)).toBeGreaterThan(0);
    const resolution = resolveDay(st);
    expect(resolution.report.some((line) => line.includes("invasion"))).toBe(true);
  });

  it("grows food with a farm and softens dawn fatigue with a bed", () => {
    const farmed = createRunState(levelConfig(1), 1, ["human"]);
    farmed.bunker.rooms[0] = { dug: true, facility: "farm", damaged: false, cache: false };
    const farmReport = resolveDay(farmed).next.report;
    expect(farmReport.some((line) => line.includes("farm added"))).toBe(true);

    const bedded = createRunState(levelConfig(1), 1, ["human"]);
    const plain = createRunState(levelConfig(1), 1, ["human"]);
    bedded.bunker.rooms[0] = { dug: true, facility: "bed", damaged: false, cache: false };
    bedded.party[0]!.fatigue = 90;
    plain.party[0]!.fatigue = 90;
    const rested = resolveDay(bedded).next;
    const tired = resolveDay(plain).next;
    expect(rested.party[0]!.fatigue).toBeLessThan(tired.party[0]!.fatigue);
  });
});
