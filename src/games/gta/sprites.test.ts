import { describe, expect, it } from "vitest";
import { VEHICLES } from "./logic";
import {
  DIRS,
  carGrids,
  dirFromAngle,
  dirFromVector,
  pedGrids,
  projectBuilding,
} from "./sprites";

describe("direction mapping", () => {
  it("snaps world angles to four billboard facings", () => {
    expect(dirFromAngle(0)).toBe("e");
    expect(dirFromAngle(Math.PI / 2)).toBe("s");
    expect(dirFromAngle(Math.PI)).toBe("w");
    expect(dirFromAngle(-Math.PI / 2)).toBe("n");
    expect(dirFromAngle(Math.PI * 2)).toBe("e");
    expect(dirFromAngle(Math.PI * 1.5)).toBe("n");
  });

  it("snaps movement vectors to a facing", () => {
    expect(dirFromVector(1, 0)).toBe("e");
    expect(dirFromVector(-1, 0)).toBe("w");
    expect(dirFromVector(0, 1)).toBe("s");
    expect(dirFromVector(0, -1)).toBe("n");
    expect(dirFromVector(0.7, 0.3)).toBe("e");
    expect(dirFromVector(0.3, 0.7)).toBe("s");
  });
});

describe("building projection", () => {
  it("keeps the facades inside the footprint and the roof under 24px", () => {
    const samples = [
      { x: 200, y: 400, w: 160, h: 120 },
      { x: 280, y: 480, w: 160, h: 120, poi: "ammo" },
      { x: 1280, y: 760, w: 240, h: 160, poi: "bank" },
      { x: 600, y: 1000, w: 80, h: 80 },
    ];
    for (const b of samples) {
      const projection = projectBuilding(b);
      expect(projection.height).toBeGreaterThan(0);
      expect(projection.height).toBeLessThanOrEqual(24);
      expect(projection.roof.y).toBe(b.y - projection.height);
      expect(projection.roof.y + projection.roof.h).toBe(projection.facade.y);
      expect(projection.facade.y + projection.facade.h).toBe(b.y + b.h);
      expect(projection.facade.x).toBe(b.x);
      expect(projection.depth).toBe(b.y + b.h);
    }
  });

  it("is deterministic for the same footprint", () => {
    const b = { x: 240, y: 520, w: 120, h: 80 };
    expect(projectBuilding(b)).toEqual(projectBuilding(b));
  });
});

describe("car sprite banks", () => {
  it("builds matching body/detail grids for every type and facing", () => {
    for (const spec of VEHICLES) {
      for (const dir of DIRS) {
        const layers = carGrids(spec, dir);
        expect(layers.body.length).toBeGreaterThan(8);
        expect(layers.detail.length).toBe(layers.body.length);
        const width = layers.body[0]?.length ?? 0;
        expect(width).toBeGreaterThan(10);
        for (const row of layers.body) expect(row.length).toBe(width);
        for (const row of layers.detail) expect(row.length).toBe(width);
        expect(layers.body.join("")).toMatch(/[BLD]/);
        expect(layers.detail.join("")).toMatch(/K/);
      }
    }
  });

  it("mirrors the west facing of the east sprite", () => {
    const spec = VEHICLES[0];
    if (!spec) throw new Error("missing sedan");
    const east = carGrids(spec, "e");
    const west = carGrids(spec, "w");
    const mirrored = east.body.map((row) => [...row].reverse().join(""));
    expect(west.body).toEqual(mirrored);
  });
});

describe("ped sprite banks", () => {
  it("keeps a fixed 12x19 billboard for every facing and frame", () => {
    for (const dir of DIRS) {
      for (const frame of [0, 1, 2]) {
        const rows = pedGrids(dir, frame);
        expect(rows.length).toBe(19);
        for (const row of rows) expect(row.length).toBe(12);
      }
    }
  });

  it("mirrors the west facing of the east sprite", () => {
    const east = pedGrids("e", 1);
    const west = pedGrids("w", 1);
    expect(west).toEqual(east.map((row) => [...row].reverse().join("")));
  });
});
