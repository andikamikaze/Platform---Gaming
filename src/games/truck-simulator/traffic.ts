/*
 * Ambient traffic for Truck Simulator: vehicles that follow the road graph,
 * keep to the left (Indonesia), obey city traffic lights, queue behind each
 * other and respawn around the player. Pure simulation - the scene only draws
 * the returned positions.
 */
import { ROAD_LIMIT, ROAD_WIDTH } from "./world";
import { mulberry32 } from "./rng";
import type { GraphEdge, GraphNode, RoadKind, Vec, World } from "./world";

export type TrafficKind = "car" | "van" | "truck" | "bus";

export interface TrafficCar {
  id: number;
  from: string;
  to: string;
  /** Progress along the straight edge, 0..1. */
  t: number;
  x: number;
  y: number;
  heading: number;
  speed: number;
  cruise: number;
  kind: TrafficKind;
}

export interface TrafficState {
  cars: TrafficCar[];
  nextId: number;
  rand: () => number;
}

export function createTraffic(seed = 0x51ce): TrafficState {
  return { cars: [], nextId: 1, rand: mulberry32(seed) };
}

const KIND_SPEED: Record<TrafficKind, number> = { car: 17, van: 15, truck: 13, bus: 12 };
const KIND_RADIUS: Record<TrafficKind, number> = { car: 1.4, van: 1.6, truck: 2.2, bus: 2.4 };

type EdgeLike = { to: string; length: number; roadId: string; kind: RoadKind };

function edgeLimit(edge: EdgeLike): number {
  return (ROAD_LIMIT[edge.kind] * 1000) / 3600;
}

function laneOffset(kind: RoadKind): number {
  return Math.min(4, ROAD_WIDTH[kind] / 4);
}

/** True when this approach is stopped by a city traffic light. */
export function lightRed(world: World, node: GraphNode, edge: EdgeLike, clockSec: number): boolean {
  if (node.edges.length < 3) return false;
  const inCity = world.cities.some((c) => Math.hypot(c.x - node.x, c.y - node.y) < c.r);
  if (!inCity) return false;
  const target = world.graph.get(edge.to);
  if (!target) return false;
  const dx = Math.abs(target.x - node.x);
  const dy = Math.abs(target.y - node.y);
  const axis = dx >= dy ? 0 : 1;
  const cycle = clockSec % 24;
  const greenAxis = cycle < 11 ? 0 : cycle < 12 ? -1 : 1;
  return greenAxis !== axis && greenAxis !== -1;
}

function pickNext(state: TrafficState, node: GraphNode, from: string): GraphEdge {
  const options = node.edges.filter((e) => e.to !== from);
  const pool = options.length > 0 ? options : node.edges;
  const edge = pool[Math.floor(state.rand() * pool.length)] ?? node.edges[0];
  return edge!;
}

/** Spawns one car on a random road at a distance from the player. */
export function spawnTraffic(
  state: TrafficState,
  world: World,
  near: Vec,
  minDist = 500,
  maxDist = 1300,
): TrafficCar | null {
  const nodes = [...world.graph.values()].filter((n) => {
    const d = Math.hypot(n.x - near.x, n.y - near.y);
    return d >= minDist && d <= maxDist && n.edges.length > 0;
  });
  if (nodes.length === 0) return null;
  const node = nodes[Math.floor(state.rand() * nodes.length)];
  if (!node) return null;
  const edge = node.edges[Math.floor(state.rand() * node.edges.length)];
  if (!edge) return null;
  const roll = state.rand();
  const kind: TrafficKind = roll < 0.55 ? "car" : roll < 0.75 ? "van" : roll < 0.92 ? "truck" : "bus";
  const car: TrafficCar = {
    id: state.nextId++,
    from: node.id,
    to: edge.to,
    t: state.rand(),
    x: node.x,
    y: node.y,
    heading: 0,
    speed: KIND_SPEED[kind] * (0.6 + state.rand() * 0.4),
    cruise: KIND_SPEED[kind] * (0.75 + state.rand() * 0.35),
    kind,
  };
  state.cars.push(car);
  syncCar(world, car, edge.kind);
  return car;
}

function syncCar(world: World, car: TrafficCar, kind: RoadKind): void {
  const a = world.graph.get(car.from);
  const b = world.graph.get(car.to);
  if (!a || !b) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const offset = laneOffset(kind) + 0.8;
  // Left of travel direction (y-down screen space).
  car.x = a.x + dx * car.t + ny * offset;
  car.y = a.y + dy * car.t - nx * offset;
  car.heading = Math.atan2(dy, dx);
}

/**
 * Advances every car. Cars beyond `despawn` metres from the player are removed.
 */
export function stepTraffic(
  state: TrafficState,
  world: World,
  player: Vec,
  dt: number,
  clockSec: number,
  despawn = 1900,
): void {
  const keep: TrafficCar[] = [];
  for (const car of state.cars) {
    const a = world.graph.get(car.from);
    const b = world.graph.get(car.to);
    if (!a || !b) continue;
    const edge: EdgeLike = { to: car.to, length: 0, roadId: "", kind: "street" };
    const realEdge = a.edges.find((e) => e.to === car.to);
    if (realEdge) {
      edge.kind = realEdge.kind;
      edge.roadId = realEdge.roadId;
      edge.length = realEdge.length;
    }
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let desired = Math.min(car.cruise, edgeLimit(edge) * 0.9);

    /* Stop line at a red light. */
    if (car.t > 0.82 && lightRed(world, b, { ...edge, to: car.from }, clockSec)) {
      desired = 0;
    }

    /* Keep distance from the car ahead on the same edge. */
    for (const other of state.cars) {
      if (other.id === car.id || other.from !== car.from || other.to !== car.to) continue;
      if (other.t > car.t && (other.t - car.t) * len < 18) {
        desired = Math.min(desired, Math.max(0, other.speed - 1));
      }
    }
    if (car.t > 0.97 && desired > 3) desired = 3;

    const accel = desired > car.speed ? 3.5 : -8;
    car.speed = Math.max(0, car.speed + Math.sign(desired - car.speed) * Math.min(Math.abs(desired - car.speed), Math.abs(accel) * dt));
    car.t += (car.speed * dt) / len;

    if (car.t >= 1) {
      const node = b;
      const nextEdge = pickNext(state, node, car.from);
      car.from = node.id;
      car.to = nextEdge.to;
      car.t = 0;
    }
    syncCar(world, car, edge.kind);

    if (Math.hypot(car.x - player.x, car.y - player.y) <= despawn) keep.push(car);
  }
  state.cars = keep;
}

/** Collision circles for the player rig to test against. */
export function trafficBodies(state: TrafficState): { id: number; x: number; y: number; r: number }[] {
  return state.cars.map((car) => ({ id: car.id, x: car.x, y: car.y, r: KIND_RADIUS[car.kind] }));
}

/** Nudges a hit car forward and slows it down. */
export function bumpTraffic(state: TrafficState, id: number, push = 6): void {
  const car = state.cars.find((c) => c.id === id);
  if (!car) return;
  car.speed = Math.max(0, car.speed * 0.3);
  car.t = Math.min(0.99, car.t + push / 100);
}

export function carRadius(kind: TrafficKind): number {
  return KIND_RADIUS[kind];
}
