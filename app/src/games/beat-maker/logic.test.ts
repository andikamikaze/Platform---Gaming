import { describe, expect, it } from "vitest";
import {
  ROWS,
  STEPS,
  TRACKS,
  calcCampaignScore,
  cellKey,
  cellSet,
  hintCell,
  isValidCell,
  mulberry32,
  sanitizeSeq,
  seqKey,
  stepMs,
  toggleCell,
} from "./logic";

describe("beat-maker rules", () => {
  it("keeps the legacy 8x16 drum kit", () => {
    expect(ROWS).toBe(8);
    expect(STEPS).toBe(16);
    expect(TRACKS).toHaveLength(8);
    expect(TRACKS[0]?.name).toBe("Kick");
    expect(TRACKS[7]?.name).toBe("Cowbell");
  });

  it("toggles pads without mutating the input", () => {
    const start = [{ r: 0, s: 0 }];
    const added = toggleCell(start, 1, 4);
    expect(added.on).toBe(true);
    expect(added.seq).toEqual([
      { r: 0, s: 0 },
      { r: 1, s: 4 },
    ]);
    expect(start).toEqual([{ r: 0, s: 0 }]);

    const removed = toggleCell(added.seq, 0, 0);
    expect(removed.on).toBe(false);
    expect(removed.seq).toEqual([{ r: 1, s: 4 }]);
  });

  it("ignores out-of-range pads", () => {
    expect(isValidCell(0, 0)).toBe(true);
    expect(isValidCell(7, 15)).toBe(true);
    expect(isValidCell(8, 0)).toBe(false);
    expect(isValidCell(0, 16)).toBe(false);
    const result = toggleCell([], -1, 3);
    expect(result.on).toBe(false);
    expect(result.seq).toEqual([]);
  });

  it("cleans legacy patterns by clamping, deduping and sorting", () => {
    const clean = sanitizeSeq([
      { r: 3, s: 5 },
      { r: 3, s: 5 },
      { r: -2, s: 99 },
      { r: 0, s: 1 },
    ]);
    expect(clean).toEqual([
      { r: 0, s: 1 },
      { r: 3, s: 5 },
      { r: 0, s: 15 },
    ]);
  });

  it("scores exactly like the legacy campaign formula", () => {
    const target = [
      { r: 0, s: 0 },
      { r: 1, s: 4 },
      { r: 0, s: 8 },
      { r: 1, s: 12 },
    ];
    expect(calcCampaignScore(target, target)).toBe(100);
    expect(calcCampaignScore(target, [])).toBe(0);
    expect(calcCampaignScore(target, target.slice(0, 2))).toBe(50);
    expect(calcCampaignScore(target, [...target, { r: 7, s: 15 }])).toBe(88);
    expect(calcCampaignScore(target, [{ r: 7, s: 15 }])).toBe(0);
  });

  it("finds the first missing target pad for hints", () => {
    const target = [
      { r: 0, s: 0 },
      { r: 1, s: 4 },
      { r: 0, s: 8 },
    ];
    expect(hintCell(target, [])).toEqual({ r: 0, s: 0 });
    expect(hintCell(target, [{ r: 0, s: 0 }])).toEqual({ r: 1, s: 4 });
    expect(hintCell(target, target)).toBeNull();
  });

  it("derives step timing and cell keys from the grid", () => {
    expect(stepMs(120)).toBe(125);
    expect(stepMs(60)).toBe(250);
    expect(cellKey(0, 0)).toBe(0);
    expect(cellKey(7, 15)).toBe(127);
    const set = cellSet([
      { r: 0, s: 0 },
      { r: 7, s: 15 },
      { r: 0, s: 0 },
    ]);
    expect(set.size).toBe(2);
    expect(
      seqKey([
        { r: 1, s: 4 },
        { r: 0, s: 0 },
      ]),
    ).toBe("0:0|1:4");
  });

  it("seeds a deterministic PRNG", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const other = mulberry32(43);
    const a = [first(), first(), first()];
    const b = [second(), second(), second()];
    expect(a).toEqual(b);
    expect(a).not.toEqual([other(), other(), other()]);
    expect(a.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});
