import { describe, expect, it } from "vitest";
import {
  AGE_GATE,
  ARENA,
  DANGER_TIME,
  ELEMENTS,
  GRAVITY,
  MAX_ELEMENT,
  SEQ,
  type Atom,
  clampAim,
  clampWall,
  clampY,
  dangerPass,
  elementAt,
  maxReachableElement,
  mergePass,
  mulberry32,
  queueElement,
  stepPhysics,
} from "./logic";

function makeAtom(id: number, el: number, x: number, y: number, overrides: Partial<Atom> = {}): Atom {
  return { id, el, x, y, vx: 0, vy: 0, age: 1, aboveT: 0, pop: false, ...overrides };
}

describe("atom-merge rules", () => {
  it("keeps the legacy element ladder ordered", () => {
    expect(ELEMENTS).toHaveLength(6);
    for (let index = 1; index < ELEMENTS.length; index += 1) {
      expect(elementAt(index).radius).toBeGreaterThan(elementAt(index - 1).radius);
      expect(elementAt(index).score).toBeGreaterThan(elementAt(index - 1).score);
    }
    expect(MAX_ELEMENT).toBe(5);
    expect(elementAt(99).symbol).toBe("H");
  });

  it("clamps drops between the walls and the floor", () => {
    expect(clampAim(-100, 14)).toBe(ARENA.left + 16);
    expect(clampAim(9999, 14)).toBe(ARENA.right - 16);
    expect(clampAim(260, 14)).toBe(260);
    expect(clampAim(Number.NaN, 14)).toBeGreaterThan(ARENA.left);
    expect(clampY(-10, 14)).toBe(16);
    expect(clampY(9999, 14)).toBe(ARENA.floor - 14);
  });

  it("bounces atoms off the arena walls", () => {
    const atom = makeAtom(1, 0, 0, 200, { vx: -50 });
    clampWall(atom);
    expect(atom.x).toBe(ARENA.left + elementAt(0).radius);
    expect(atom.vx).toBeGreaterThan(0);
  });

  it("cycles the drop queue deterministically", () => {
    expect(queueElement(SEQ, 0)).toBe(0);
    expect(queueElement(SEQ, 5)).toBe(2);
    expect(queueElement(SEQ, 6)).toBe(0);
    expect(queueElement(SEQ, -1)).toBe(2);
    expect(queueElement([], 3)).toBe(0);
  });

  it("simulates gravity deterministically and rests atoms on the floor", () => {
    const atoms = [makeAtom(1, 0, 260, 60, { age: 0 })];
    const clone = atoms.map((atom) => ({ ...atom }));
    for (let step = 0; step < 240; step += 1) stepPhysics(atoms, 1 / 60, GRAVITY);
    for (let step = 0; step < 240; step += 1) stepPhysics(clone, 1 / 60, GRAVITY);
    expect(atoms).toEqual(clone);
    expect(atoms[0]?.y).toBeCloseTo(ARENA.floor - elementAt(0).radius, 0);
  });

  it("merges touching same-element atoms once they are old enough", () => {
    const atoms = [makeAtom(1, 0, 250, 400), makeAtom(2, 0, 268, 400)];
    const outcome = mergePass(atoms, 3);
    expect(outcome.atoms).toHaveLength(1);
    expect(outcome.atoms[0]?.el).toBe(1);
    expect(outcome.atoms[0]?.id).toBe(3);
    expect(outcome.scoreGain).toBe(20);
    expect(outcome.produced).toEqual([1]);
    expect(outcome.nextId).toBe(4);
  });

  it("does not merge atoms younger than the age gate", () => {
    const atoms = [makeAtom(1, 0, 250, 400, { age: AGE_GATE / 2 }), makeAtom(2, 0, 260, 400, { age: 0.1 })];
    expect(mergePass(atoms, 3).atoms).toHaveLength(2);
  });

  it("annihilates two Carbon atoms for the legacy bonus", () => {
    const atoms = [makeAtom(1, 5, 250, 380), makeAtom(2, 5, 260, 380)];
    const outcome = mergePass(atoms, 3);
    expect(outcome.atoms).toHaveLength(0);
    expect(outcome.scoreGain).toBe(150);
    expect(outcome.produced).toEqual([]);
  });

  it("stacks and merges two dropped H atoms in a full physics pass", () => {
    const atoms: Atom[] = [makeAtom(1, 0, 260, ARENA.dropY, { age: 0, vy: 60 })];
    let nextId = 2;
    for (let step = 0; step < 90; step += 1) stepPhysics(atoms, 1 / 60, GRAVITY);
    atoms.push(makeAtom(nextId, 0, 260, ARENA.dropY, { age: 0, vy: 60 }));
    nextId += 1;

    let merged = false;
    for (let step = 0; step < 600 && !merged; step += 1) {
      stepPhysics(atoms, 1 / 60, GRAVITY);
      const outcome = mergePass(atoms, nextId);
      atoms.splice(0, atoms.length, ...outcome.atoms);
      nextId = outcome.nextId;
      merged = outcome.produced.length > 0;
    }
    expect(merged).toBe(true);
    expect(atoms.some((atom) => atom.el === 1)).toBe(true);
  });

  it("accumulates danger time only for settled atoms above the line", () => {
    const resting = makeAtom(1, 0, 260, 60);
    let overflow = false;
    for (let step = 0; step < Math.ceil(DANGER_TIME / 0.1) + 2; step += 1) {
      overflow = dangerPass([resting], 0.1, false) || overflow;
    }
    expect(overflow).toBe(true);

    const shielded = makeAtom(2, 0, 260, 60);
    for (let step = 0; step < Math.ceil(DANGER_TIME / 0.1) + 2; step += 1) {
      expect(dangerPass([shielded], 0.1, true)).toBe(false);
    }

    const falling = makeAtom(3, 0, 260, 60, { vy: 400 });
    for (let step = 0; step < 40; step += 1) dangerPass([falling], 0.1, false);
    expect(falling.aboveT).toBe(0);
  });

  it("solves reachable elements from the queue resources", () => {
    expect(maxReachableElement([], [0, 0], 1)).toBe(1);
    expect(maxReachableElement([], SEQ, 3)).toBe(MAX_ELEMENT);
    expect(maxReachableElement([5], [])).toBe(5);
    expect(maxReachableElement([], [])).toBe(0);
  });

  it("uses a deterministic seeded RNG", () => {
    const first = mulberry32(12345);
    const second = mulberry32(12345);
    for (let index = 0; index < 6; index += 1) expect(first()).toBe(second());
    expect(first()).not.toBe(mulberry32(54321)());
  });
});
