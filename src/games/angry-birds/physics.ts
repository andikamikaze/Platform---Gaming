/*
 * Matter.js rigid-body world for Angry Birds. Blocks (wood, glass, stone),
 * pigs and the flying bird are real physics bodies; logic.ts keeps the pure
 * rules (damage, scoring, campaign data) and this module bridges the two.
 *
 * Every structure starts asleep, so the authored level geometry stays exactly
 * where it was placed until a bird, a blast or a collapsing neighbour wakes it.
 * The simulation runs on a fixed 120 Hz tick, which keeps shots deterministic
 * and stops a 1250 px/s bird from tunnelling through 16 px walls.
 */
import * as Matter from "matter-js";
import {
  BIRDS,
  GRAV,
  GROUND,
  MATS,
  PIG_KINDS,
  WORLD_W,
  damageBlock,
  damageOf,
  damagePig,
  explode,
  launchBird,
  type AngryBirdsLevel,
  type BirdProjectile,
  type BlockState,
  type Material,
  type PigState,
  type ShotAim,
  type ShotOutcome,
  type StepEvents,
} from "./logic";

const { Body, Bodies, Composite, Engine, Events, Sleeping } = Matter;

/** Fixed simulation tick (120 Hz). */
export const FIXED_MS = 1000 / 120;
const MAX_STEPS_PER_CALL = 8;
/** Matter velocity is px per 60 Hz base step, so px/s = velocity * 60. */
export const VELOCITY_PX = 60;
/**
 * Matter accelerates at gravity.y * gravity.scale * 1e6 px/s². Keeping the
 * default scale of 0.001 and setting y = GRAV / 1000 matches the ballistics.
 */
const GRAVITY_SCALE = 0.001;
const GRAVITY_Y = GRAV / 1000;

/* Relative densities: stone is heavy, glass is light and brittle. */
const DENSITY: Record<Material, number> = { wood: 0.0012, glass: 0.0008, stone: 0.0022 };
const PIG_DENSITY = 0.001;
const BIRD_DENSITY = 0.004;

interface TaggedBody extends Matter.Body {
  gameType?: "block" | "pig" | "bird";
  block?: BlockState;
  pig?: PigState;
  bird?: BirdProjectile;
}

export interface PhysicsEvents {
  blockHit: BlockState | null;
  pigHit: PigState | null;
  killedBlocks: BlockState[];
  killedPigs: PigState[];
  score: number;
}

export interface PhysicsWorld {
  engine: Matter.Engine;
  accumulator: number;
  birdBody: TaggedBody | null;
  birdRef: BirdProjectile | null;
  onehit: boolean;
  pending: PhysicsEvents;
  removals: TaggedBody[];
}

/** The shared world shape the session, shot simulation and tests all satisfy. */
export interface GameWorld {
  blocks: BlockState[];
  pigs: PigState[];
  physics: PhysicsWorld;
}

function emptyEvents(): PhysicsEvents {
  return { blockHit: null, pigHit: null, killedBlocks: [], killedPigs: [], score: 0 };
}

/* ------------------------------- lifecycle ------------------------------- */

export function createWorld(level: AngryBirdsLevel): GameWorld {
  const blocks: BlockState[] = level.blocks.map((block) => ({
    ...block,
    hp: MATS[block.mat].hp,
    max: MATS[block.mat].hp,
    dead: false,
    cool: 0,
    angle: 0,
  }));
  const pigs: PigState[] = level.pigs.map((pig) => {
    const spec = PIG_KINDS[pig.kind];
    return { ...pig, r: spec.r, hp: spec.hp, max: spec.hp, dead: false, cool: 0 };
  });
  return { blocks, pigs, physics: createPhysics(blocks, pigs) };
}

