import { describe, expect, it } from "vitest";
import { varyIslandLayout } from "./layout";
import { levelConfig } from "./levels";
import { IH, IW, islandProblems, mapFromLevelDef, tileAt, validateMap } from "./logic";
import { LostIslandSession } from "./session";

function reshaped(original: ReturnType<typeof levelConfig>, varied: ReturnType<typeof levelConfig>): boolean {
  return varied.grid.some((row, y) => row.some((tile, x) => tile !== original.grid[y]?.[x]));
}

describe("lost-island layout variation", () => {
  it("is deterministic per level and seed", () => {
    for (const index of [1, 2, 3, 17, 42, 99, 100]) {
      const a = varyIslandLayout(levelConfig(index), index);
      const b = varyIslandLayout(levelConfig(index), index);
      expect(a.grid).toEqual(b.grid);
      const seededA = varyIslandLayout(levelConfig(index), index, 7);
      const seededB = varyIslandLayout(levelConfig(index), index, 7);
      expect(seededA.grid).toEqual(seededB.grid);
    }
  });

  it("reshapes differently for different layout seeds", () => {
    let different = 0;
    for (let index = 1; index <= 100; index += 1) {
      const a = varyIslandLayout(levelConfig(index), index, 1);
      const b = varyIslandLayout(levelConfig(index), index, 2);
      if (a.grid.some((row, y) => row.some((tile, x) => tile !== b.grid[y]?.[x]))) different += 1;
    }
    // The "new island" cheat advances the seed; most levels must respond.
    expect(different).toBeGreaterThan(20);
  });

  it("keeps landmarks, loot and solvability on all 100 campaign levels", () => {
    let changed = 0;
    for (let index = 1; index <= 100; index += 1) {
      const original = levelConfig(index);
      const varied = varyIslandLayout(original, index);
      const originalOk = validateMap(mapFromLevelDef(original));

      for (const spawn of original.spawns) {
        const x = spawn[0] ?? 0;
        const y = spawn[1] ?? 0;
        expect(tileAt(varied.grid, x, y), `spawn ${x},${y} level ${index}`).toBe(
          tileAt(original.grid, x, y),
        );
      }
      for (const [name, point] of [
        ["wreck", original.wreck],
        ["cave", original.cave],
        ["heli", original.heli],
        ["barrier", [original.barrier.x, original.barrier.y] as const],
      ] as const) {
        expect(tileAt(varied.grid, point[0], point[1]), `${name} level ${index}`).toBe(
          tileAt(original.grid, point[0], point[1]),
        );
      }
      for (const key of Object.keys(original.loot)) {
        const [xs, ys] = key.split(",");
        const x = Number(xs);
        const y = Number(ys);
        expect(tileAt(varied.grid, x, y), `loot ${key} level ${index}`).toBe(
          tileAt(original.grid, x, y),
        );
      }

      expect(islandProblems(varied), `structure level ${index}`).toEqual([]);
      if (originalOk) {
        expect(validateMap(mapFromLevelDef(varied)), `resources level ${index}`).toBe(true);
      } else {
        // Never reshape what the campaign's own proof cannot finish.
        expect(varied.grid, `unsound original level ${index}`).toEqual(original.grid);
      }
      if (reshaped(original, varied)) changed += 1;
    }
    // The pass must really vary the campaign, not no-op on most levels.
    expect(changed).toBeGreaterThan(40);
  });

  it("also reshapes endless islands without breaking them", () => {
    for (const index of [101, 105, 110, 120]) {
      const varied = varyIslandLayout(levelConfig(index), index);
      expect(islandProblems(varied)).toEqual([]);
      expect(validateMap(mapFromLevelDef(varied))).toBe(true);
    }
  });

  it("keeps the grid inside the island bounds", () => {
    const varied = varyIslandLayout(levelConfig(1), 1);
    expect(varied.grid).toHaveLength(IH);
    for (const row of varied.grid) expect(row).toHaveLength(IW);
  });

  it("the new island cheat really rebuilds the map", () => {
    const session = new LostIslandSession();
    const before = session.state.map.grid.map((row) => row.join(",")).join("|");
    session.applyCheatAction("newmap");
    const after = session.state.map.grid.map((row) => row.join(",")).join("|");
    expect(after).not.toBe(before);
    expect(validateMap(session.state.map)).toBe(true);
  });
});
