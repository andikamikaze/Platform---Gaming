/*
 * Truck physics for Truck Simulator: a rigid box truck or a tractor with an
 * articulated semi-trailer. Pure rules, no Phaser.
 *
 * The tractor is a bicycle model (speed along its heading, steering limited by
 * speed); the trailer is a kinematic follow constrained by the kingpin, which
 * reproduces the classic jackknife behaviour when reversing. Collisions revert
 * the pose and convert impact speed into truck and cargo damage.
 */
import {
  WORLD_H,
  WORLD_W,
  angleDiff,
  clamp,
  solidAt,
  type Vec,
  type World,
} from "./world";

export type RigKind = "rigid" | "semi";

export interface TruckSpec {
  id: string;
  name: string;
  kind: RigKind;
  price: number;
  massKg: number;
  /** Engine strength, roughly horsepower. */
  power: number;
  /** Top speed in m/s. */
  maxSpeed: number;
  /** Service brake deceleration in m/s^2. */
  brake: number;
  tankL: number;
  wheelbase: number;
  /** Kingpin to trailer axle, metres. */
  trailerLength: number;
  length: number;
  width: number;
  trailerWidth: number;
}

export interface RigInput {
  throttle: boolean;
  brake: boolean;
  steer: -1 | 0 | 1;
  handbrake: boolean;
}

export interface RigEnv {
  cargoKg?: number;
  /** Surface grip: 1 dry asphalt, lower in rain. */
  grip?: number;
  offroad?: boolean;
}

export interface TrailerState {
  attached: boolean;
  /** Axle position while detached (derived while attached). */
  x: number;
  y: number;
  angle: number;
}

export interface RigState {
  x: number;
  y: number;
  heading: number;
  speed: number;
  steer: number;
  gear: number;
  rpm: number;
  fuelL: number;
  damage: number;
  cargoDamage: number;
  odometer: number;
  trailer: TrailerState;
}

export const EMPTY_INPUT: RigInput = { throttle: false, brake: false, steer: 0, handbrake: false };

export function createRig(
  spec: TruckSpec,
  x: number,
  y: number,
  heading: number,
  fuelL = spec.tankL,
  attached = spec.kind === "semi",
): RigState {
  const trailer: TrailerState = {
    attached,
    x: x - Math.cos(heading) * (spec.wheelbase / 2 + 0.8 + spec.trailerLength),
    y: y - Math.sin(heading) * (spec.wheelbase / 2 + 0.8 + spec.trailerLength),
    angle: heading,
  };
  return {
    x,
    y,
    heading,
    speed: 0,
    steer: 0,
    gear: 1,
    rpm: 750,
    fuelL,
    damage: 0,
    cargoDamage: 0,
    odometer: 0,
    trailer,
  };
}

/** Rear tractor axle, where the trailer kingpin sits. */
export function hitchPoint(state: RigState, spec: TruckSpec): Vec {
  const off = spec.wheelbase / 2 + 0.8;
  return { x: state.x - Math.cos(state.heading) * off, y: state.y - Math.sin(state.heading) * off };
}

export interface RigCircles {
  circles: { x: number; y: number; r: number }[];
  trailerRear: Vec;
}

/** Collision circles along the whole rig, plus the trailer tail for docking. */
export function rigCircles(state: RigState, spec: TruckSpec): RigCircles {
  const circles: { x: number; y: number; r: number }[] = [];
  const cos = Math.cos(state.heading);
  const sin = Math.sin(state.heading);
  const half = spec.length / 2;
  for (let d = -half; d <= half; d += 2.4) {
    circles.push({ x: state.x + cos * d, y: state.y + sin * d, r: 1.5 });
  }
  let trailerRear = { x: state.x, y: state.y };
  if (spec.kind === "semi") {
    const hitch = hitchPoint(state, spec);
    const tcos = Math.cos(state.trailer.angle);
    const tsin = Math.sin(state.trailer.angle);
    for (let d = 0; d <= spec.trailerLength + 2; d += 2.6) {
      circles.push({ x: hitch.x - tcos * d, y: hitch.y - tsin * d, r: 1.5 });
    }
    trailerRear = {
      x: hitch.x - tcos * (spec.trailerLength + 2.5),
      y: hitch.y - tsin * (spec.trailerLength + 2.5),
    };
  }
  return { circles, trailerRear };
}

/** The point that must be inside a loading bay to count as parked. */
export function dockPoint(state: RigState, spec: TruckSpec): Vec {
  return spec.kind === "semi" ? rigCircles(state, spec).trailerRear : { x: state.x, y: state.y };
}

function collides(world: World, state: RigState, spec: TruckSpec): boolean {
  for (const c of rigCircles(state, spec).circles) {
    if (solidAt(world, c.x, c.y, c.r)) return true;
  }
  return false;
}

function applyImpact(state: RigState, speedBefore: number): void {
  const impact = Math.abs(speedBefore);
  state.speed = -speedBefore * 0.12;
  if (impact < 2) return;
  state.damage = clamp(state.damage + impact * 1.25, 0, 100);
  state.cargoDamage = clamp(state.cargoDamage + impact * 0.85, 0, 100);
}

/**
 * One physics step. `dt` is in seconds and should already be fixed-stepped.
 * Returns the same state object, mutated.
 */
