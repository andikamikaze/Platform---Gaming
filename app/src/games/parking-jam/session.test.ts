import { describe, expect, it } from "vitest";
import { solveInfo } from "./logic";
import { ParkingJamSession } from "./session";

describe("parking jam session", () => {
  it("solves level 1, records the best and unlocks level 2", () => {
    const session = new ParkingJamSession();
    expect(session.levelIndex).toBe(1);
    expect(session.best).toBeNull();

    let guard = 0;
    while (session.phase === "playing" && guard < 20) {
      guard += 1;
      const move = solveInfo(session.cars, { maxNodes: 20_000, maxDepth: 40 }).move;
      expect(move).not.toBeNull();
      if (!move) break;
      expect(session.slide(move)).toBe(true);
    }

    expect(session.phase).toBe("won");
    expect(session.moves).toBe(2);
    expect(session.best).toBe(2);
    expect(session.unlocked).toBe(2);
    expect(session.cleared).toBe(1);
  });

  it("rejects illegal slides and undoes legal ones", () => {
    const session = new ParkingJamSession();
    expect(session.slide({ id: 0, x: 99, y: 2 })).toBe(false);
    const move = solveInfo(session.cars, { maxNodes: 20_000, maxDepth: 40 }).move;
    expect(move).not.toBeNull();
    if (!move) return;
    expect(session.slide(move)).toBe(true);
    expect(session.moves).toBe(1);
    expect(session.undo()).toBe(true);
    expect(session.moves).toBe(0);
    expect(session.phase).toBe("playing");
  });

  it("marks cheats as assisted but still unlocks the next level", () => {
    const session = new ParkingJamSession();
    const blocker = session.cars.find((car) => !car.main);
    expect(blocker).toBeDefined();
    if (blocker) expect(session.tow(blocker.id)).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.escape()).toBe(true);
    expect(session.phase).toBe("won");
    expect(session.unlocked).toBe(2);
    expect(session.best).toBeNull();
  });

  it("restarts from the same deal without losing progress", () => {
    const session = new ParkingJamSession();
    const initial = session.cars.map((car) => `${car.id}:${car.x},${car.y}`).join("|");
    const move = solveInfo(session.cars, { maxNodes: 20_000, maxDepth: 40 }).move;
    if (move) session.slide(move);
    session.restart();
    expect(session.cars.map((car) => `${car.id}:${car.x},${car.y}`).join("|")).toBe(initial);
    expect(session.moves).toBe(0);
    expect(session.phase).toBe("playing");
  });
});
