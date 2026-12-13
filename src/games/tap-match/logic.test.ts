import { describe, expect, it } from "vitest";
import {
  SIZE,
  type BoardState,
  allGroups,
  boardFromFlat,
  chooseBotTap,
  collapse,
  findGroup,
  generateLevel,
  groupPoints,
  hasMove,
  simulateGreedy,
  tileAt,
} from "./logic";

function makeBoard(colorAt: (r: number, c: number) => number): BoardState {
  const flat: number[] = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) flat.push(colorAt(r, c));
  }
  return boardFromFlat(flat, 12345);
}

describe("tap-match rules", () => {
  it("scores groups with the legacy curve", () => {
    expect(groupPoints(2)).toBe(20);
    expect(groupPoints(3)).toBe(35);
    expect(groupPoints(5)).toBe(95);
    expect(groupPoints(6)).toBe(140);
  });

  it("flood-fills only 4-connected same-color tiles", () => {
    const board = makeBoard((r, c) => ((r === 0 && c <= 1) || (r === 1 && c === 0) ? 1 : 2));
    expect(findGroup(board.tiles, 0, 0)).toHaveLength(3);
    expect(findGroup(board.tiles, 1, 1)).toHaveLength(61);
  });

  it("lists only tappable groups, biggest first", () => {
    const board = makeBoard((r, c) => {
      if ((r === 0 && c <= 1) || (r === 1 && c === 0)) return 1;
      if (r === 7 && c >= 6) return 2;
      return (r + c) % 2 === 0 ? 3 : 4;
    });
    const groups = allGroups(board.tiles);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveLength(3);
    expect(groups[1]).toHaveLength(2);
  });

  it("detects whether any move is left", () => {
    const checker = makeBoard((r, c) => (r + c) % 2);
    expect(hasMove(checker.tiles)).toBe(false);
    const pair = makeBoard((r, c) => (r === 3 && c <= 1 ? 0 : (r + c) % 2 + 1));
    expect(hasMove(pair.tiles)).toBe(true);
  });

  it("collapses with gravity and deterministic refills", () => {
    const board = makeBoard((r, c) =>
      c === 0 ? (r <= 5 ? r + 1 : 0) : (r + c) % 2 === 0 ? 8 : 9,
    );
    const group = findGroup(board.tiles, 7, 0);
    expect(group).toHaveLength(2);

    const first = collapse(board, group, 4);
    const second = collapse(board, group, 4);
    expect(first.points).toBe(groupPoints(2));
    // Rows 0..5 fell two cells; the ids (not just colors) moved with them.
    expect(tileAt(first.state.tiles, 7, 0)?.k).toBe(6);
    expect(tileAt(first.state.tiles, 2, 0)?.k).toBe(1);
    expect(tileAt(first.state.tiles, 2, 0)?.id).toBe(tileAt(board.tiles, 0, 0)?.id);
    expect(first.state.tiles.flat().map((tile) => tile.k)).toEqual(second.state.tiles.flat().map((tile) => tile.k));
  });

  it("reads flat legacy boards row-major", () => {
    const flat = Array.from({ length: SIZE * SIZE }, (_, index) => index % 3);
    const board = boardFromFlat(flat, 7);
    expect(tileAt(board.tiles, 0, 0)?.k).toBe(0);
    expect(tileAt(board.tiles, 1, 0)?.k).toBe(2);
    expect(tileAt(board.tiles, 7, 7)?.k).toBe(0);
  });

  it("generates deterministic levels that the greedy solver can finish", () => {
    const options = { colors: 4, moves: 10, target: 850 };
    const level = generateLevel(123456, options);
    expect(generateLevel(123456, options)).toEqual(level);
    expect(level.board).toHaveLength(SIZE * SIZE);
    expect(level.board.every((k) => k >= 0 && k < level.colors)).toBe(true);
    expect(level.potential).toBeGreaterThanOrEqual(level.target);

    const replay = simulateGreedy(boardFromFlat(level.board, level.seed, level.nextId), level.moves, level.colors);
    expect(replay).toBe(level.potential);
  });

  it("picks bot taps deterministically from the seeded RNG", () => {
    const board = makeBoard((r, c) => Math.floor((r * SIZE + c) / 5) % 4);
    const first = chooseBotTap(board.tiles, 99);
    const second = chooseBotTap(board.tiles, 99);
    expect(first).not.toBeNull();
    expect(first?.cell).toEqual(second?.cell);
    expect(first?.rng).toBe(second?.rng);
  });
});
