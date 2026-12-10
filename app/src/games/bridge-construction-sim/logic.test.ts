import { describe, expect, it } from "vitest";
import {
  BANK_NODE_COUNT,
  BEAM_COST,
  CANVAS_WIDTH,
  WATER_Y,
  addBeam,
  clickNode,
  createSeededRandom,
  getInitialState,
  gridNodeIndex,
  levelCols,
  loadNodeIndex,
  simulateLevel,
  startTest,
  updatePhysics,
  warrenTruss,
  type BridgeNode,
  type BridgeState,
} from "./logic";

const LEVEL = { budget: 900, gap: 360, maxLoad: 1.2, target: 240 };

function node(state: BridgeState, index: number): BridgeNode {
  const found = state.nodes[index];
  if (!found) throw new Error(`missing node ${index}`);
  return found;
}

describe("bridge construction geometry", () => {
  it("uses the legacy column rule", () => {
    expect(levelCols({ gap: 360 })).toBe(3);
    expect(levelCols({ gap: 499 })).toBe(3);
    expect(levelCols({ gap: 500 })).toBe(5);
    expect(levelCols({ gap: 739 })).toBe(5);
    expect(levelCols({ gap: 740 })).toBe(7);
    expect(levelCols({ gap: 800, cols: 3 })).toBe(3);
  });

  it("places bank anchors and the load node like the legacy game", () => {
    const state = getInitialState(LEVEL);
    expect(state.cols).toBe(3);
    expect(state.nodes).toHaveLength(BANK_NODE_COUNT + 3 * 4);
    expect(state.nodes.filter((entry) => entry.pinned)).toHaveLength(6);
    expect(state.nodes.filter((entry) => entry.isLoad)).toHaveLength(1);
    expect(state.leftX).toBe((CANVAS_WIDTH - 360) / 2);
    expect(state.rightX).toBe(state.leftX + 360);
    expect(loadNodeIndex(3)).toBe(gridNodeIndex(1, 0));
    expect(node(state, loadNodeIndex(3)).isLoad).toBe(true);
    expect(state.phase).toBe("building");
  });

  it("clamps span, budget, load and target into the legacy ranges", () => {
    const state = getInitialState({ budget: -5, gap: 5000, maxLoad: 0, target: 10 });
    expect(state.gap).toBe(840);
    expect(state.budget).toBe(0);
    // Legacy fallback: a falsy load uses the 2.5 default before the minimum clamp.
    expect(state.maxLoad).toBe(2.5);
    expect(state.target).toBe(60);
  });
});

describe("bridge building rules", () => {
  it("selects, deselects and builds beams between nodes", () => {
    const state = getInitialState(LEVEL);
    const first = node(state, 0);

    expect(clickNode(state, first.x, first.y).selected).toBe(0);
    expect(clickNode(state, first.x, first.y).selected).toBeNull();

    clickNode(state, first.x, first.y);
    const second = node(state, 1);
    const built = clickNode(state, second.x, second.y);
    expect(built.added).not.toBeNull();
    expect(state.beams).toHaveLength(1);
    expect(state.budget).toBe(LEVEL.budget - BEAM_COST);
    expect(state.selectedNode).toBeNull();
  });

  it("rejects duplicate beams and overspending", () => {
    const state = getInitialState({ ...LEVEL, budget: BEAM_COST });
    expect(addBeam(state, 0, 1)).not.toBeNull();
    expect(addBeam(state, 1, 0)).toBeNull();
    expect(addBeam(state, 0, 2)).toBeNull();
    expect(state.budget).toBe(0);
  });

  it("clears the selection on an empty-space click", () => {
    const state = getInitialState(LEVEL);
    const first = node(state, 0);
    clickNode(state, first.x, first.y);
    expect(state.selectedNode).toBe(0);
    clickNode(state, -100, -100);
    expect(state.selectedNode).toBeNull();
  });

  it("ignores clicks outside the building phase", () => {
    const state = getInitialState(LEVEL);
    startTest(state);
    const first = node(state, 0);
    clickNode(state, first.x, first.y);
    expect(state.selectedNode).toBeNull();
    expect(state.beams).toHaveLength(0);
  });
});

describe("bridge physics", () => {
  it("collapses without beams", () => {
    const state = getInitialState(LEVEL);
    startTest(state);
    let frames = 0;
    while (state.phase === "testing" && frames < 1000) {
      updatePhysics(state);
      frames += 1;
    }
    expect(state.phase).toBe("lost");
    expect(state.message).toContain("collapsed");
  });

  it("holds with the reference truss", () => {
    const result = simulateLevel(LEVEL);
    expect(result.survived).toBe(true);
    expect(result.beams).toBe(warrenTruss(3).length);
    expect(result.spent).toBeLessThanOrEqual(LEVEL.budget);
  });

  it("wins exactly after the target frames", () => {
    const state = getInitialState(LEVEL);
    for (const [n1, n2] of warrenTruss(3)) addBeam(state, n1, n2);
    startTest(state);
    let frames = 0;
    while (state.phase === "testing" && frames < 1000) {
      updatePhysics(state);
      frames += 1;
    }
    expect(state.phase).toBe("won");
    expect(frames).toBe(LEVEL.target + 1);
    expect(state.simFrame).toBe(LEVEL.target + 1);
  });

  it("stops falling nodes at the water line", () => {
    const state = getInitialState(LEVEL);
    startTest(state);
    for (let frame = 0; frame < 120; frame += 1) updatePhysics(state);
    expect(state.nodes.every((entry) => entry.pinned || entry.y <= WATER_Y)).toBe(true);
  });
});

describe("seeded random", () => {
  it("is deterministic per seed", () => {
    const first = createSeededRandom(1234);
    const second = createSeededRandom(1234);
    const third = createSeededRandom(99);
    const firstValues = [first(), first(), first()];
    const secondValues = [second(), second(), second()];
    expect(firstValues).toEqual(secondValues);
    expect(third()).not.toBe(firstValues[0]);
  });
});
