import { describe, expect, it } from "vitest";
import {
  NET_Y,
  type BadmintonLevel,
  autoShot,
  generateEndlessLevel,
  isLevelSolvable,
  levelProblems,
  makeShuttle,
  pointsWon,
  predictLanding,
  resolveShot,
  stepShuttle,
  type ShuttleEvent,
} from "./logic";

function fly(shuttle: ReturnType<typeof makeShuttle>, limit = 2000): ShuttleEvent | null {
  let event: ShuttleEvent | null = null;
  let guard = 0;
  while (!event && guard++ < limit) event = stepShuttle(shuttle, 16);
  return event;
}

describe("badminton scoring", () => {
  it("uses rally scoring with win-by and cap", () => {
    expect(pointsWon(10, 10)).toBeNull();
    expect(pointsWon(11, 9)).toBe(0);
    expect(pointsWon(9, 11)).toBe(1);
    expect(pointsWon(11, 10)).toBeNull();
    expect(pointsWon(12, 10)).toBe(0);
    expect(pointsWon(15, 14)).toBe(0);
    expect(pointsWon(14, 15)).toBe(1);
    expect(pointsWon(8, 8, 9, 9, 1)).toBeNull();
    expect(pointsWon(9, 8, 9, 9, 1)).toBe(0);
  });
});

describe("badminton shuttle physics", () => {
  it("lands in court and awards the point to the other side", () => {
    const shuttle = makeShuttle(240, 600, 100, 0, -120, 0, 0);
    shuttle.sideTop = 1;
    const event = fly(shuttle);
    expect(event?.type).toBe("land");
    if (event?.type === "land") {
      expect(event.in).toBe(true);
      expect(event.winner).toBe(1);
    }
  });

  it("stops at the net when the shuttle is too low", () => {
    const shuttle = makeShuttle(240, 460, 50, 0, -200, 0, 0);
    shuttle.sideTop = 1;
    const event = fly(shuttle, 200);
    expect(event?.type).toBe("net");
    expect(event?.winner).toBe(1);
    expect(event?.y).toBe(NET_Y);
  });

  it("penalises a serve that lands short of the service line", () => {
    const shuttle = makeShuttle(240, 470, 150, 0, -156, 0, 0);
    shuttle.serving = true;
    shuttle.sideTop = 1;
    const event = fly(shuttle);
    expect(event?.type).toBe("land");
    if (event?.type === "land") {
      expect(event.in).toBe(false);
      expect(event.winner).toBe(1);
    }
  });

  it("resolves a clear toward the opponent half and predicts its landing", () => {
    const shuttle = makeShuttle(240, 600, 80, 0, 0, 0, 0);
    const type = resolveShot(shuttle, "clear", 0, 240, 1);
    expect(type).toBe("clear");
    expect(shuttle.vy).toBeLessThan(0);
    expect(shuttle.serving).toBe(false);
    const landing = predictLanding(shuttle, 1);
    expect(landing).not.toBeNull();
    expect(landing?.y).toBeLessThan(NET_Y);
  });

  it("downgrades an impossible smash to a clear", () => {
    const shuttle = makeShuttle(240, 600, 50, 0, 0, 0, 0);
    expect(resolveShot(shuttle, "smash", 0, 240, 1)).toBe("clear");
  });

  it("picks shots from height and distance", () => {
    const high = makeShuttle(240, 380, 130, 0, 0, 0, 0);
    expect(autoShot(high, 0.3)).toBe("smash");
    expect(autoShot(high, 0.7)).toBe("drop");
    expect(autoShot(high, 0.9)).toBe("clear");
    const mid = makeShuttle(240, 380, 60, 0, 0, 0, 0);
    expect(autoShot(mid, 0.3)).toBe("drop");
    expect(autoShot(mid, 0.9)).toBe("clear");
  });
});

describe("badminton levels", () => {
  it("flags malformed level data", () => {
    const bad: BadmintonLevel = {
      id: 0,
      name: "",
      target: 0,
      cap: 0,
      winBy: 3,
      ai: { speed: -1, reach: 0, think: 0, miss: 2, aimErr: -1 },
      shuttle: { dragMul: 0, gravMul: 0 },
      start: [5, 5],
      note: "",
    };
    expect(levelProblems(bad).length).toBeGreaterThan(3);
  });

  it("generates deterministic, valid endless levels", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(levelProblems(first)).toEqual([]);
    expect(isLevelSolvable(first)).toBe(true);
    for (const index of [104, 110, 150, 500]) {
      const level = generateEndlessLevel(index);
      expect(levelProblems(level), level.name).toEqual([]);
      expect(isLevelSolvable(level), level.name).toBe(true);
    }
  });
});
