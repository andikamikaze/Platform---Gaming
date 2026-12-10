import { describe, expect, it } from "vitest";
import {
  CELL,
  TRACK,
  type LudoAiConfig,
  type LudoLevelData,
  applyRoll,
  createMatch,
  hintPawn,
  movablePawns,
  mulberry32,
  normalizeAi,
  normalizeObjective,
  normalizeSetup,
  pawnPoint,
  pickBestPawn,
  playOut,
  stackOffsets,
  trackCellIndex,
} from "./logic";

const AI: LudoAiConfig = {
  jitter: 0,
  captureW: 100,
  finishW: 100,
  enterW: 20,
  releaseW: 50,
  safeW: 10,
  threatW: 5,
};

function testLevel(overrides: Partial<LudoLevelData> = {}): LudoLevelData {
  return {
    name: "Test",
    setup: { red: [-1, -1, -1, -1], blue: [-1, -1, -1, -1] },
    ai: AI,
    objective: { type: "win" },
    tip: "",
    ...overrides,
  };
}

describe("ludo board", () => {
  it("keeps the legacy 52-cell track and seat start cells", () => {
    expect(TRACK).toHaveLength(52);
    expect(new Set(TRACK.map(([col, row]) => `${col},${row}`)).size).toBe(52);
    expect(TRACK[0]).toEqual([1, 6]);
    expect(trackCellIndex(0, 0)).toBe(0);
    expect(trackCellIndex(1, 0)).toBe(26);
    expect(trackCellIndex(0, 51)).toBe(51);
    expect(trackCellIndex(1, 51)).toBe(25);
  });

  it("maps pawn positions to yard, track, stretch and home points", () => {
    const yard = pawnPoint(0, -1, 2);
    expect(yard).toEqual({ x: 70, y: 170 });
    const start = pawnPoint(0, 0, 0);
    expect(start).toEqual({ x: TRACK[0]![0] * CELL + CELL / 2, y: TRACK[0]![1] * CELL + CELL / 2 });
    const stretch = pawnPoint(0, 51, 0);
    expect(stretch).toEqual({ x: 1 * CELL + CELL / 2, y: 7 * CELL + CELL / 2 });
    const home = pawnPoint(1, 56, 0);
    expect(home).toEqual({ x: 341, y: 300 });
  });

  it("fans out stacked pawns with the legacy radii", () => {
    expect(stackOffsets(1)).toEqual([{ x: 0, y: 0 }]);
    expect(stackOffsets(2)).toHaveLength(2);
    expect(stackOffsets(3)).toHaveLength(3);
    expect(stackOffsets(4)).toHaveLength(4);
    expect(stackOffsets(6)).toHaveLength(6);
  });
});

