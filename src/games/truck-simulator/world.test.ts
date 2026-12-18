import { describe, expect, it } from "vitest";
import {
  buildWorld,
  dockScore,
  getWorld,
  nodeKey,
  pointInDock,
  poiById,
  poisOfKind,
  routeBetween,
  type World,
} from "./world";

function bfsReach(world: World, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  let start: string | null = null;
  let goal: string | null = null;
  let bestA = Infinity;
  let bestB = Infinity;
  for (const node of world.graph.values()) {
    const da = Math.hypot(node.x - from.x, node.y - from.y);
    const db = Math.hypot(node.x - to.x, node.y - to.y);
    if (da < bestA) {
      bestA = da;
      start = node.id;
    }
    if (db < bestB) {
      bestB = db;
      goal = node.id;
    }
  }
  if (!start || !goal) return false;
  const seen = new Set<string>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (id === goal) return true;
    const node = world.graph.get(id);
    if (!node) continue;
    for (const edge of node.edges) {
      if (!seen.has(edge.to)) {
        seen.add(edge.to);
        queue.push(edge.to);
      }
    }
  }
  return false;
}

describe("truck-simulator world", () => {
  it("builds deterministically", () => {
    const a = buildWorld();
    const b = buildWorld();
    expect(a.roads.length).toBe(b.roads.length);
    expect(a.buildings.length).toBe(b.buildings.length);
    expect(a.pois.map((p) => p.id)).toEqual(b.pois.map((p) => p.id));
    expect(a.graph.size).toBe(b.graph.size);
  });

  it("contains every handcrafted facility", () => {
    const world = getWorld();
    for (const kind of ["warehouse", "industry", "fuel", "rest", "workshop", "dealer", "toll", "weigh", "depot"] as const) {
      expect(poisOfKind(world, kind).length, kind).toBeGreaterThan(0);
    }
    expect(poiById(world, "depot-baruna")).not.toBeNull();
    expect(world.roads.length).toBeGreaterThan(10);
    expect(world.buildings.length).toBeGreaterThan(60);
  });

  it("connects all three cities by road", () => {
    const world = getWorld();
    expect(bfsReach(world, { x: 1900, y: 5700 }, { x: 6300, y: 3200 })).toBe(true);
    expect(bfsReach(world, { x: 6300, y: 3200 }, { x: 10100, y: 1900 })).toBe(true);
    expect(bfsReach(world, { x: 1900, y: 5700 }, { x: 10100, y: 1900 })).toBe(true);
  });

  it("routes from every warehouse to an industry", () => {
    const world = getWorld();
    const warehouses = poisOfKind(world, "warehouse");
    const industries = poisOfKind(world, "industry");
    expect(warehouses.length).toBeGreaterThan(2);
    for (const from of warehouses) {
      const to = industries[0]!;
      const route = routeBetween(world, { x: from.x, y: from.y }, { x: to.x, y: to.y });
      expect(route, `${from.id} -> ${to.id}`).not.toBeNull();
      if (route) {
        expect(route.length).toBeGreaterThan(500);
        expect(route.points.length).toBeGreaterThan(2);
        expect(route.timeSec).toBeGreaterThan(0);
      }
    }
  });

  it("gives warehouses and industries a clear loading bay", () => {
    const world = getWorld();
    for (const poi of world.pois) {
      if (poi.kind !== "warehouse" && poi.kind !== "industry" && poi.kind !== "depot") continue;
      expect(poi.dock, poi.id).toBeDefined();
      const dock = poi.dock!;
      expect(pointInDock(dock, { x: dock.x, y: dock.y })).toBe(true);
      const blockers = world.buildings.filter((b) => {
        const nx = Math.max(b.x, Math.min(dock.x, b.x + b.w));
        const ny = Math.max(b.y, Math.min(dock.y, b.y + b.h));
        return (dock.x - nx) ** 2 + (dock.y - ny) ** 2 < 1.5 * 1.5;
      });
      expect(blockers, `${poi.id} dock blocked: ${JSON.stringify(blockers)}`).toEqual([]);
      expect(dockScore(dock, { x: dock.x, y: dock.y }, dock.angle)).toBeGreaterThan(0.9);
      expect(dockScore(dock, { x: dock.x, y: dock.y }, dock.angle)).toBeGreaterThan(
        dockScore(dock, { x: dock.x, y: dock.y }, dock.angle + Math.PI / 2),
      );
    }
  });

  it("places facilities near a road", () => {
    const world = getWorld();
    for (const poi of world.pois) {
      const route = routeBetween(world, { x: poi.x, y: poi.y }, { x: poi.x + 10, y: poi.y + 10 });
      expect(route, poi.id).not.toBeNull();
    }
  });

  it("populates the blocks around every depot", () => {
    const world = getWorld();
    for (const poi of poisOfKind(world, "depot")) {
      const near = world.buildings.filter(
        (b) => Math.hypot(b.x + b.w / 2 - poi.x, b.y + b.h / 2 - poi.y) < 700,
      );
      expect(near.length, poi.id).toBeGreaterThan(2);
    }
  });

  it("shares graph nodes at coincident coordinates", () => {
    expect(nodeKey(10, 20)).toBe(nodeKey(10, 20));
    expect(nodeKey(10, 20)).not.toBe(nodeKey(11, 20));
  });
});
