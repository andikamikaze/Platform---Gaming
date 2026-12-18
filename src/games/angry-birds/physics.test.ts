import { describe, expect, it } from "vitest";
import { GROUND, PIG_KINDS, type AngryBirdsLevel } from "./logic";
import { angryBirdsCampaign } from "./levels";
import { blastBodies, createWorld, isSettled, stepPhysics } from "./physics";

const crushLevel: AngryBirdsLevel = {
  name: "Crush",
  ammo: [1, 1, 1, 1],
  blocks: [{ x: 680, y: 220, w: 40, h: 16, mat: "stone" }],
  pigs: [{ x: 700, y: GROUND - PIG_KINDS.small.r, kind: "small" }],
};

describe("angry-birds rigid-body physics", () => {
  it("keeps every campaign structure asleep until it is hit", () => {
    for (const level of angryBirdsCampaign.levels) {
      const world = createWorld(level.data);
      const authored = world.blocks.map((block) => ({ x: block.x, y: block.y }));
      for (let frame = 0; frame < 30; frame += 1) {
        const events = stepPhysics(world.physics, 1 / 60);
        expect(events.killedBlocks, level.id).toHaveLength(0);
        expect(events.killedPigs, level.id).toHaveLength(0);
      }
      world.blocks.forEach((block, index) => {
        expect(block.x, level.id).toBe(authored[index]?.x);
        expect(block.y, level.id).toBe(authored[index]?.y);
      });
    }
  });

  it("crushes a pig with a block that loses its support", () => {
    const world = createWorld(crushLevel);
    expect(isSettled(world.physics)).toBe(true);
    blastBodies(world.physics, 700, 300, 100);
    expect(isSettled(world.physics)).toBe(false);
    for (let frame = 0; frame < 180; frame += 1) stepPhysics(world.physics, 1 / 60);
    expect(world.pigs[0]?.dead).toBe(true);
    expect(isSettled(world.physics)).toBe(true);
  });

  it("is deterministic for identical inputs", () => {
    const first = createWorld(crushLevel);
    const second = createWorld(crushLevel);
    blastBodies(first.physics, 700, 300, 100);
    blastBodies(second.physics, 700, 300, 100);
    for (let frame = 0; frame < 120; frame += 1) {
      stepPhysics(first.physics, 1 / 60);
      stepPhysics(second.physics, 1 / 60);
    }
    const pose = (world: typeof first): Array<[number, number, number]> =>
      world.blocks.map((block) => [block.x, block.y, block.angle]);
    expect(pose(first)).toEqual(pose(second));
  });
});
