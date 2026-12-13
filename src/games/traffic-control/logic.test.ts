import { describe, expect, it } from "vitest";
import {
  LANE_KEYS,
  VIEW_H,
  VIEW_W,
  demandStars,
  generateEndlessLevel,
  hintFor,
  lanesFor,
  longestQueue,
  makeState,
  mapFromDef,
  mayEnter,
  mulberry32,
  queueCounts,
  stepSim,
  stepSpawns,
  switchLights,
  toLine,
  validateMap,
  validateTrafficLevel,
} from "./logic";
import { levelConfig } from "./levels";

function levelOne() {
  return mapFromDef(levelConfig(1), 1);
}

describe("traffic control rules", () => {
  it("derives the same lane geometry as the legacy intersection", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    expect(map.w).toBe(VIEW_W);
    expect(map.h).toBe(VIEW_H);
    expect(lanes.sb.pos).toBe(473);
    expect(lanes.sb.stop).toBe(319);
    expect(lanes.nb.stop).toBe(489);
    expect(lanes.wb.stop).toBe(592);
    expect(lanes.eb.stop).toBe(422);
    expect(lanes.sb.dir).toBe(1);
    expect(lanes.nb.dir).toBe(-1);
    expect(lanes.wb.dir).toBe(-1);
    expect(lanes.eb.dir).toBe(1);
  });

  it("stops a car before the stop line while its axis is red", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    state.green = "ns";
    const lane = lanes.wb;
    state.cars.push({ id: 1, lane: "wb", p: lane.stop + 20, v: map.cruise, runner: false });
    for (let i = 0; i < 240; i += 1) stepSim(state, map, lanes, 60);
    const car = state.cars[0];
    expect(car).toBeDefined();
    if (car) {
      expect(toLine(car, lane)).toBeGreaterThan(-2);
      expect(car.v).toBeLessThan(5);
    }
  });

  it("lets a committed car clear the junction even on red", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    state.green = "ew";
    const lane = lanes.sb;
    state.cars.push({ id: 1, lane: "sb", p: lane.stop + 6, v: map.cruise, runner: false });
    const before = state.cars[0]?.p ?? 0;
    for (let i = 0; i < 60; i += 1) stepSim(state, map, lanes, 60);
    const car = state.cars[0];
    expect(car).toBeDefined();
    if (car) {
      expect(car.p).toBeGreaterThan(before);
      expect(toLine(car, lane)).toBeLessThan(-4);
    }
  });

  it("switches through a yellow phase before the other axis turns green", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    expect(state.green).toBe("ns");
    expect(switchLights(state, map, lanes)).toBe(true);
    expect(state.yellow).toBe(map.yellow);
    expect(switchLights(state, map, lanes)).toBe(false);
    stepSim(state, map, lanes, map.yellow + 20);
    expect(state.yellow).toBe(0);
    expect(state.green).toBe("ew");
  });

  it("marks the closest fast car as a yellow runner", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    const lane = lanes.sb;
    state.cars.push({ id: 1, lane: "sb", p: lane.stop - 40, v: map.cruise, runner: false });
    state.cars.push({ id: 2, lane: "sb", p: lane.stop - 90, v: map.cruise, runner: false });
    switchLights(state, map, lanes);
    expect(state.cars.find((car) => car.id === 1)?.runner).toBe(true);
    expect(state.cars.find((car) => car.id === 2)?.runner).toBe(false);
  });

  it("keeps red cars out during yellow unless they are runners", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    state.yellow = 500;
    const plain = { id: 1, lane: "sb" as const, p: lanes.sb.stop - 30, v: map.cruise, runner: false };
    const runner = { id: 2, lane: "sb" as const, p: lanes.sb.stop - 30, v: map.cruise, runner: true };
    expect(mayEnter(state, plain, lanes.sb)).toBe(false);
    expect(mayEnter(state, runner, lanes.sb)).toBe(true);
    state.green = "ew";
    expect(mayEnter(state, plain, lanes.sb)).toBe(false);
  });

  it("flags a crash when two crossing cars overlap", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    // Both fronts sit on the sb x wb crossing point.
    state.cars.push({ id: 1, lane: "sb", p: lanes.wb.pos, v: map.cruise, runner: false });
    state.cars.push({ id: 2, lane: "wb", p: lanes.sb.pos, v: map.cruise, runner: false });
    stepSim(state, map, lanes, 60);
    expect(state.crash).toBe(true);
    expect(state.crashPos).not.toBeNull();
  });

  it("ignores crashes in ghost mode", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    state.cheats.ghost = true;
    state.cars.push({ id: 1, lane: "sb", p: lanes.wb.pos, v: map.cruise, runner: false });
    state.cars.push({ id: 2, lane: "wb", p: lanes.sb.pos, v: map.cruise, runner: false });
    stepSim(state, map, lanes, 60);
    expect(state.crash).toBe(false);
  });

  it("flags gridlock when one approach fills up", () => {
    const map = { ...levelOne(), gridlock: 3 };
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    const lane = lanes.wb;
    for (let i = 0; i < 3; i += 1) {
      state.cars.push({ id: i + 1, lane: "wb", p: lane.stop + 40 + i * 80, v: 0, runner: false });
    }
    stepSim(state, map, lanes, 60);
    expect(state.gridlock).toBe(true);
    expect(state.jamLane).toBe("wb");
  });

  it("does not flag gridlock with the no-jam cheat", () => {
    const map = { ...levelOne(), gridlock: 3 };
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    state.cheats.noJam = true;
    const lane = lanes.wb;
    for (let i = 0; i < 3; i += 1) {
      state.cars.push({ id: i + 1, lane: "wb", p: lane.stop + 40 + i * 80, v: 0, runner: false });
    }
    stepSim(state, map, lanes, 60);
    expect(state.gridlock).toBe(false);
  });

  it("scores and removes cars that leave the map", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    state.cars.push({ id: 1, lane: "sb", p: VIEW_H + 70 + 34 + 1, v: 60, runner: false });
    stepSim(state, map, lanes, 60);
    expect(state.cars).toHaveLength(0);
    expect(state.passed).toBe(1);
    expect(state.scores[0]).toBe(1);
  });

  it("spawns deterministically from a seeded stream", () => {
    const map = levelOne();
    const run = (): string => {
      const lanes = lanesFor(map);
      const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
      const rng = mulberry32(1234);
      for (let i = 0; i < 400; i += 1) {
        stepSpawns(state, map, lanes, 60, rng);
        stepSim(state, map, lanes, 60);
      }
      return state.cars.map((car) => `${car.id}:${car.lane}:${car.p.toFixed(4)}`).join("|");
    };
    expect(run()).toBe(run());
  });

  it("counts queues and reports the longest approach", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "running", level: 1 });
    state.cars.push({ id: 1, lane: "sb", p: lanes.sb.stop - 30, v: 0, runner: false });
    state.cars.push({ id: 2, lane: "sb", p: lanes.sb.stop - 110, v: 0, runner: false });
    state.cars.push({ id: 3, lane: "nb", p: lanes.nb.stop + 50, v: 0, runner: false });
    const counts = queueCounts(state, lanes);
    expect(counts.sb).toBe(2);
    expect(counts.nb).toBe(1);
    expect(longestQueue(state, lanes)).toBe(2);
  });

  it("formats demand stars and lane keys like the legacy intro", () => {
    expect(LANE_KEYS).toEqual(["sb", "nb", "wb", "eb"]);
    expect(demandStars(levelOne())).toMatch(/^[\u25cf\u25cb]{3}$/);
  });

  it("recommends a hint without mutating the state", () => {
    const map = levelOne();
    const lanes = lanesFor(map);
    const state = makeState(map, { mode: "solo", phase: "intro", level: 1 });
    expect(hintFor(state, map, lanes).switchNow).toBe(false);
    state.phase = "running";
    const before = JSON.stringify(state);
    const hint = hintFor(state, map, lanes);
    expect(hint.text.length).toBeGreaterThan(0);
    expect(JSON.stringify(state)).toBe(before);
  });

  it("validates campaign payloads", () => {
    expect(validateTrafficLevel(levelConfig(1))).toEqual([]);
    expect(validateTrafficLevel(generateEndlessLevel(101))).toEqual([]);
    const base = levelConfig(1);
    expect(validateTrafficLevel({ ...base, roadW: -1 })).not.toEqual([]);
    expect(validateTrafficLevel({ ...base, target: 0 })).not.toEqual([]);
    expect(validateTrafficLevel({ ...base, gridlock: 0 })).not.toEqual([]);
    expect(validateTrafficLevel({ ...base, theme: 99 })).not.toEqual([]);
    expect(validateTrafficLevel({ ...base, bases: { sb: 0, nb: 1, wb: 1, eb: 1 } })).not.toEqual([]);
  });

  it("generates deterministic endless maps with the legacy seeded RNG", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(generateEndlessLevel(105)).not.toEqual(first);
    expect(validateTrafficLevel(first)).toEqual([]);
  });

  it("proves level 1 winnable and an overloaded map unwinnable", () => {
    expect(validateMap(levelOne())).toBe(true);
    const impossible = mapFromDef(
      {
        ...levelConfig(1),
        target: 9999,
        gridlock: 2,
        bases: { sb: 100, nb: 100, wb: 100, eb: 100 },
      },
      1,
    );
    expect(validateMap(impossible)).toBe(false);
  });

  it("uses a reproducible mulberry32 stream", () => {
    const a = mulberry32(99);
    const b = mulberry32(99);
    for (let i = 0; i < 6; i += 1) expect(a()).toBe(b());
  });
});
