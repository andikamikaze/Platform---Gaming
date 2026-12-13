import { describe, expect, it } from "vitest";
import {
  adjacentBoxes,
  allEdgeKeys,
  applySetup,
  boxEdges,
  freeKeys,
  gainOf,
  givesThird,
  isValidEdge,
  meetsObjective,
  objectiveReachable,
  parseEdge,
  pickMove,
  playEdge,
  resolveStarter,
  seededRandom,
  sideCount,
  type DotsSetup,
} from "./logic";

function setup(overrides: Partial<DotsSetup> = {}): DotsSetup {
  return {
    size: 3,
    turn: "p",
    objective: { type: "win" },
    preEdges: [],
    preBoxes: [],
    ...overrides,
  };
}

describe("dots-and-boxes geometry", () => {
  it("builds the legacy edge list and box adjacency", () => {
    expect(allEdgeKeys(3)).toHaveLength(24);
    expect(boxEdges(3, 0, 0)).toEqual(["h-0-0", "h-1-0", "v-0-0", "v-0-1"]);
    expect(adjacentBoxes(3, "h-0-0")).toEqual([[0, 0]]);
    expect(adjacentBoxes(3, "h-1-1")).toEqual([
      [0, 1],
      [1, 1],
    ]);
    expect(adjacentBoxes(3, "v-0-0")).toEqual([[0, 0]]);
    expect(adjacentBoxes(3, "v-1-1")).toEqual([
      [1, 0],
      [1, 1],
    ]);
  });

  it("parses and bounds edge keys", () => {
    expect(parseEdge("h-2-3")).toEqual({ kind: "h", row: 2, col: 3 });
    expect(parseEdge("v-0-1")).toEqual({ kind: "v", row: 0, col: 1 });
    expect(parseEdge("x-1-1")).toBeNull();
    expect(parseEdge("h-1")).toBeNull();
    expect(isValidEdge(3, "h-3-2")).toBe(true);
    expect(isValidEdge(3, "h-4-0")).toBe(false);
    expect(isValidEdge(3, "v-2-3")).toBe(true);
    expect(isValidEdge(3, "v-3-0")).toBe(false);
  });
});

describe("dots-and-boxes setup", () => {
  it("claims pre-claimed boxes and forces their edges", () => {
    const state = applySetup(setup({ preBoxes: [[1, 1, 2]] }), 1);
    expect(state.claimed).toBe(1);
    expect(state.scores).toEqual([0, 1]);
    expect(state.boxes[4]).toBe(2);
    for (const key of boxEdges(3, 1, 1)) expect(state.edges[key]).toBe(2);
  });

  it("keeps box edges and fills only loose pre-edges", () => {
    const state = applySetup(
      setup({ preBoxes: [[0, 0, 1]], preEdges: [["h-0-0", 2], ["h-0-1", 2]] }),
      1,
    );
    expect(state.edges["h-0-0"]).toBe(1);
    expect(state.edges["h-0-1"]).toBe(2);
    expect(state.scores).toEqual([1, 0]);
  });

  it("resolves the legacy starter field", () => {
    expect(resolveStarter("p", () => 0.9)).toBe(1);
    expect(resolveStarter("b", () => 0.1)).toBe(2);
    expect(resolveStarter("r", () => 0.1)).toBe(1);
    expect(resolveStarter("r", () => 0.9)).toBe(2);
  });
});

