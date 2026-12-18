import { describe, expect, it } from "vitest";
import {
  FIXED_DT,
  RALLY_STYLES,
  SAMPLE_SPACING,
  SURFACES,
  buildTrack,
  formatTime,
  ghostAt,
  hashString,
  idleInput,
  isLevelSolvable,
  levelProblems,
  makeCar,
  makeSolvable,
  mulberry32,
  rankCars,
  stepCar,
  type RallyLevelData,
} from "./logic";

const validLevel = (): RallyLevelData => ({
  id: 1,
  name: "Debut Aspal",
  seed: "RR-001",
  surface: "asphalt",
  laps: 1,
  pace: 1.55,
  rivals: 0,
  skill: 0.5,
  damage: false,
  notes: false,
});

describe("rally-racer helpers", () => {
  it("hashes seeds stably", () => {
    expect(hashString("RR-001")).toBe(hashString("RR-001"));
    expect(hashString("RR-001")).not.toBe(hashString("RR-002"));
  });

  it("generates deterministic pseudo-random numbers in [0,1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("formats race times like the legacy HUD", () => {
    expect(formatTime(65.5)).toBe("1:05.50");
    expect(formatTime(9.05)).toBe("0:09.05");
    expect(formatTime(null)).toBe("--:--.--");
    expect(formatTime(Number.NaN)).toBe("--:--.--");
  });

  it("interpolates recorded ghost frames", () => {
    expect(ghostAt([], 1)).toBeNull();
    const pose = ghostAt([0, 0, 0, 100, 40, 100], 0.025);
    expect(pose).not.toBeNull();
    expect(pose?.x).toBe(50);
    expect(pose?.y).toBe(20);
    expect(pose?.a).toBeCloseTo(0.5);
    const end = ghostAt([0, 0, 0, 100, 40, 100], 10);
    expect(end?.x).toBe(100);
  });
});

describe("rally-racer track generation", () => {
  it("builds the same track for the same seed", () => {
    const first = buildTrack("RR-TEST", "mixed");
    const second = buildTrack("RR-TEST", "mixed");
    expect(first.N).toBe(second.N);
    expect(first.pts[0]).toEqual(second.pts[0]);
    expect(first.surf).toEqual(second.surf);
    expect(first.bounds).toEqual(second.bounds);
  });

  it("builds a closed loop with valid surfaces", () => {
    const track = buildTrack("RR-CLOSED", "asphalt");
    expect(track.N).toBeGreaterThan(50);
    expect(track.pts).toHaveLength(track.N);
    expect(track.ang).toHaveLength(track.N);
    expect(track.R).toHaveLength(track.N);
    expect(track.surf).toHaveLength(track.N);
    expect(track.cp).toHaveLength(7);

    const first = track.pts[0] ?? [0, 0];
    const last = track.pts[track.N - 1] ?? [0, 0];
    const gap = Math.hypot(first[0] - last[0], first[1] - last[1]);
    expect(gap).toBeLessThan(SAMPLE_SPACING * 3);

    for (const surface of track.surf) {
      expect(SURFACES[surface]).toBeDefined();
    }
    expect(track.bounds[0]).toBeLessThan(track.bounds[2]);
    expect(track.bounds[1]).toBeLessThan(track.bounds[3]);
  });

  it("validates tracks with a bot lap before racing", () => {
    const track = makeSolvable("RR-SOLVABLE", "gravel");
    expect(track.par).not.toBeNull();
    expect(track.par ?? 0).toBeGreaterThan(1);
    // Cached: a second call returns the exact same track.
    expect(makeSolvable("RR-SOLVABLE", "gravel")).toBe(track);
  });
});

