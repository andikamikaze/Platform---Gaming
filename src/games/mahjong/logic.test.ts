import { describe, expect, it } from "vitest";
import {
  MAX_SYMBOLS,
  allPairs,
  createSeededRandom,
  dealBoard,
  findRemovalOrder,
  isFree,
  pairValue,
  repackLayout,
  reshuffleTiles,
  symbolKind,
  symbolNumber,
  verifySolution,
  type MahjongPosition,
} from "./logic";

function positions(...entries: Array<[number, number, number]>): MahjongPosition[] {
  return entries.map(([col, row, layer]) => ({ col, row, layer }));
}

describe("mahjong rules", () => {
  it("frees end tiles but not tiles blocked on both sides", () => {
    const row = positions([0, 0, 0], [2, 0, 0], [4, 0, 0]);
    expect(isFree(row, 0)).toBe(true);
    expect(isFree(row, 1)).toBe(false);
    expect(isFree(row, 2)).toBe(true);
  });

  it("covers lower tiles from the layer above", () => {
    const stack = positions([0, 0, 0], [0, 0, 1]);
    expect(isFree(stack, 0)).toBe(false);
    expect(isFree(stack, 1)).toBe(true);
    // Two rows away on the upper layer no longer overlaps.
    const offset = positions([0, 0, 0], [0, 2, 1]);
    expect(isFree(offset, 0)).toBe(true);
  });

  it("maps symbols to dot/bamboo faces and point values", () => {
    expect(pairValue(0)).toBe(1);
    expect(pairValue(8)).toBe(9);
    expect(pairValue(9)).toBe(1);
    expect(pairValue(17)).toBe(9);
    expect(symbolNumber(10)).toBe(2);
    expect(symbolKind(8)).toBe("dot");
    expect(symbolKind(9)).toBe("bamboo");
    expect(MAX_SYMBOLS).toBe(18);
  });

  it("finds a removal order for stacked layouts", () => {
    const layout = positions([0, 0, 0], [2, 0, 0], [0, 0, 1], [2, 0, 1]);
    const order = findRemovalOrder(layout);
    expect(order).not.toBeNull();
    expect(order).toHaveLength(2);
    expect(findRemovalOrder(positions([0, 0, 0]))).toBeNull();
  });

  it("deals deterministic boards whose stored solution replays", () => {
    const layout = positions([0, 0, 0], [2, 0, 0], [4, 0, 0], [0, 0, 1], [2, 0, 1], [4, 0, 1]);
    const first = dealBoard(layout, 42);
    const second = dealBoard(layout, 42);
    expect(first).toEqual(second);
    expect(first).not.toBeNull();
    if (!first) return;
    expect(verifySolution(first.tiles, first.solution)).toBe(true);
    expect(allPairs(first.tiles).length).toBeGreaterThan(0);
    const counts = new Map<number, number>();
    for (const tile of first.tiles) counts.set(tile.sym, (counts.get(tile.sym) ?? 0) + 1);
    for (const count of counts.values()) expect(count % 2).toBe(0);
  });

  it("reshuffles without changing the symbol multiset", () => {
    const deal = dealBoard(positions([0, 0, 0], [2, 0, 0], [0, 0, 1], [2, 0, 1]), 7);
    expect(deal).not.toBeNull();
    if (!deal) return;
    const next = reshuffleTiles(deal.tiles, 99);
    expect(next).not.toBeNull();
    if (!next) return;
    const symbols = (tiles: typeof deal.tiles): number[] => tiles.map((tile) => tile.sym).sort((a, b) => a - b);
    expect(symbols(next)).toEqual(symbols(deal.tiles));
    expect(findRemovalOrder(next)).not.toBeNull();
  });

  it("repacks remaining tiles into a flat, solvable grid", () => {
    const layout = repackLayout(10);
    expect(layout).toHaveLength(10);
    expect(layout.every((position) => position.layer === 0)).toBe(true);
    expect(findRemovalOrder(layout)).not.toBeNull();
  });

  it("keeps the seeded RNG deterministic", () => {
    const a = createSeededRandom(123);
    const b = createSeededRandom(123);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
