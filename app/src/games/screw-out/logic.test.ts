import { describe, expect, it } from "vitest";
import {
  type BoardState,
  type LevelPanel,
  applyPick,
  bestMove,
  generateEndlessLevel,
  insidePanel,
  isAccessible,
  isStuck,
  solveLevel,
  toPanels,
} from "./logic";

function makePanel(overrides: Partial<LevelPanel> = {}): LevelPanel {
  return {
    shape: "rect",
    x: 0,
    y: 0,
    w: 200,
    h: 150,
    z: 1,
    color: "#818cf8",
    screws: [],
    ...overrides,
  };
}

describe("screw-out rules", () => {
  it("only exposes screws that are not covered by a higher panel", () => {
    const state: BoardState = {
      panels: toPanels([
        makePanel({ z: 1, screws: [{ x: 100, y: 75, c: "r" }] }),
        makePanel({ z: 2, x: 50, y: 30, w: 100, h: 80, screws: [{ x: 100, y: 60, c: "a" }] }),
      ]),
      slots: [],
    };

    expect(isAccessible(state, 1, 0)).toBe(true);
    expect(isAccessible(state, 0, 0)).toBe(false);
    expect(applyPick(state, 0, 0).reason).toBe("buried");

    const after = applyPick(state, 1, 0);
    expect(after.ok).toBe(true);
    expect(after.removedPanel).toBe(true);
    expect(isAccessible(after.state, 0, 0)).toBe(true);
  });

  it("knows ellipse interiors, not just their bounding box", () => {
    const ellipse = { shape: "ellipse" as const, x: 0, y: 0, w: 100, h: 100 };
    expect(insidePanel(ellipse, 50, 50)).toBe(true);
    expect(insidePanel(ellipse, 2, 2)).toBe(false);
  });

  it("clears a tray slot after three screws of the same colour", () => {
    let state: BoardState = {
      panels: toPanels([
        makePanel({
          screws: [
            { x: 20, y: 20, c: "r" },
            { x: 40, y: 20, c: "r" },
            { x: 60, y: 20, c: "r" },
            { x: 80, y: 20, c: "a" },
          ],
        }),
      ]),
      slots: [],
    };

    state = applyPick(state, 0, 0).state;
    expect(state.slots).toEqual([{ c: "r", n: 1 }]);
    state = applyPick(state, 0, 1).state;
    expect(state.slots).toEqual([{ c: "r", n: 2 }]);
    const third = applyPick(state, 0, 2);
    expect(third.cleared).toBe(true);
    expect(third.state.slots).toEqual([]);
  });

  it("rejects a fourth colour when the tray is full", () => {
    let state: BoardState = {
      panels: toPanels([
        makePanel({
          screws: [
            { x: 20, y: 20, c: "r" },
            { x: 40, y: 20, c: "a" },
            { x: 60, y: 20, c: "b" },
            { x: 80, y: 20, c: "g" },
          ],
        }),
      ]),
      slots: [],
    };
    state = applyPick(state, 0, 0).state;
    state = applyPick(state, 0, 1).state;
    state = applyPick(state, 0, 2).state;
    expect(state.slots).toHaveLength(3);

    const blocked = applyPick(state, 0, 3);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe("full");
    expect(isStuck(state)).toBe(true);
  });

  it("loosens a tight screw before extracting it", () => {
    let state: BoardState = {
      panels: toPanels([makePanel({ screws: [{ x: 30, y: 30, c: "b", tight: true }] })]),
      slots: [],
    };
    const first = applyPick(state, 0, 0);
    expect(first.ok).toBe(true);
    expect(first.loosened).toBe(true);
    expect(first.state.panels[0]?.screws[0]?.loose).toBe(true);
    expect(first.state.panels[0]?.screws[0]?.out).toBe(false);

    state = first.state;
    const second = applyPick(state, 0, 0);
    expect(second.ok).toBe(true);
    expect(second.loosened).toBe(false);
    expect(second.state.panels[0]?.screws[0]?.out).toBe(true);
    expect(second.state.panels[0]?.alive).toBe(false);
  });

  it("suggests an accessible, legal move", () => {
    const state: BoardState = {
      panels: toPanels([makePanel({ screws: [{ x: 30, y: 30, c: "g" }] })]),
      slots: [],
    };
    const move = bestMove(state);
    expect(move).toEqual({ pi: 0, si: 0 });
  });
});

describe("screw-out solver and generator", () => {
  it("solves a simple board and reports the first move", () => {
    const info = solveLevel([
      makePanel({
        screws: [
          { x: 20, y: 20, c: "r" },
          { x: 40, y: 20, c: "r" },
          { x: 60, y: 20, c: "r" },
        ],
      }),
    ]);
    expect(info.solvable).toBe(true);
    expect(info.firstMove).not.toBeNull();
  });

  it("reports impossible trays as unsolvable", () => {
    expect(
      solveLevel([
        makePanel({
          screws: [
            { x: 20, y: 20, c: "r" },
            { x: 40, y: 20, c: "r" },
            { x: 60, y: 20, c: "a" },
          ],
        }),
      ]).solvable,
    ).toBe(false);
  });

  it("generates the same endless level for the same index", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.panels.length).toBeGreaterThan(0);
    expect(first.time).toBeGreaterThan(0);
    expect(generateEndlessLevel(102)).not.toEqual(first);
  });
});
