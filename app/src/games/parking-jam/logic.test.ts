import { describe, expect, it } from "vitest";
import {
  EXIT_ROW,
  applyMove,
  blockersAhead,
  botChoose,
  cellsOf,
  generateEndless,
  immediateWin,
  isSolved,
  isValidLevel,
  keyOf,
  legalMoves,
  makeRng,
  occupied,
  solveInfo,
  type Car,
} from "./logic";
import { parkingJamCampaign } from "./levels";

function mainCar(x: number, y = EXIT_ROW): Car {
  return { id: 0, x, y, len: 2, horiz: true, main: true };
}

describe("parking jam rules", () => {
  it("lists car cells and occupancy", () => {
    const car: Car = { id: 1, x: 2, y: 3, len: 3, horiz: false };
    expect(cellsOf(car)).toEqual([
      [2, 3],
      [2, 4],
      [2, 5],
    ]);
    expect([...occupied([car], -1)].sort()).toEqual(["2,3", "2,4", "2,5"]);
    expect(occupied([car], 1).size).toBe(0);
  });

  it("only slides cars along their own axis into free cells", () => {
    const cars: Car[] = [mainCar(0), { id: 1, x: 2, y: 0, len: 3, horiz: false }];
    const moves = legalMoves(cars);
    expect(moves.every((move) => move.id === 1)).toBe(true);
    expect(moves.map((move) => move.y)).toEqual([1, 2, 3]);

    const cleared = applyMove(cars, 1, 2, 3);
    expect(legalMoves(cleared).some((move) => move.id === 0 && move.x === 4)).toBe(true);
  });

  it("detects the escape", () => {
    expect(isSolved([mainCar(4)])).toBe(true);
    expect(isSolved([mainCar(3)])).toBe(false);
    expect(keyOf([mainCar(1), { id: 1, x: 2, y: 0, len: 3, horiz: false }])).toBe("1,2;2,0");
  });

  it("solves the first campaign level at its par", () => {
    const level = parkingJamCampaign.levels[0]?.data;
    expect(level).toBeDefined();
    if (!level) return;
    const info = solveInfo(level.cars, { maxNodes: 20_000, maxDepth: 40 });
    expect(info.par).toBe(level.par);
    expect(info.move).not.toBeNull();
    expect(solveInfo([mainCar(4)])).toEqual({ par: 0, move: null });
    expect(solveInfo(level.cars, { maxNodes: 1 }).par).toBe(-1);
  });

  it("validates layouts and rejects overlapping or exit-lane cars", () => {
    const first = parkingJamCampaign.levels[0]?.data.cars ?? [];
    expect(isValidLevel(first)).toBe(true);
    expect(isValidLevel([])).toBe(false);
    expect(isValidLevel([{ id: 0, x: 0, y: 1, len: 2, horiz: true, main: true }])).toBe(false);
    expect(
      isValidLevel([
        mainCar(0),
        { id: 1, x: 1, y: EXIT_ROW, len: 2, horiz: true },
      ]),
    ).toBe(false);
    expect(
      isValidLevel([
        mainCar(0),
        { id: 1, x: 4, y: EXIT_ROW, len: 2, horiz: true },
      ]),
    ).toBe(false);
  });

  it("counts exit blockers", () => {
    const cars: Car[] = [
      mainCar(0),
      { id: 1, x: 2, y: 0, len: 3, horiz: false },
      { id: 2, x: 4, y: 4, len: 2, horiz: true },
    ];
    expect(blockersAhead(cars)).toBe(1);
  });

  it("seeds its RNG deterministically", () => {
    const first = makeRng(42);
    const second = makeRng(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(makeRng(42)()).not.toBe(makeRng(43)());
  });

  it("generates deterministic, solvable endless levels", () => {
    const first = generateEndless(101);
    const second = generateEndless(101);
    expect(first).toEqual(second);
    expect(isValidLevel(first.cars)).toBe(true);
    expect(first.par).toBeGreaterThanOrEqual(1);
    expect(solveInfo(first.cars, { maxNodes: 20_000, maxDepth: 40 }).par).toBeGreaterThanOrEqual(1);
  }, 120_000);

  it("bot takes an immediate win", () => {
    const cars = [mainCar(3)];
    expect(immediateWin(cars)).not.toBeNull();
    const move = botChoose(cars);
    expect(move).not.toBeNull();
    if (!move) return;
    expect(isSolved(applyMove(cars, move.id, move.x, move.y))).toBe(true);
  });
});