describe("dots-and-boxes rules", () => {
  it("claims a box, scores it and keeps the turn", () => {
    let state = applySetup(setup(), 1);
    state = playEdge(state, "h-0-0", 1)!.state;
    expect(state.turn).toBe(2);
    state = playEdge(state, "h-1-0", 2)!.state;
    expect(state.turn).toBe(1);
    state = playEdge(state, "v-0-0", 1)!.state;
    expect(state.turn).toBe(2);

    const result = playEdge(state, "v-0-1", 2);
    expect(result).not.toBeNull();
    expect(result!.gained).toBe(1);
    expect(result!.claimedBoxes).toEqual([0]);
    expect(result!.state.turn).toBe(2);
    expect(result!.state.scores).toEqual([0, 1]);
    expect(result!.state.boxes[0]).toBe(2);
    expect(result!.state.claimed).toBe(1);
  });

  it("rejects occupied edges and the wrong seat", () => {
    const state = applySetup(setup(), 1);
    expect(playEdge(state, "h-0-0", 2)).toBeNull();
    expect(playEdge(state, "nope", 1)).toBeNull();
    const drawn = playEdge(state, "h-0-0", 1)!.state;
    expect(playEdge(drawn, "h-0-0", 1)).toBeNull();
  });

  it("finishes when every box is claimed", () => {
    const state = applySetup(
      setup({
        size: 3,
        preBoxes: [[0, 0, 1], [0, 1, 1], [0, 2, 1], [1, 0, 1], [1, 1, 1], [1, 2, 1], [2, 0, 1], [2, 1, 1]],
        preEdges: [["h-3-2", 1]],
      }),
      1,
    );
    expect(state.claimed).toBe(8);
    expect(state.over).toBe(false);
    // The last box (2,2) has h-2-2, v-2-2 and h-3-2 already; v-2-3 completes it.
    const result = playEdge(state, "v-2-3", 1);
    expect(result).not.toBeNull();
    expect(result!.gained).toBe(1);
    expect(result!.state.claimed).toBe(9);
    expect(result!.state.over).toBe(true);
  });

  it("checks objectives", () => {
    const state = applySetup(setup({ preBoxes: [[0, 0, 1], [0, 1, 1], [1, 0, 2]] }), 1);
    expect(state.scores).toEqual([2, 1]);
    expect(meetsObjective({ type: "win" }, state)).toBe(true);
    expect(meetsObjective({ type: "winBy", n: 2 }, state)).toBe(false);
    expect(meetsObjective({ type: "minScore", n: 2 }, state)).toBe(true);
    expect(meetsObjective({ type: "minScore", n: 3 }, state)).toBe(false);
  });

  it("measures whether the objective is still reachable", () => {
    const state = applySetup(
      setup({ size: 3, preBoxes: [[0, 0, 2], [0, 1, 2], [1, 0, 2], [1, 1, 2]] }),
      1,
    );
    expect(state.scores).toEqual([0, 4]);
    expect(objectiveReachable({ type: "win" }, state)).toBe(true);
    expect(objectiveReachable({ type: "winBy", n: 1 }, state)).toBe(true);
    expect(objectiveReachable({ type: "winBy", n: 2 }, state)).toBe(false);
    expect(objectiveReachable({ type: "minScore", n: 5 }, state)).toBe(true);
    expect(objectiveReachable({ type: "minScore", n: 6 }, state)).toBe(false);
  });
});

describe("dots-and-boxes bot", () => {
  it("takes a box when one is available", () => {
    const state = applySetup(
      setup({ preEdges: [["h-0-0", 1], ["h-1-0", 2], ["v-0-0", 1]] }),
      1,
    );
    expect(gainOf(state, "v-0-1")).toBe(1);
    expect(pickMove(state, 0, seededRandom(7))).toBe("v-0-1");
  });

  it("avoids handing over a third side when a safe edge exists", () => {
    const state = applySetup(setup({ preEdges: [["h-0-0", 1], ["h-1-0", 1]] }), 1);
    expect(givesThird(state, "v-0-0")).toBe(true);
    expect(givesThird(state, "v-0-1")).toBe(true);
    const move = pickMove(state, 0, seededRandom(3));
    expect(move).not.toBeNull();
    expect(givesThird(state, move!)).toBe(false);
  });

  it("plays a full deterministic round to completion", () => {
    let state = applySetup(setup({ size: 4 }), 1);
    const random = seededRandom(99);
    let moves = 0;
    while (!state.over && moves < 200) {
      const seat = state.turn;
      const key = pickMove(state, seat === 2 ? 0.4 : 0, random);
      expect(key).not.toBeNull();
      const result = playEdge(state, key!, seat);
      expect(result).not.toBeNull();
      state = result!.state;
      moves += 1;
    }
    expect(state.over).toBe(true);
    expect(state.claimed).toBe(16);
    expect(moves).toBeLessThanOrEqual(40);
    expect(freeKeys(state)).toHaveLength(0);
  });

  it("uses a deterministic seeded RNG", () => {
    const first = seededRandom(12345);
    const second = seededRandom(12345);
    const a = [first(), first(), first(), first()];
    const b = [second(), second(), second(), second()];
    expect(a).toEqual(b);
    expect(seededRandom(1)()).not.toBe(seededRandom(2)());
  });

  it("tracks side counts for the counts cheat", () => {
    const state = applySetup(setup({ preEdges: [["h-0-0", 1], ["v-0-0", 2]] }), 1);
    expect(sideCount(state, 0, 0)).toBe(2);
    expect(sideCount(state, 1, 1)).toBe(0);
  });
});