describe("rally-racer stage variety", () => {
  it("keeps the legacy circuit shape when no style is given", () => {
    expect(buildTrack("RR-STYLE", "mixed")).toEqual(
      buildTrack("RR-STYLE", "mixed", { style: "circuit", theme: "fields" }),
    );
  });

  it("builds a drivable, distinct track for every layout style", () => {
    const shapes = new Map<string, { corners: number; width: number; height: number }>();
    for (const style of RALLY_STYLES) {
      const track = makeSolvable(`RR-LAYOUT-${style}`, "mixed", { style, theme: "fields" });
      expect(track.style).toBe(style);
      expect(track.par).not.toBeNull();
      expect(track.par ?? 0).toBeGreaterThan(1);
      const [minX, minY, maxX, maxY] = track.bounds;
      shapes.set(style, { corners: track.notes.length, width: maxX - minX, height: maxY - minY });
    }
    const sprint = shapes.get("sprint");
    const winding = shapes.get("winding");
    const circuit = shapes.get("circuit");
    // Sprint is a stretched loop (long straights), winding packs more corners.
    expect((sprint?.width ?? 0) / (sprint?.height ?? 1)).toBeGreaterThan(1.6);
    expect((circuit?.width ?? 0) / (circuit?.height ?? 1)).toBeLessThan(1.6);
    expect(winding?.corners ?? 0).toBeGreaterThan(sprint?.corners ?? 0);
  }, 120_000);

  it("adds mud as a real, slow surface", () => {
    expect(SURFACES.mud.grip).toBeLessThan(SURFACES.dirt.grip);
    expect(SURFACES.mud.speed).toBeLessThan(SURFACES.asphalt.speed);
    const track = buildTrack("RR-MUD", "mud");
    expect(new Set(track.surf)).toEqual(new Set(["mud"]));
  });

  it("keeps a stable theme on the track", () => {
    const forest = buildTrack("RR-THEME", "mixed", { style: "winding", theme: "forest" });
    expect(forest.theme).toBe("forest");
    expect(buildTrack("RR-THEME", "mixed", { style: "winding", theme: "forest" })).toEqual(forest);
  });
});

describe("rally-racer level validation", () => {
  it("accepts a well-formed level", () => {
    expect(levelProblems(validLevel())).toEqual([]);
    expect(isLevelSolvable(validLevel())).toBe(true);
  });

  it("reports malformed levels", () => {
    expect(levelProblems({ ...validLevel(), name: " " })).toContain("Level name is empty.");
    expect(levelProblems({ ...validLevel(), laps: 0 })).not.toEqual([]);
    expect(levelProblems({ ...validLevel(), surface: "lava" as RallyLevelData["surface"] })).not.toEqual([]);
    expect(levelProblems({ ...validLevel(), style: "lava" as RallyLevelData["style"] })).not.toEqual([]);
    expect(levelProblems({ ...validLevel(), theme: "void" as RallyLevelData["theme"] })).not.toEqual([]);
    expect(levelProblems({ ...validLevel(), pace: 0.5 })).not.toEqual([]);
    expect(levelProblems({ ...validLevel(), rivals: 9 })).not.toEqual([]);
    expect(isLevelSolvable({ ...validLevel(), pace: 0.5 })).toBe(false);
  });
});

describe("rally-racer car physics", () => {
  it("accelerates with gas and coasts without it", () => {
    const track = makeSolvable("RR-PHYSICS", "asphalt");
    const car = makeCar(track, { name: "Test", color: "#ef4444", slot: 0, bias: 1, phase: 0 });
    for (let i = 0; i < 60; i += 1) {
      stepCar(track, car, { ...idleInput(), gas: true }, FIXED_DT, {});
    }
    const movingSpeed = car.vf;
    expect(movingSpeed).toBeGreaterThan(0);
    for (let i = 0; i < 120; i += 1) {
      stepCar(track, car, idleInput(), FIXED_DT, {});
    }
    expect(car.vf).toBeLessThan(movingSpeed);
  });

  it("ranks finishers ahead of cars still racing", () => {
    const track = makeSolvable("RR-RANK", "asphalt");
    const leader = makeCar(track, { name: "A", color: "#ef4444", slot: 0, bias: 1, phase: 0 });
    const chaser = makeCar(track, { name: "B", color: "#3b82f6", slot: 1, bias: -1, phase: 1 });
    chaser.prog = 100;
    leader.prog = 40;
    expect(rankCars([leader, chaser])[0]).toBe(chaser);
    leader.finished = true;
    leader.finishTime = 30;
    expect(rankCars([leader, chaser])[0]).toBe(leader);
  });
});
