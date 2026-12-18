import { describe, expect, it } from "vitest";
import { truckById } from "./economy";
import { canCouple, couple, createRig, dockPoint, rigCircles, stepRig, uncouple, type RigInput } from "./truck";
import { getWorld, solidAt } from "./world";

const world = getWorld();
const spec = truckById("l300");
const semi = truckById("hauler");

function drive(specId: typeof spec, seconds: number, input: RigInput, start = createRig(specId, 2000, 5700, 0)) {
  for (let i = 0; i < seconds * 60; i += 1) stepRig(world, specId, start, input, 1 / 60, {});
  return start;
}

const GAS: RigInput = { throttle: true, brake: false, steer: 0, handbrake: false };
const IDLE: RigInput = { throttle: false, brake: false, steer: 0, handbrake: false };

describe("truck physics", () => {
  it("accelerates, then brakes to a stop", () => {
    const rig = createRig(spec, 2000, 5700, 0);
    drive(spec, 2, GAS, rig);
    expect(rig.speed).toBeGreaterThan(2);
    expect(rig.gear).toBeGreaterThanOrEqual(1);
    expect(rig.rpm).toBeGreaterThan(700);
    for (let i = 0; i < 0.4 * 60; i += 1) stepRig(world, spec, rig, { ...IDLE, brake: true }, 1 / 60, {});
    expect(Math.abs(rig.speed)).toBeLessThan(1);
  });

  it("never exceeds the spec top speed", () => {
    const rig = drive(spec, 25, GAS);
    expect(rig.speed).toBeLessThanOrEqual(spec.maxSpeed + 0.5);
  });

  it("is deterministic for identical inputs", () => {
    const a = createRig(semi, 6300, 3200, 0);
    const b = createRig(semi, 6300, 3200, 0);
    const script: RigInput[] = [
      GAS,
      GAS,
      { ...GAS, steer: 1 },
      { ...GAS, steer: 1 },
      { ...GAS, brake: true },
      { ...GAS, steer: -1 },
      IDLE,
    ];
    for (let i = 0; i < 240; i += 1) {
      const input = script[Math.floor(i / 30) % script.length]!;
      stepRig(world, semi, a, input, 1 / 60, { cargoKg: 12000 });
      stepRig(world, semi, b, input, 1 / 60, { cargoKg: 12000 });
    }
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.y).toBeCloseTo(b.y, 6);
    expect(a.heading).toBeCloseTo(b.heading, 6);
    expect(a.trailer.angle).toBeCloseTo(b.trailer.angle, 6);
  });

  it("burns fuel under throttle", () => {
    const rig = createRig(spec, 2000, 5700, 0);
    const before = rig.fuelL;
    drive(spec, 5, GAS, rig);
    expect(rig.fuelL).toBeLessThan(before);
  });

  it("cannot drive through a building", () => {
    let target = null;
    let start = null;
    for (const b of world.buildings) {
      const candidate = { x: b.x + b.w / 2, y: b.y + b.h + 18 };
      if (candidate.x < 40 || candidate.y < 40) continue;
      if (solidAt(world, candidate.x, candidate.y, 5)) continue;
      target = b;
      start = candidate;
      break;
    }
    expect(target).not.toBeNull();
    const rig = createRig(spec, start!.x, start!.y, -Math.PI / 2);
    for (let i = 0; i < 4 * 60; i += 1) stepRig(world, spec, rig, GAS, 1 / 60, {});
    for (const c of rigCircles(rig, spec).circles) {
      expect(solidAt(world, c.x, c.y, c.r * 0.95)).toBe(false);
    }
    expect(rig.y).toBeGreaterThan(target!.y + target!.h - 5);
  });

  it("keeps the trailer within the jackknife limit", () => {
    const rig = createRig(semi, 6300, 3200, 0);
    for (let i = 0; i < 6 * 60; i += 1) {
      stepRig(world, semi, rig, { ...GAS, steer: i % 120 < 60 ? 1 : -1 }, 1 / 60, {});
    }
    const diff = Math.abs(((rig.trailer.angle - rig.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    expect(diff).toBeLessThanOrEqual(1.51);
    expect(Number.isFinite(rig.trailer.x)).toBe(true);
  });

  it("reports the trailer tail as the docking point for semis", () => {
    const rig = createRig(semi, 6300, 3200, 0);
    const rear = dockPoint(rig, semi);
    expect(rear.x).toBeLessThan(rig.x - semi.trailerLength);
  });

  it("couples and uncouples a parked trailer", () => {
    const rig = createRig(semi, 6300, 3200, 0);
    // Park the trailer behind the tractor, aligned.
    rig.trailer.attached = false;
    rig.trailer.angle = rig.heading;
    rig.trailer.x = rig.x - (semi.wheelbase / 2 + 0.8 + semi.trailerLength);
    rig.trailer.y = rig.y;
    expect(canCouple(rig, semi)).toBe(true);
    expect(couple(rig, semi)).toBe(true);
    expect(rig.trailer.attached).toBe(true);
    expect(uncouple(rig, semi)).toBe(true);
    expect(rig.trailer.attached).toBe(false);
  });
});
