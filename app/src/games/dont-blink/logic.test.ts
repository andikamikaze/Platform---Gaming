import { describe, expect, it } from "vitest";
import {
  CHANGE_KINDS,
  COLORS,
  FIND_MS,
  SHAPE_IDS,
  beforeCells,
  changedIndices,
  isSolvable,
  isValidCell,
  makeRound,
  mulberry32,
  type DontBlinkRound,
  type DontBlinkSpec,
} from "./logic";

function spec(overrides: Partial<DontBlinkSpec> = {}): DontBlinkSpec {
  return { n: 2, kind: "color", watchMs: 4500, findMs: FIND_MS, seed: 1001, ...overrides };
}

describe("dont-blink rules", () => {
  it("keeps a deterministic seeded RNG", () => {
    const first = mulberry32(1001);
    const second = mulberry32(1001);
    const third = mulberry32(1002);
    const values = [first(), first(), first()];
    expect(values).toEqual([second(), second(), second()]);
    expect(values).not.toEqual([third(), third(), third()]);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("reproduces the legacy level 1 board", () => {
    const round = makeRound(spec());
    expect(round.n).toBe(2);
    expect(round.target).toBe(2);
    expect(round.cells).toHaveLength(4);
    expect(round.cells[0]).toEqual({ shape: "circle", color: "#f59e0b", big: false });
    expect(round.watched[2]).toEqual({ shape: "diamond", color: "#f472b6", big: false });
    expect(round.cells[2]).toEqual({ shape: "diamond", color: "#34d399", big: false });
    expect(round.watchMs).toBe(4500);
  });

  it("reproduces the legacy level 50 and 100 boards", () => {
    const level50 = makeRound(spec({ n: 5, kind: "shape", watchMs: 3000, seed: 1050 }));
    expect(level50.target).toBe(24);

    const level100 = makeRound(spec({ n: 6, kind: "color", watchMs: 1500, seed: 1100 }));
    expect(level100.target).toBe(10);
    expect(level100.watched[10]).toEqual({ shape: "hexagon", color: "#f472b6", big: false });
    expect(level100.cells[10]).toEqual({ shape: "hexagon", color: "#f59e0b", big: false });
  });

  it("reproduces the legacy endless boards", () => {
    const level101 = makeRound(spec({ n: 5, kind: "color", watchMs: 1700, seed: 2654686706 }));
    expect(level101.target).toBe(20);
    const level102 = makeRound(spec({ n: 6, kind: "size", watchMs: 1670, seed: 2654677635 }));
    expect(level102.target).toBe(13);
    expect(level102.cells[13]?.big).toBe(true);
  });

  it("is deterministic per seed and changes with the seed", () => {
    expect(makeRound(spec())).toEqual(makeRound(spec()));
    expect(makeRound(spec())).not.toEqual(makeRound(spec({ seed: 1002 })));
  });

  it("always changes exactly one cell in the declared way", () => {
    for (const kind of CHANGE_KINDS) {
      for (const seed of [1, 7, 1001, 2654686706]) {
        for (const n of [2, 3, 6]) {
          const round = makeRound(spec({ n, kind, watchMs: 3000, seed }));
          expect(isSolvable(round), `${kind}/${seed}/${n}`).toBe(true);
          expect(changedIndices(round)).toEqual([round.target]);
        }
      }
    }
  });

  it("restores the target to its watched look", () => {
    const round = makeRound(spec());
    const before = beforeCells(round);
    expect(before[round.target]).toEqual(round.watched[round.target]);
    expect(before[0]).toEqual(round.cells[0]);
    expect(before).not.toBe(round.watched);
  });

  it("rejects rounds with no change, two changes or the wrong kind", () => {
    const round = makeRound(spec());
    const other = (round.target + 1) % round.cells.length;
    const twoChanges: DontBlinkRound = {
      ...round,
      cells: round.cells.map((cell, index) =>
        index === other ? { ...cell, color: cell.color === "#ef4444" ? "#f59e0b" : "#ef4444" } : cell,
      ),
    };
    expect(isSolvable(twoChanges)).toBe(false);

    const noChange: DontBlinkRound = {
      ...round,
      cells: round.cells.map((cell, index) =>
        index === round.target ? { ...(round.watched[round.target] ?? cell) } : cell,
      ),
    };
    expect(isSolvable(noChange)).toBe(false);

    expect(isSolvable({ ...round, kind: "shape" })).toBe(false);
    expect(isSolvable({ ...round, target: other })).toBe(false);
    expect(isSolvable(null)).toBe(false);
  });

  it("applies the slow-watch cheat factor", () => {
    const normal = makeRound(spec());
    const slow = makeRound(spec(), true);
    expect(slow.watchMs).toBe(Math.round(normal.watchMs * 2.5));
    expect(slow.cells).toEqual(normal.cells);
    expect(slow.target).toBe(normal.target);
  });

  it("validates the legacy shape and color palette", () => {
    expect(SHAPE_IDS).toHaveLength(6);
    expect(COLORS).toHaveLength(6);
    expect(isValidCell({ shape: "circle", color: "#ef4444", big: false })).toBe(true);
    expect(isValidCell({ shape: "blob", color: "#ef4444", big: false })).toBe(false);
    expect(isValidCell({ shape: "circle", color: "#000000", big: false })).toBe(false);
    expect(isValidCell({ shape: "circle", color: "#ef4444", big: "yes" as unknown as boolean })).toBe(false);
  });
});