export function createPhysics(blocks: BlockState[], pigs: PigState[]): PhysicsWorld {
  const engine = Engine.create();
  engine.enableSleeping = true;
  engine.gravity.scale = GRAVITY_SCALE;
  engine.gravity.y = GRAVITY_Y;

  const ground = Bodies.rectangle(WORLD_W / 2, GROUND + 40, WORLD_W + 800, 80, {
    isStatic: true,
    friction: 0.9,
    label: "ground",
  });
  const leftWall = Bodies.rectangle(-20, GROUND / 2, 40, GROUND * 2, {
    isStatic: true,
    label: "wall",
  });
  const rightWall = Bodies.rectangle(WORLD_W + 20, GROUND / 2, 40, GROUND * 2, {
    isStatic: true,
    label: "wall",
  });
  Composite.add(engine.world, [ground, leftWall, rightWall]);

  const world: PhysicsWorld = {
    engine,
    accumulator: 0,
    birdBody: null,
    birdRef: null,
    onehit: false,
    pending: emptyEvents(),
    removals: [],
  };
  for (const block of blocks) addBlockBody(world, block);
  for (const pig of pigs) addPigBody(world, pig);
  Events.on(engine, "collisionStart", (event) => onCollisions(world, event));
  return world;
}

function addBlockBody(world: PhysicsWorld, block: BlockState): void {
  const body = Bodies.rectangle(block.x + block.w / 2, block.y + block.h / 2, block.w, block.h, {
    label: "block",
    friction: 0.7,
    frictionStatic: 0.9,
    frictionAir: 0.002,
    restitution: 0.05,
    density: DENSITY[block.mat],
  }) as TaggedBody;
  body.gameType = "block";
  body.block = block;
  Composite.add(world.engine.world, body);
  Sleeping.set(body, true);
}

function addPigBody(world: PhysicsWorld, pig: PigState): void {
  const body = Bodies.circle(pig.x, pig.y, pig.r, {
    label: "pig",
    friction: 0.5,
    frictionAir: 0.01,
    restitution: 0.2,
    density: PIG_DENSITY,
  }) as TaggedBody;
  body.gameType = "pig";
  body.pig = pig;
  Composite.add(world.engine.world, body);
  Sleeping.set(body, true);
}

/* --------------------------------- bird ---------------------------------- */

function ensureBirdBody(world: PhysicsWorld, bird: BirdProjectile): TaggedBody {
  if (world.birdBody && world.birdRef === bird) return world.birdBody;
  removeBirdBody(world);
  const body = Bodies.circle(bird.x, bird.y, bird.r, {
    label: "bird",
    friction: 0.4,
    frictionAir: 0,
    restitution: BIRDS[bird.type].rest,
    density: BIRD_DENSITY,
  }) as TaggedBody;
  body.gameType = "bird";
  body.bird = bird;
  Body.setVelocity(body, { x: bird.vx / VELOCITY_PX, y: bird.vy / VELOCITY_PX });
  Composite.add(world.engine.world, body);
  world.birdBody = body;
  world.birdRef = bird;
  return body;
}

export function removeBirdBody(world: PhysicsWorld): void {
  if (world.birdBody) Composite.remove(world.engine.world, world.birdBody);
  world.birdBody = null;
  world.birdRef = null;
}

/** Pushes an ability boost (Chuck dash) from the bird state into its body. */
export function applyBirdVelocity(world: PhysicsWorld, bird: BirdProjectile): void {
  if (!world.birdBody || world.birdRef !== bird) return;
  Body.setVelocity(world.birdBody, {
    x: bird.vx / VELOCITY_PX,
    y: bird.vy / VELOCITY_PX,
  });
}

/* --------------------------------- step ---------------------------------- */

