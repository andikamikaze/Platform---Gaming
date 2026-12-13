import { describe, expect, it } from "vitest";
import {
  ACTION_MIN,
  FIDS,
  H,
  SURF,
  W,
  addRes,
  advance,
  applyCheat,
  botChoose,
  createInitialState,
  dayOf,
  describeAction,
  findPath,
  formatClock,
  hintAction,
  ready,
  smartCell,
  stepGame,
} from "./logic";
import { levelConfig } from "./levels";

describe("bunker-prepper logic", () => {
  it("builds the same map for the same level and seed", () => {
    const level = levelConfig(10);
    const first = createInitialState(level, 10, 12345);
    const second = createInitialState(level, 10, 12345);
    expect(first).toEqual(second);
    expect(first.min).toBe(360);
    expect(first.deadline).toBe(level.days * 1440 + 360);
    expect(first.players).toHaveLength(2);
  });

  it("lays out the surface, houses and underground", () => {
    const st = createInitialState(levelConfig(1), 1, 1);
    expect(st.grid).toHaveLength(H);
    expect(st.grid[0]).toHaveLength(W);
    expect(st.grid[0]?.[0]).toBe("sky");
    expect(st.grid[SURF]?.[0]).toBe("yard");
    expect(st.grid[SURF]?.[3]).toBe("house");
    expect(st.grid[SURF + 1]?.[0]).toBe("soil");
  });

  it("finds walkable paths and refuses soil", () => {
    const st = createInitialState(levelConfig(1), 1, 2);
    expect(findPath(st.grid, { x: 3, y: SURF }, { x: 3, y: SURF })).toEqual([]);
    const path = findPath(st.grid, { x: 3, y: SURF }, { x: 6, y: SURF });
    expect(path).not.toBeNull();
    expect(path).toHaveLength(3);
    expect(findPath(st.grid, { x: 3, y: SURF }, { x: 3, y: SURF + 1 })).toBeNull();
  });

  it("computes readiness and respects storage capacity", () => {
    const st = createInitialState(levelConfig(4), 4, 3);
    const player = st.players[0];
    expect(ready(player, st.targets, st.digTarget)).toBe(0);
    player.dug = st.digTarget;
    for (const facility of FIDS) player.facil[facility] = 1;
    player.inv = { ...st.targets };
    expect(ready(player, st.targets, st.digTarget)).toBe(100);

    player.facil.storage = 0;
    player.inv.wood = 20;
    expect(addRes(player, "wood", 10)).toBe(4);
    expect(player.inv.wood).toBe(24);
    player.facil.storage = 1;
    expect(addRes(player, "wood", 10)).toBe(10);
    expect(player.inv.wood).toBe(34);
  });

  it("ticks the day script and advances the clock", () => {
    const st = createInitialState(levelConfig(1), 1, 7);
    const before = st.eventIndex;
    advance(st, 1440);
    expect(st.min).toBe(360 + 1440);
    expect(st.eventIndex).toBe(before + 1);
    expect(st.event).not.toBe("");
    expect(dayOf(st.min)).toBe(2);
    expect(formatClock(st.min)).toMatch(/^\d\d:\d\d$/);
  });

  it("digs an adjacent soil cell", () => {
    const st = createInitialState(levelConfig(1), 1, 9);
    const player = st.players[0];
    player.px = 6;
    player.py = SURF;
    const result = smartCell(st, 0, 6, SURF + 1);
    expect(result.ok, result.msg).toBe(true);
    expect(st.grid[SURF + 1]?.[6]).toBe("room");
    expect(player.dug).toBe(1);
    expect(st.owners["6,4"]).toBe(0);
    expect(st.turn).toBe(1);
  });

  it("lets the bot take a legal action", () => {
    const st = createInitialState(levelConfig(5), 5, 42);
    st.turn = 1;
    const action = botChoose(st, 1);
    const result = stepGame(st, action, 1);
    expect(result.ok, `${action.type}: ${result.msg}`).toBe(true);
  });

  it("applies cheats and flags the run", () => {
    const st = createInitialState(levelConfig(1), 1, 11);
    const player = st.players[0];
    const wood = player.inv.wood;
    const result = applyCheat(st, 0, "res");
    expect(result.ok).toBe(true);
    expect(st.cheated).toBe(true);
    expect(player.inv.wood).toBe(Math.min(99, wood + 12));
  });

  it("suggests a hint for the current level", () => {
    const st = createInitialState(levelConfig(1), 1, 3);
    const action = hintAction(st, 0);
    expect(describeAction(action).length).toBeGreaterThan(0);
  });

  it("finishes a full bot race before the deadline", () => {
    const st = createInitialState(levelConfig(3), 3, 77);
    let steps = 0;
    while (!st.over && steps < 4000) {
      steps += 1;
      const actor = st.turn;
      const action = botChoose(st, actor);
      const result = stepGame(st, action, actor);
      if (!result.ok) {
        const fallback = stepGame(st, { type: "rest" }, actor);
        expect(fallback.ok, result.msg).toBe(true);
      }
    }
    expect(st.over).toBe(true);
    expect(st.min).toBeLessThanOrEqual(st.deadline + 360);
    expect(st.min).toBeGreaterThan(360);
    expect(st.min % ACTION_MIN).toBe(0);
  });
});
