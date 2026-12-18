import { describe, expect, it } from "vitest";
import { WORLD, buildWorld, depthAt, isLand, nearestLand, nearestOnSegment, portInRange } from "./world";

describe("ship world", () => {
  it("builds the same archipelago every time", () => {
    const again = buildWorld();
    expect(again.islands.length).toBe(WORLD.islands.length);
    expect(again.ports.map((port) => [port.id, Math.round(port.basin.x), Math.round(port.basin.y)])).toEqual(
      WORLD.ports.map((port) => [port.id, Math.round(port.basin.x), Math.round(port.basin.y)]),
    );
    expect(again.islands[0]?.polygon[0]).toEqual(WORLD.islands[0]?.polygon[0]);
  });

  it("has six harbours, each with two berths in safe water", () => {
    expect(WORLD.ports.length).toBe(6);
    for (const port of WORLD.ports) {
      expect(port.berths.length).toBe(2);
      expect(isLand(WORLD, port.basin.x, port.basin.y)).toBe(false);
      expect(isLand(WORLD, port.approach.x, port.approach.y)).toBe(false);
      expect(depthAt(WORLD, port.basin.x, port.basin.y)).toBeGreaterThanOrEqual(10);
      for (const berth of port.berths) {
        expect(isLand(WORLD, berth.x, berth.y)).toBe(false);
        expect(depthAt(WORLD, berth.x, berth.y)).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("reports land inside islands and deep water far offshore", () => {
    const island = WORLD.islands[0]!;
    expect(isLand(WORLD, island.cx, island.cy)).toBe(true);
    expect(nearestLand(WORLD, island.cx, island.cy).inside).toBe(true);
    expect(depthAt(WORLD, island.cx, island.cy)).toBe(0);
    const open = { x: 2300, y: 2150 };
    expect(isLand(WORLD, open.x, open.y)).toBe(false);
    expect(depthAt(WORLD, open.x, open.y)).toBeGreaterThan(8);
  });

  it("shallows out toward the coast", () => {
    const island = WORLD.islands[2]!;
    const near = depthAt(WORLD, island.cx + island.r + 10, island.cy);
    const far = depthAt(WORLD, island.cx + island.r + 300, island.cy);
    expect(near).toBeLessThan(far);
  });

  it("finds ports by radio range", () => {
    const port = WORLD.ports[0]!;
    expect(portInRange(WORLD, port.basin.x, port.basin.y)?.id).toBe(port.id);
    expect(portInRange(WORLD, 2300, 2150)).toBeNull();
  });

  it("keeps the harbour approach lane clear of breakwaters", () => {
    for (const port of WORLD.ports) {
      for (const arm of port.breakwaters) {
        let closest = Infinity;
        for (let t = 0; t <= 1; t += 0.02) {
          const x = port.approach.x + (port.basin.x - port.approach.x) * t;
          const y = port.approach.y + (port.basin.y - port.approach.y) * t;
          closest = Math.min(closest, nearestOnSegment(arm.ax, arm.ay, arm.bx, arm.by, x, y).dist);
        }
        expect(closest).toBeGreaterThan(12);
      }
    }
  });
});
