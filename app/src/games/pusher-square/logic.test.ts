import { describe, expect, it } from "vitest";
import {
  countBlocks,
  countBlocksOnTargets,
  generateEndlessLevel,
  isWon,
  move,
  parseMap,
  solveLevel,
  starsForMoves,
} from "./logic";
import { levelConfig } from "./levels";

describe("pusher-square rules", () => {
  it("parses the legacy map legend", () => {
    const state = parseMap(["#####", "#@$*#", "# & #", "#####"]);
    expect(state.rows).toBe(4);
    expect(state.cols).toBe(5);
    expect(state.pusher).toEqual({ r: 1, c: 1 });
    expect(state.targets).toBe(2);
    expect(countBlocks(state)).toBe(2);
    expect(countBlocksOnTargets(state)).toBe(1);
  });

  it("pushes blocks but never pulls them", () => {
    let state = parseMap(["######", "#@$  #", "#    #", "######"]);
    const pushed = move(state, "right");
    expect(pushed.moved).toBe(true);
    expect(pushed.pushed).toBe(true);
    state = pushed.state;
    expect(state.pusher).toEqual({ r: 1, c: 2 });
    expect(state.grid[1]?.[3]?.block).toBe(true);

    // Walk back around... a simple left step and then right pushes nothing.
    const back = move(state, "left");
    expect(back.moved).toBe(true);
    const again = move(back.state, "right");
    expect(again.moved).toBe(true);
    expect(again.pushed).toBe(false);
    expect(again.state.grid[1]?.[3]?.block).toBe(true);
  });

  it("cannot push a block into a wall or another block", () => {
    const againstWall = parseMap(["#####", "#@$##", "#   #", "#####"]);
    expect(move(againstWall, "right").moved).toBe(false);

    const twoBlocks = parseMap(["######", "#@$$ #", "#    #", "######"]);
    expect(move(twoBlocks, "right").moved).toBe(false);
  });

  it("detects wins only when every target holds a block", () => {
    const state = parseMap(["#####", "#@$*#", "#   #", "#####"]);
    expect(isWon(state)).toBe(false);
    const won = move(state, "right");
    expect(won.moved).toBe(true);
    expect(isWon(won.state)).toBe(true);
  });

  it("awards stars against par", () => {
    expect(starsForMoves(10, 10)).toBe(3);
    expect(starsForMoves(12, 10)).toBe(2);
    expect(starsForMoves(14, 10)).toBe(1);
  });
});

describe("pusher-square solver and generator", () => {
  it("solves a legacy level and returns a coherent first push", () => {
    const state = parseMap(levelConfig(1).map);
    const result = solveLevel(state);
    expect(result.solved).toBe(true);
    expect(result.pushes).toBeGreaterThan(0);
    expect(result.path.length).toBe(result.pushes);
    const first = result.path[0];
    expect(first).toBeDefined();
    if (!first) return;
    const cols = state.cols;
    const delta = first.direction === "up" ? -cols : first.direction === "down" ? cols : first.direction === "left" ? -1 : 1;
    expect(first.to - first.from).toBe(delta);
    const fromRow = Math.floor(first.from / cols);
    const fromCol = first.from % cols;
    expect(state.grid[fromRow]?.[fromCol]?.block).toBe(true);
    const toRow = Math.floor(first.to / cols);
    const toCol = first.to % cols;
    expect(state.grid[toRow]?.[toCol]?.wall).not.toBe(true);
    expect(state.grid[toRow]?.[toCol]?.block).not.toBe(true);
  });

  it("reports unsolvable layouts instead of looping forever", () => {
    const state = parseMap(["#####", "#@$##", "#  *#", "#####"]);
    const result = solveLevel(state);
    expect(result.solved).toBe(false);
  });

  it("generates deterministic, solvable endless levels", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.map).toEqual(second.map);

    const state = parseMap(first.map);
    expect(countBlocks(state)).toBe(state.targets);
    expect(isWon(state)).toBe(false);
    expect(solveLevel(state, 500_000).solved).toBe(true);

    expect(generateEndlessLevel(101).map).not.toEqual(generateEndlessLevel(102).map);
  });

  it("exposes generated levels through the campaign after level 100", () => {
    const level = levelConfig(101);
    expect(level.name).toBe("Endless 1");
    expect(level.objective.type).toBe("solve");
    expect(level.map.length).toBeGreaterThan(0);
  });
});
