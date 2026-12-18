import { describe, expect, it } from "vitest";
import { bumpTraffic, createTraffic, lightRed, spawnTraffic, stepTraffic, trafficBodies } from "./traffic";
import { getWorld } from "./world";

describe("traffic", () => {
  it("spawns cars on the road network around the player", () => {
    const world = getWorld();
    const traffic = createTraffic(7);
    const player = { x: 1900, y: 5700 };
    for (let i = 0; i < 12; i += 1) spawnTraffic(traffic, world, player, 200, 1200);
    expect(traffic.cars.length).toBeGreaterThan(0);
    for (const car of traffic.cars) {
      expect(Number.isFinite(car.x)).toBe(true);
      expect(Number.isFinite(car.y)).toBe(true);
      expect(Math.hypot(car.x - player.x, car.y - player.y)).toBeLessThan(1400);
    }
    expect(trafficBodies(traffic).length).toBe(traffic.cars.length);
  });

  it("moves cars and keeps them on the graph", () => {
    const world = getWorld();
    const traffic = createTraffic(11);
    const player = { x: 6300, y: 3200 };
    for (let i = 0; i < 10; i += 1) spawnTraffic(traffic, world, player, 200, 1000);
    const before = traffic.cars.map((c) => ({ x: c.x, y: c.y }));
    for (let i = 0; i < 120; i += 1) stepTraffic(traffic, world, player, 1 / 60, i / 60);
    expect(traffic.cars.length).toBeGreaterThan(0);
    const moved = traffic.cars.some((car, i) => {
      const b = before[i];
      return b ? Math.hypot(car.x - b.x, car.y - b.y) > 0.5 : false;
    });
    expect(moved).toBe(true);
    for (const car of traffic.cars) {
      expect(world.graph.has(car.from)).toBe(true);
      expect(world.graph.has(car.to)).toBe(true);
    }
  });

  it("despawns cars far from the player", () => {
    const world = getWorld();
    const traffic = createTraffic(3);
    spawnTraffic(traffic, world, { x: 1900, y: 5700 }, 200, 800);
    expect(traffic.cars.length).toBeGreaterThan(0);
    stepTraffic(traffic, world, { x: 11000, y: 1000 }, 1 / 60, 0, 1900);
    expect(traffic.cars.length).toBe(0);
  });

  it("bumps a car without losing it", () => {
    const world = getWorld();
    const traffic = createTraffic(5);
    spawnTraffic(traffic, world, { x: 1900, y: 5700 }, 200, 800);
    const car = traffic.cars[0]!;
    bumpTraffic(traffic, car.id, 8);
    expect(traffic.cars.find((c) => c.id === car.id)).toBeDefined();
  });

  it("alternates city traffic lights by axis", () => {
    const world = getWorld();
    const node = [...world.graph.values()].find(
      (n) => n.edges.length >= 3 && world.cities.some((c) => Math.hypot(c.x - n.x, c.y - n.y) < c.r),
    );
    if (!node) return;
    const edge = node.edges[0]!;
    const states = new Set<boolean>();
    for (let t = 0; t < 24; t += 1) states.add(lightRed(world, node, edge, t));
    expect(states.has(true)).toBe(true);
    expect(states.has(false)).toBe(true);
  });
});
