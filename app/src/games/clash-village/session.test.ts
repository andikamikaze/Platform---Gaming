import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClashVillageSession, STORAGE_KEY } from "./session";

function makeStorage(): Storage {
  const map = new Map<string, string>();
  const storage = {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
  return storage as unknown as Storage;
}

describe("clash-village session", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", makeStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not emit HUD or result events from the constructor", () => {
    const onHud = vi.fn();
    const onResult = vi.fn();
    const session = new ClashVillageSession({ onHud, onResult });
    expect(session.state.phase).toBe("build");
    expect(onHud).not.toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
  });

  it("seeds the starter villages and runs a raid through to the next round", () => {
    const session = new ClashVillageSession({});
    expect(session.layout.buildings.length).toBeGreaterThan(0);
    session.startAttack();
    expect(session.state.phase).toBe("attack");
    expect(session.state.enemy).not.toBeNull();
    expect(session.state.battle).not.toBeNull();
    session.endAttack();
    expect(session.state.phase).toBe("final");
    expect(session.state.lastResult?.kind).toBe("attack");
    const round = session.state.round;
    session.toBuild();
    expect(session.state.phase).toBe("build");
    expect(session.state.round).toBe(round + 1);
  });

  it("saves progress under the gamespace.v2 key and reloads it", () => {
    const session = new ClashVillageSession({});
    session.state.mission = 7;
    session.state.round = 3;
    session.save();
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).toContain('"mission":7');
    const reloaded = new ClashVillageSession({});
    expect(reloaded.state.mission).toBe(7);
    expect(reloaded.state.round).toBe(3);
    expect(reloaded.layout.buildings.length).toBeGreaterThan(0);
  });

  it("ignores legacy campaign keys", () => {
    localStorage.setItem("cv_campaign_v3", JSON.stringify({ mission: 99, round: 12 }));
    const session = new ClashVillageSession({});
    expect(session.state.mission).toBe(1);
    expect(session.state.round).toBe(1);
  });

  it("builds, trains and undoes", () => {
    const session = new ClashVillageSession({});
    session.state.gold = 100000;
    session.state.elixir = 100000;
    const before = session.layout.buildings.length;
    const placed = session.placeBuilding("wall", 0, 0);
    expect(placed.ok).toBe(true);
    expect(session.layout.buildings.length).toBe(before + 1);
    expect(session.trainTroop("barb").ok).toBe(true);
    expect(session.armyTotal).toBe(1);
    expect(session.undo()).toBe(true);
    expect(session.armyTotal).toBe(0);
    expect(session.undo()).toBe(true);
    expect(session.layout.buildings.length).toBe(before);
    expect(session.redo()).toBe(true);
    expect(session.layout.buildings.length).toBe(before + 1);
  });

  it("restarts the campaign", () => {
    const session = new ClashVillageSession({});
    session.state.mission = 9;
    session.state.round = 4;
    session.restart();
    expect(session.state.mission).toBe(1);
    expect(session.state.round).toBe(1);
    expect(session.state.phase).toBe("build");
  });
});