export function stepPhysics(world: PhysicsWorld, dt: number): PhysicsEvents {
  world.pending = emptyEvents();
  world.accumulator += Math.max(0, Math.min(dt, 0.05)) * 1000;
  let steps = 0;
  while (world.accumulator >= FIXED_MS && steps < MAX_STEPS_PER_CALL) {
    Engine.update(world.engine, FIXED_MS);
    world.accumulator -= FIXED_MS;
    steps += 1;
  }
  if (steps === MAX_STEPS_PER_CALL) world.accumulator = Math.min(world.accumulator, FIXED_MS);
  flushRemovals(world);
  syncBodies(world);
  for (const body of Composite.allBodies(world.engine.world)) {
    const tagged = body as TaggedBody;
    if (tagged.block) tagged.block.cool = Math.max(0, tagged.block.cool - dt);
    if (tagged.pig) tagged.pig.cool = Math.max(0, tagged.pig.cool - dt);
  }
  const events = world.pending;
  world.pending = emptyEvents();
  return events;
}

/**
 * Steps the Matter world for one bird and merges the rigid-body events with
 * the bird's bomb fuse. Mutates the bird and the world.
 */
export function stepBird(
  bird: BirdProjectile,
  world: GameWorld,
  dt: number,
  opts: { onehit?: boolean } = {},
): StepEvents {
  const physics = world.physics;
  physics.onehit = opts.onehit ?? false;
  ensureBirdBody(physics, bird);

  const events: StepEvents = {
    blockHit: null,
    pigHit: null,
    killedBlocks: [],
    killedPigs: [],
    explosion: null,
    score: 0,
    ended: false,
  };
  const bodyEvents = stepPhysics(physics, dt);
  events.blockHit = bodyEvents.blockHit;
  events.pigHit = bodyEvents.pigHit;
  events.killedBlocks.push(...bodyEvents.killedBlocks);
  events.killedPigs.push(...bodyEvents.killedPigs);
  events.score += bodyEvents.score;

  if (bird.type === "bomb" && bird.fuse >= 0) {
    bird.fuse -= dt;
    if (bird.fuse <= 0) {
      const blast = explode(world, bird.x, bird.y);
      blastBodies(physics, bird.x, bird.y);
      removeDeadBodies(physics);
      events.killedBlocks.push(...blast.killedBlocks);
      events.killedPigs.push(...blast.killedPigs);
      events.score += blast.score;
      events.explosion = { x: bird.x, y: bird.y };
      events.ended = true;
      removeBirdBody(physics);
    }
  }
  return events;
}

/** Deterministic full-shot simulation, used by tests. */
export function simulateShot(
  level: AngryBirdsLevel,
  aim: ShotAim,
  type: BirdProjectile["type"],
  opts: { onehit?: boolean } = {},
): ShotOutcome {
  const world = createWorld(level);
  const bird = launchBird(aim, type);
  const dt = 1 / 60;
  let flight = 0;
  let score = 0;
  while (flight < 9) {
    const events = stepBird(bird, world, dt, opts);
    score += events.score;
    flight += dt;
    if (events.ended) break;
    const speed = Math.hypot(bird.vx, bird.vy);
    if ((speed < 60 && bird.y >= GROUND - bird.r - 1) || bird.x < -40 || bird.x > WORLD_W + 40) {
      break;
    }
  }
  return {
    blocksDestroyed: world.blocks.filter((block) => block.dead).length,
    pigsKnocked: world.pigs.filter((pig) => pig.dead).length,
    score,
    ended: flight < 9,
    x: bird.x,
    y: bird.y,
  };
}

/* ------------------------------- collisions ------------------------------ */

type CollisionEvent = Matter.IEventCollision<Matter.Engine>;
/** Matter tracks the previous position at runtime; the typings omit it. */
type BodyWithPrev = Matter.Body & { positionPrev: Matter.Vector };

function stepDelta(body: Matter.Body): Matter.Vector {
  const prev = (body as BodyWithPrev).positionPrev;
  return { x: body.position.x - prev.x, y: body.position.y - prev.y };
}