describe("ludo rules", () => {
  it("only lets a 6 leave the yard and blocks overshooting home", () => {
    expect(movablePawns([-1, -1, -1, -1], 5)).toEqual([]);
    expect(movablePawns([-1, -1, -1, -1], 6)).toEqual([0, 1, 2, 3]);
    expect(movablePawns([55, 54, 56, -1], 2)).toEqual([1]);
    expect(movablePawns([55, 54, 56, -1], 1)).toEqual([0, 1]);
  });

  it("moves the only legal pawn and hands the turn over", () => {
    const start = createMatch({ red: [0, -1, -1, -1], blue: [-1, -1, -1, -1] }, 0);
    const after = applyRoll(start, 0, 3, { type: "win" });
    expect(after.pawns[0][0]).toBe(3);
    expect(after.rolls[0]).toBe(1);
    expect(after.turn).toBe(1);
    expect(after.phase).toBe("roll");
  });

  it("keeps the turn after a six", () => {
    const start = createMatch({ red: [-1, 56, 56, 56], blue: [-1, -1, -1, -1] }, 0);
    const after = applyRoll(start, 0, 6, { type: "win" });
    expect(after.pawns[0][0]).toBe(0);
    expect(after.turn).toBe(0);
    expect(after.phase).toBe("roll");
  });

  it("forfeits the turn after three sixes in a row", () => {
    let state = createMatch({ red: [-1, 56, 56, 56], blue: [-1, -1, -1, -1] }, 0);
    state = applyRoll(state, 0, 6, { type: "win" });
    state = applyRoll(state, 0, 6, { type: "win" });
    state = applyRoll(state, 0, 6, { type: "win" });
    expect(state.turn).toBe(1);
    expect(state.sixes).toBe(0);
    expect(state.msg).toContain("third 6");
  });

  it("captures a rival on a shared cell and rolls again", () => {
    const start = createMatch({ red: [4, -1, -1, -1], blue: [31, -1, -1, -1] }, 0);
    const after = applyRoll(start, 0, 1, { type: "win" });
    expect(after.pawns[1][0]).toBe(-1);
    expect(after.caps[0]).toBe(1);
    expect(after.turn).toBe(0);
    expect(after.phase).toBe("roll");
  });

  it("never captures on a star cell", () => {
    const start = createMatch({ red: [7, -1, -1, -1], blue: [34, -1, -1, -1] }, 0);
    const after = applyRoll(start, 0, 1, { type: "win" });
    expect(after.pawns[1][0]).toBe(34);
    expect(after.caps[0]).toBe(0);
    expect(after.turn).toBe(1);
  });

  it("lets the shield protect Red from the AI", () => {
    const setup = { red: [5, -1, -1, -1], blue: [30, -1, -1, -1] } as const;
    const shielded = { ...createMatch({ red: [...setup.red], blue: [...setup.blue] }, 1), shield: true };
    const afterShield = applyRoll(shielded, 1, 1, { type: "win" });
    expect(afterShield.pawns[0][0]).toBe(5);
    expect(afterShield.caps[1]).toBe(0);

    const open = createMatch({ red: [...setup.red], blue: [...setup.blue] }, 1);
    const afterOpen = applyRoll(open, 1, 1, { type: "win" });
    expect(afterOpen.pawns[0][0]).toBe(-1);
    expect(afterOpen.caps[1]).toBe(1);
  });

  it("clears a home objective as soon as the human meets it", () => {
    const level = testLevel({
      setup: { red: [55, -1, -1, -1], blue: [-1, -1, -1, -1] },
      objective: { type: "home", count: 1 },
    });
    const after = applyRoll(createMatch(level.setup, 0), 0, 1, level.objective);
    expect(after.winner).toBe(0);
    expect(after.levelCleared).toBe(true);
    expect(after.pawns[0][0]).toBe(56);
  });

  it("clears a capture objective early too", () => {
    const level = testLevel({
      setup: { red: [4, -1, -1, -1], blue: [31, -1, -1, -1] },
      objective: { type: "capture", count: 1 },
    });
    const after = applyRoll(createMatch(level.setup, 0), 0, 1, level.objective);
    expect(after.caps[0]).toBe(1);
    expect(after.winner).toBe(0);
    expect(after.levelCleared).toBe(true);
  });
});

describe("ludo AI", () => {
  it("prefers a capture over a quiet move", () => {
    const state = createMatch({ red: [16, -1, -1, -1], blue: [40, 0, -1, -1] }, 1);
    const pick = pickBestPawn(state, 1, [0, 1], 2, AI, () => 0);
    expect(pick).toBe(0);
  });

  it("prefers finishing a pawn when weights are equal", () => {
    const state = createMatch({ red: [10, 53, -1, -1], blue: [-1, -1, -1, -1] }, 0);
    state.phase = "choose";
    state.dice = 3;
    state.movable = [0, 1];
    expect(hintPawn(state, AI)).toBe(1);
  });

  it("seeds its RNG deterministically", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const other = mulberry32(43);
    const sequence = [first(), first(), first()];
    expect(sequence).toEqual([second(), second(), second()]);
    expect(sequence).not.toEqual([other(), other(), other()]);
    for (const value of sequence) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("ludo level helpers", () => {
  it("normalizes setup, AI weights and objectives", () => {
    expect(normalizeSetup({ red: [1, 2], blue: ["x", 99, -5, 3.6, 7] })).toEqual({
      red: [1, 2, -1, -1],
      blue: [-1, 56, -1, 4],
    });
    expect(normalizeAi({ jitter: -3, captureW: 12 })).toMatchObject({
      jitter: 0,
      captureW: 12,
      finishW: 95,
      enterW: 26,
      releaseW: 55,
      safeW: 12,
      threatW: 7,
    });
    expect(normalizeObjective({ type: "home", count: 9 })).toEqual({ type: "home", count: 4 });
    expect(normalizeObjective({ type: "capture" })).toEqual({ type: "capture", count: 1 });
    expect(normalizeObjective({ type: "nope" })).toEqual({ type: "win" });
  });

  it("plays a deterministic match to a winner", () => {
    const level = testLevel();
    const first = playOut(level, 7, 800);
    const second = playOut(level, 7, 800);
    expect(first).toEqual(second);
    expect(first.rolls).toBeGreaterThan(0);
    expect(first.winner).not.toBeNull();
  });
});
