import { describe, expect, it } from "vitest";
import {
  type OnlineWarAction,
  type OnlineWarState,
  applyOnlineWar,
  createOnlineWarState,
  deserializeOnlineWar,
  isOnlineWarAction,
  levelForCode,
  resolveOnlineDay,
  serializeOnlineWar,
} from "./online";

function firstAliveId(state: OnlineWarState): string {
  const survivor = state.war.party.find((member) => member.alive);
  if (!survivor) throw new Error("The opening party should have a living survivor.");
  return survivor.id;
}

describe("war-of-survivors online rules", () => {
  it("builds the same serialisable opening state for the same level", () => {
    const first = createOnlineWarState(7, 1);
    const second = createOnlineWarState(7, 1);
    expect(serializeOnlineWar(first)).toBe(serializeOnlineWar(second));
    expect(first.war.seats).toEqual(["P1", "P2"]);
    expect(first.ended).toEqual([false, false]);
    expect(first.turn).toBe(0);
    expect(first.round).toBe(1);
    expect(first.over).toBe(false);
    expect(deserializeOnlineWar(serializeOnlineWar(first))).toEqual(first);
    expect(createOnlineWarState(8, 1).war.levelNum).toBe(8);
    expect(first.war.levelNum).toBe(7);
  });

  it("picks the scenario from the room code deterministically", () => {
    for (const code of ["TEST01", "ABCDEF", ""]) {
      const level = levelForCode(code);
      expect(levelForCode(code)).toBe(level);
      expect(level).toBeGreaterThanOrEqual(1);
      expect(level).toBeLessThanOrEqual(100);
    }
  });

  it("assigns an action without mutating the previous state", () => {
    const start = createOnlineWarState(1);
    const pid = firstAliveId(start);
    const result = applyOnlineWar(start, 0, {
      type: "assign",
      pid,
      action: { type: "guard", zone: null },
    });
    expect(result.error).toBeUndefined();
    expect(result.state.war.party.find((member) => member.id === pid)?.action).toEqual({
      type: "guard",
      zone: null,
    });
    expect(start.war.party.find((member) => member.id === pid)?.action).toEqual({
      type: "rest",
      zone: null,
    });
    expect(result.state.war).not.toBe(start.war);
  });

  it("rejects unknown survivors, malformed actions and ended seats", () => {
    const start = createOnlineWarState(1);
    const pid = firstAliveId(start);
    expect(
      applyOnlineWar(start, 0, { type: "assign", pid: "nobody", action: { type: "rest", zone: null } })
        .error,
    ).toBeDefined();

    const malformed = {
      type: "assign",
      pid,
      action: { type: "dance", zone: null },
    } as unknown as OnlineWarAction;
    expect(applyOnlineWar(start, 0, malformed).error).toBeDefined();
    expect(applyOnlineWar(start, 9, { type: "end" }).error).toBeDefined();

    const ended = applyOnlineWar(start, 0, { type: "end" }).state;
    expect(
      applyOnlineWar(ended, 0, { type: "assign", pid, action: { type: "rest", zone: null } }).error,
    ).toBeDefined();
  });

  it("resolves the day only after both seats are ready", () => {
    const start = createOnlineWarState(1);
    const first = applyOnlineWar(start, 0, { type: "end" });
    expect(first.error).toBeUndefined();
    expect(first.state.war.day).toBe(start.war.day);
    expect(first.state.ended).toEqual([true, false]);
    expect(first.state.turn).toBe(1);

    const second = applyOnlineWar(first.state, 1, { type: "end" });
    expect(second.error).toBeUndefined();
    expect(second.state.war.day).toBe(start.war.day + 1);
    expect(second.state.ended).toEqual([false, false]);
    expect(second.state.turn).toBe(0);
    expect(second.state.round).toBe(second.state.war.day);
    expect(second.state.war.log.length).toBeGreaterThan(0);
    expect(second.state.scores).toEqual([
      second.state.war.scores.P1 ?? 0,
      second.state.war.scores.P2 ?? 0,
    ]);
  });

  it("steps a day deterministically with the seeded host RNG", () => {
    const start = createOnlineWarState(5);
    const first = resolveOnlineDay(start);
    const second = resolveOnlineDay(start);
    expect(serializeOnlineWar(first)).toBe(serializeOnlineWar(second));
    expect(start.war.day).toBe(1);
    expect(first.war.day).toBe(2);
  });

  it("marks the run over and allows a rematch only afterwards", () => {
    const start = createOnlineWarState(1);
    expect(applyOnlineWar(start, 0, { type: "rematch" }).error).toBeDefined();

    const lost: OnlineWarState = { ...start, over: true, war: { ...start.war, phase: "lost" } };
    const retry = applyOnlineWar(lost, 0, { type: "rematch" });
    expect(retry.error).toBeUndefined();
    expect(retry.state.round).toBe(2);
    expect(retry.state.war.phase).toBe("play");
    expect(retry.state.war.day).toBe(1);
    expect(retry.state.war.levelNum).toBe(start.war.levelNum);

    const won: OnlineWarState = { ...start, over: true, war: { ...start.war, phase: "won" } };
    const next = applyOnlineWar(won, 0, { type: "rematch" });
    expect(next.state.war.levelNum).toBe(start.war.levelNum + 1);
  });

  it("rejects malformed snapshots", () => {
    expect(() => deserializeOnlineWar(42)).toThrow();
    expect(() => deserializeOnlineWar("not json")).toThrow();
    expect(() => deserializeOnlineWar("{}")).toThrow();
  });

  it("validates wire actions", () => {
    expect(isOnlineWarAction({ type: "end" })).toBe(true);
    expect(
      isOnlineWarAction({ type: "assign", pid: "marko", action: { type: "rest", zone: null } }),
    ).toBe(true);
    expect(
      isOnlineWarAction({ type: "assign", pid: "marko", action: { type: "dance" } }),
    ).toBe(false);
    expect(isOnlineWarAction(null)).toBe(false);
  });

  it("carries bunker actions and state across the wire", () => {
    const start = createOnlineWarState(1);
    const pid = firstAliveId(start);
    const result = applyOnlineWar(start, 0, {
      type: "assign",
      pid,
      action: { type: "dig", zone: null, room: 0 },
    });
    expect(result.error).toBeUndefined();
    expect(result.state.war.party.find((member) => member.id === pid)?.action).toEqual({
      type: "dig",
      zone: null,
      room: 0,
    });
    const roundTrip = deserializeOnlineWar(serializeOnlineWar(result.state));
    expect(roundTrip.war.bunker.rooms).toHaveLength(6);
    expect(roundTrip.war.bunker.scouted).toBe(false);

    expect(
      isOnlineWarAction({
        type: "assign",
        pid,
        action: { type: "build", zone: null, facility: "farm", room: 2 },
      }),
    ).toBe(true);
    expect(
      isOnlineWarAction({
        type: "assign",
        pid,
        action: { type: "build", zone: null, facility: "pool", room: 2 },
      }),
    ).toBe(false);
    expect(
      isOnlineWarAction({
        type: "assign",
        pid,
        action: { type: "dig", zone: null, room: 99 },
      }),
    ).toBe(false);
  });
});