function impactSpeed(pair: Matter.Pair): number {
  /* Matter re-normalises velocity mid-step, so measure the actual displacement
   * of the collision step along the contact normal instead. */
  const normal = pair.collision.normal;
  const da = stepDelta(pair.bodyA);
  const db = stepDelta(pair.bodyB);
  const rel = (da.x - db.x) * normal.x + (da.y - db.y) * normal.y;
  return Math.abs(rel) * (1000 / FIXED_MS);
}

function onCollisions(world: PhysicsWorld, event: CollisionEvent): void {
  for (const pair of event.pairs) {
    const a = pair.bodyA as TaggedBody;
    const b = pair.bodyB as TaggedBody;
    const speed = impactSpeed(pair);
    const birdBody = a.gameType === "bird" ? a : b.gameType === "bird" ? b : null;
    const blockBody = a.gameType === "block" ? a : b.gameType === "block" ? b : null;
    const pigBody = a.gameType === "pig" ? a : b.gameType === "pig" ? b : null;

    if (birdBody?.bird) {
      const bird = birdBody.bird;
      wakeAround(world, birdBody.position.x, birdBody.position.y, 110);
      if (blockBody?.block && !blockBody.block.dead) {
        world.pending.blockHit = blockBody.block;
        if (
          blockBody.block.cool <= 0 &&
          damageBlock(blockBody.block, damageOf(speed, bird.type, world.onehit))
        ) {
          queueRemoval(world, blockBody, blockBody.block.mat);
        }
      }
      if (pigBody?.pig && !pigBody.pig.dead) {
        world.pending.pigHit = pigBody.pig;
        if (
          pigBody.pig.cool <= 0 &&
          damagePig(pigBody.pig, damageOf(speed, bird.type, world.onehit))
        ) {
          queuePigRemoval(world, pigBody);
        }
      }
      if (bird.type === "bomb" && bird.fuse < 0 && (blockBody || pigBody || speed > 90)) {
        bird.fuse = 0.3;
      }
      continue;
    }

    if (blockBody?.block && pigBody?.pig) {
      crushPig(world, blockBody, pigBody.pig, speed);
      continue;
    }

    if (blockBody?.block) {
      const other = blockBody === a ? b : a;
      if (other.isStatic) {
        if (speed > 520) damageFallenBlock(world, blockBody.block, speed);
      } else if (other.gameType === "block" && other.block) {
        if (speed > 260) {
          damageFallenBlock(world, blockBody.block, speed * 0.6);
          damageFallenBlock(world, other.block, speed * 0.6);
        }
      }
      continue;
    }

    if (pigBody?.pig && speed > 480) {
      if (damagePig(pigBody.pig, Math.max(1, Math.round(speed / 240)))) {
        queuePigRemoval(world, pigBody);
      }
    }
  }
}

function crushPig(world: PhysicsWorld, blockBody: TaggedBody, pig: PigState, speed: number): void {
  if (pig.dead || pig.cool > 0 || speed < 130) return;
  const mass = Math.min(3.5, Math.max(0.7, blockBody.mass));
  const damage = Math.max(1, Math.round(((speed - 120) / 180) * mass));
  if (damagePig(pig, damage)) queuePigRemoval(world, pigBodyOf(world, pig));
}

function damageFallenBlock(world: PhysicsWorld, block: BlockState, speed: number): void {
  if (block.dead || block.cool > 0) return;
  if (damageBlock(block, Math.max(1, Math.round(speed / 320)))) {
    queueRemoval(world, blockBodyOf(world, block), block.mat);
  }
}

/* ------------------------------- removals -------------------------------- */

function blockBodyOf(world: PhysicsWorld, block: BlockState): TaggedBody | null {
  for (const body of Composite.allBodies(world.engine.world)) {
    const tagged = body as TaggedBody;
    if (tagged.block === block) return tagged;
  }
  return null;
}

function pigBodyOf(world: PhysicsWorld, pig: PigState): TaggedBody | null {
  for (const body of Composite.allBodies(world.engine.world)) {
    const tagged = body as TaggedBody;
    if (tagged.pig === pig) return tagged;
  }
  return null;
}