export function stepRig(
  world: World,
  spec: TruckSpec,
  state: RigState,
  input: RigInput,
  dt: number,
  env: RigEnv = {},
): RigState {
  const grip = clamp(env.grip ?? 1, 0.4, 1);
  const cargoKg = Math.max(0, env.cargoKg ?? 0);
  const load = spec.massKg / (spec.massKg + cargoKg);
  const offroad = env.offroad ? 0.62 : 1;
  const maxSpeed = spec.maxSpeed * offroad * (0.86 + 0.14 * grip);
  const powerFactor = clamp(1 - state.damage / 220, 0.4, 1);
  const hasFuel = state.fuelL > 0;
  const speedBefore = state.speed;

  /* ------------------------------ longitudinal ----------------------------- */
  let speed = state.speed;
  if (input.throttle && hasFuel) {
    const headroom = 1 - clamp(Math.abs(speed) / maxSpeed, 0, 1);
    const accel = (spec.power / 140) * load * (0.6 + headroom) * powerFactor;
    speed += accel * dt;
  }
  if (input.brake) {
    if (speed > 0.5) speed -= spec.brake * grip * dt;
    else speed -= 2.4 * load * dt;
  }
  if (input.handbrake) {
    speed *= Math.exp(-6 * dt);
  }
  /* Air drag and rolling resistance. */
  speed *= Math.exp(-0.05 * dt);
  if (!input.throttle && !input.brake) {
    const roll = 0.55 * dt;
    if (Math.abs(speed) <= roll) speed = 0;
    else speed -= Math.sign(speed) * roll;
  }
  speed = clamp(speed, -7, maxSpeed);

  /* -------------------------------- steering ------------------------------- */
  const steerLimit = 0.65 / (1 + Math.abs(speed) * 0.1);
  const target = input.steer * steerLimit;
  const steerStep = 2.6 * dt;
  state.steer += clamp(target - state.steer, -steerStep, steerStep);
  if (Math.abs(speed) > 0.2) {
    state.heading += (speed / spec.wheelbase) * Math.tan(state.steer) * 1.7 * dt;
  }
  state.speed = speed;

  /* --------------------------------- motion -------------------------------- */
  const prev = { x: state.x, y: state.y, heading: state.heading, trailerAngle: state.trailer.angle };
  state.x += Math.cos(state.heading) * speed * dt;
  state.y += Math.sin(state.heading) * speed * dt;
  state.x = clamp(state.x, 12, WORLD_W - 12);
  state.y = clamp(state.y, 12, WORLD_H - 12);

  if (spec.kind === "semi" && state.trailer.attached) {
    const hitch = hitchPoint(state, spec);
    const dirX = Math.cos(state.trailer.angle);
    const dirY = Math.sin(state.trailer.angle);
    const vx = speed * Math.cos(state.heading);
    const vy = speed * Math.sin(state.heading);
    const cross = dirX * vy - dirY * vx;
    state.trailer.angle += (cross / spec.trailerLength) * dt;
    const rel = angleDiff(state.trailer.angle, state.heading);
    const limit = 1.5;
    if (Math.abs(rel) > limit) state.trailer.angle = state.heading + Math.sign(rel) * limit;
    state.trailer.x = hitch.x - Math.cos(state.trailer.angle) * spec.trailerLength;
    state.trailer.y = hitch.y - Math.sin(state.trailer.angle) * spec.trailerLength;
  }

  if (collides(world, state, spec)) {
    state.x = prev.x;
    state.y = prev.y;
    state.heading = prev.heading;
    state.trailer.angle = prev.trailerAngle;
    if (spec.kind === "semi" && state.trailer.attached) {
      const hitch = hitchPoint(state, spec);
      state.trailer.x = hitch.x - Math.cos(state.trailer.angle) * spec.trailerLength;
      state.trailer.y = hitch.y - Math.sin(state.trailer.angle) * spec.trailerLength;
    }
    applyImpact(state, speedBefore);
    speed = state.speed;
  }

  /* --------------------------------- engine -------------------------------- */
  const ratio = clamp(Math.abs(speed) / Math.max(1, spec.maxSpeed), 0, 1);
  state.gear = speed < -0.3 ? -1 : Math.min(8, 1 + Math.floor(ratio * 8));
  state.rpm = clamp(720 + ratio * 1500 + (input.throttle && hasFuel ? 260 : 0), 720, 2400);

  /* ---------------------------------- fuel --------------------------------- */
  if (hasFuel) {
    const throttleBurn = input.throttle ? 0.006 + ratio * 0.012 : 0;
    const idle = 0.0007;
    const massFactor = 0.7 + (1 - load) * 1.3;
    state.fuelL = Math.max(0, state.fuelL - (idle + throttleBurn) * massFactor * dt * 3);
  }

  state.odometer += Math.abs(speed) * dt;
  return state;
}

/** True when the truck is close enough to the parked trailer to couple. */
export function canCouple(state: RigState, spec: TruckSpec): boolean {
  if (spec.kind !== "semi" || state.trailer.attached) return false;
  const hitch = hitchPoint(state, spec);
  const target = {
    x: state.trailer.x + Math.cos(state.trailer.angle) * spec.trailerLength,
    y: state.trailer.y + Math.sin(state.trailer.angle) * spec.trailerLength,
  };
  const d = Math.hypot(hitch.x - target.x, hitch.y - target.y);
  return d < 6 && Math.abs(angleDiff(state.heading, state.trailer.angle)) < 0.5 && Math.abs(state.speed) < 1.5;
}

export function couple(state: RigState, spec: TruckSpec): boolean {
  if (!canCouple(state, spec)) return false;
  state.trailer.attached = true;
  state.trailer.angle = state.heading;
  return true;
}

export function uncouple(state: RigState, spec: TruckSpec): boolean {
  if (spec.kind !== "semi" || !state.trailer.attached) return false;
  if (Math.abs(state.speed) > 0.8) return false;
  state.trailer.attached = false;
  return true;
}
