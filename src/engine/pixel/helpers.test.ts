import { describe, expect, it } from "vitest";
import type Phaser from "phaser";
import { ditherEllipse, ditherPolygon, fillPolygon } from "./graphics";
import { PALETTE, VGA, snapToPalette } from "./palette";
import { stampSprite } from "./sprites";

interface Run {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
}

/** Records Graphics calls without booting Phaser. */
function recorder(): { graphics: Phaser.GameObjects.Graphics; runs: Run[] } {
  const runs: Run[] = [];
  let color = 0;
  const graphics = {
    fillStyle(value: number) {
      color = value;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      runs.push({ x, y, w, h, color });
    },
  } as unknown as Phaser.GameObjects.Graphics;
  return { graphics, runs };
}

describe("pixel kit helpers", () => {
  it("snaps arbitrary colours to the VGA palette", () => {
    expect(snapToPalette(VGA.green)).toBe(VGA.green);
    expect(snapToPalette("#000000")).toBe(VGA.black);
    expect(PALETTE).toContain(snapToPalette(0x123456));
  });

  it("dithers an ellipse in bounded cells", () => {
    const { graphics, runs } = recorder();
    ditherEllipse(graphics, 50, 50, 20, 10, VGA.white);
    expect(runs.length).toBeGreaterThan(0);
    for (const run of runs) {
      expect(run.w).toBeGreaterThan(0);
      expect(run.h).toBeGreaterThan(0);
      expect(run.color).toBe(VGA.white);
    }
  });

  it("rasterises a polygon with scanline runs", () => {
    const { graphics, runs } = recorder();
    ditherPolygon(graphics, [[0, 0], [80, 0], [40, 60]], VGA.yellow, {
      rowStep: 4,
      period: 8,
      duty: 4,
    });
    expect(runs.length).toBeGreaterThan(0);
    for (const run of runs) {
      expect(run.w).toBeLessThanOrEqual(4);
      expect(run.h).toBe(2);
    }
  });

  it("fills a solid polygon one run per scanline", () => {
    const { graphics, runs } = recorder();
    fillPolygon(graphics, [[0, 0], [20, 0], [10, 20]], VGA.cyan);
    expect(runs.length).toBeGreaterThan(0);
    expect(runs[0]).toMatchObject({ y: 0, h: 1 });
    for (const run of runs) {
      expect(run.w).toBeGreaterThan(0);
      expect(run.h).toBe(1);
    }
    // Narrower toward the tip.
    expect(runs[runs.length - 1]?.w ?? 0).toBeLessThan(runs[0]?.w ?? 0);
  });

  it("stamps a bitmap centred on its origin", () => {
    const { graphics, runs } = recorder();
    stampSprite(graphics, ["XX", "XX"], { X: VGA.red }, 10, 10, 2);
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({ x: 8, y: 8, w: 4, h: 2, color: VGA.red });
  });
});