function queueRemoval(world: PhysicsWorld, body: TaggedBody | null, mat: Material): void {
  if (!body || !body.block) return;
  if (!world.removals.includes(body)) world.removals.push(body);
  wakeAround(world, body.position.x, body.position.y, Math.max(body.block.w, body.block.h) + 90);
  world.pending.killedBlocks.push(body.block);
  world.pending.score += MATS[mat].score;
}

function queuePigRemoval(world: PhysicsWorld, body: TaggedBody | null): void {
  if (!body || !body.pig) return;
  if (!world.removals.includes(body)) world.removals.push(body);
  wakeAround(world, body.position.x, body.position.y, 90);
  world.pending.killedPigs.push(body.pig);
  world.pending.score += PIG_KINDS[body.pig.kind].score;
}

function flushRemovals(world: PhysicsWorld): void {
  for (const body of world.removals) Composite.remove(world.engine.world, body);
  world.removals.length = 0;
}

/** Removes bodies whose block or pig was killed outside the collision pass. */
export function removeDeadBodies(world: PhysicsWorld): void {
  for (const body of Composite.allBodies(world.engine.world)) {
    const tagged = body as TaggedBody;
    if (tagged.bird) continue;
    if (tagged.block?.dead || tagged.pig?.dead) {
      Composite.remove(world.engine.world, body);
      wakeAround(world, body.position.x, body.position.y, 120);
    }
  }
}

/* ------------------------------- utilities ------------------------------- */

function wakeAround(world: PhysicsWorld, x: number, y: number, radius: number): void {
  for (const body of Composite.allBodies(world.engine.world)) {
    if (body.isStatic || !body.isSleeping) continue;
    const half = Math.max(
      body.bounds.max.x - body.bounds.min.x,
      body.bounds.max.y - body.bounds.min.y,
    ) / 2;
    if (Math.hypot(body.position.x - x, body.position.y - y) <= radius + half) {
      Sleeping.set(body, false);
    }
  }
}

/** Radial shove for explosions (damage itself stays in logic.explode). */
export function blastBodies(world: PhysicsWorld, x: number, y: number, radius = 150): void {
  for (const body of Composite.allBodies(world.engine.world)) {
    if (body.isStatic) continue;
    const dx = body.position.x - x;
    const dy = body.position.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance >= radius) continue;
    Sleeping.set(body, false);
    const falloff = 1 - distance / radius;
    const kick = 1.1 * falloff;
    Body.setVelocity(body, {
      x: body.velocity.x + (dx / (distance || 1)) * kick,
      y: body.velocity.y + (dy / (distance || 1)) * kick - 0.2 * falloff,
    });
  }
}

function syncBodies(world: PhysicsWorld): void {
  for (const body of Composite.allBodies(world.engine.world)) {
    const tagged = body as TaggedBody;
    if (tagged.block) {
      tagged.block.x = body.position.x - tagged.block.w / 2;
      tagged.block.y = body.position.y - tagged.block.h / 2;
      tagged.block.angle = body.angle;
    } else if (tagged.pig) {
      tagged.pig.x = body.position.x;
      tagged.pig.y = body.position.y;
    } else if (tagged.bird && world.birdRef === tagged.bird) {
      const bird = tagged.bird;
      bird.x = body.position.x;
      bird.y = body.position.y;
      bird.vx = body.velocity.x * VELOCITY_PX;
      bird.vy = body.velocity.y * VELOCITY_PX;
    }
  }
}

/** True once every non-bird body has gone to sleep or nearly stopped. */
export function isSettled(world: PhysicsWorld): boolean {
  for (const body of Composite.allBodies(world.engine.world)) {
    if (body.isStatic || body === world.birdBody || body.isSleeping) continue;
    if (Math.hypot(body.velocity.x, body.velocity.y) > 0.25) return false;
    if (Math.abs(body.angularVelocity) > 0.02) return false;
  }
  return true;
}
