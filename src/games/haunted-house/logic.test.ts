import { describe, expect, it } from "vitest";
import {
  CLUE_KINDS,
  buildAdj,
  codeOf,
  genLevel,
  ghostWaypoints,
  isSolvable,
  makeLevel,
  mulberry32,
  reachableRooms,
  roomAt,
  shortestPath,
} from "./logic";
import { getLevelDef, hauntedHouseCampaign } from "./levels";

describe("haunted-house logic", () => {
  it("keeps mulberry32 deterministic", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    for (let i = 0; i < 20; i += 1) expect(a()).toBe(b());
  });

  it("builds a four-floor house with a foyer, exit and all clues", () => {
    const house = makeLevel(getLevelDef(1));
    expect(house.floors).toHaveLength(4);
    const foyer = house.rooms.find((room) => room.type === "Foyer");
    expect(foyer).toBeTruthy();
    expect(house.spawn.f).toBe(foyer?.f);
    expect(house.exit.f).toBe(2);
    expect(house.items.filter((item) => item.kind.startsWith("clue-"))).toHaveLength(4);
    expect(house.items.some((item) => item.kind === "key")).toBe(true);
    expect(house.items.some((item) => item.kind === "note")).toBe(true);
    expect(Object.keys(house.digits).sort()).toEqual([...CLUE_KINDS].sort());
  });

  it("keeps every static house finishable", () => {
    for (const level of hauntedHouseCampaign.levels) {
      const house = makeLevel(level.data);
      expect(isSolvable(house), level.id).toBe(true);
      const foyer = house.rooms.find((room) => room.type === "Foyer");
      expect(foyer, level.id).toBeTruthy();
      const reachable = reachableRooms(buildAdj(house, true), foyer?.id ?? "");
      expect(reachable.size, level.id).toBe(house.rooms.length);
    }
  });

  it("places the brass key outside the locked basement", () => {
    for (const level of hauntedHouseCampaign.levels) {
      const house = makeLevel(level.data);
      const key = house.items.find((item) => item.kind === "key");
      expect(key, level.id).toBeTruthy();
      expect(key?.f, level.id).not.toBe(3);
    }
  });

  it("generates the same house from the same seed", () => {
    const first = genLevel(getLevelDef(7));
    const second = genLevel(getLevelDef(7));
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("encodes the clue digits in journal order", () => {
    expect(codeOf({ books: 1, clock: 2, roses: 3, calendar: 4 })).toBe("1234");
    expect(CLUE_KINDS.join(",")).toBe("books,clock,roses,calendar");
  });

  it("finds room paths and ghost waypoints across floors", () => {
    const house = makeLevel(getLevelDef(10));
    const foyer = house.rooms.find((room) => room.type === "Foyer");
    expect(foyer).toBeTruthy();
    const target = roomAt(house, house.ghostSpawn.f, house.ghostSpawn.x);
    const path = shortestPath(buildAdj(house, true), foyer?.id ?? "", target.id);
    expect(path?.length ?? 0).toBeGreaterThan(1);
    const waypoints = ghostWaypoints(house, path ?? []);
    expect(waypoints.length).toBeGreaterThan(0);
    expect(waypoints.some((waypoint) => waypoint.t === "stair")).toBe(true);
  });
});
