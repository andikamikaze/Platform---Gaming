import { describe, expect, it } from "vitest";
import { type ArtSink, drawTankArt } from "./art";
import { TANK_TYPES } from "./logic";

/** Counts the rects painted for one tank without needing a canvas. */
function paint(kind: number, faction = 0): number {
  let rects = 0;
  const sink: ArtSink = {
    fillStyle: () => undefined,
    fillRect: () => {
      rects += 1;
    },
  };
  const type = TANK_TYPES[kind]!;
  drawTankArt(sink, 40, 40, 3, { kind, faction, hp: type.hp, maxHp: type.hp, pips: true });
  return rects;
}

describe("tank-battle tank art", () => {
  it("paints every tier", () => {
    for (let kind = 0; kind < TANK_TYPES.length; kind += 1) {
      expect(paint(kind), `tier ${kind}`).toBeGreaterThan(20);
    }
  });

  it("paints the enemy palette as well", () => {
    for (let kind = 0; kind < TANK_TYPES.length; kind += 1) {
      expect(paint(kind, 1), `enemy tier ${kind}`).toBeGreaterThan(20);
    }
  });

  it("gives every tank a distinct silhouette, not just a colour swap", () => {
    const signatures = TANK_TYPES.map((_, kind) => {
      const rects: string[] = [];
      const sink: ArtSink = {
        fillStyle: () => undefined,
        fillRect: (x, y, w, h) => {
          rects.push(`${x},${y},${w},${h}`);
        },
      };
      // Fixed hp and no pips so the geometry is the only thing compared.
      drawTankArt(sink, 60, 60, 3, { kind, faction: 0, hp: 5, maxHp: 5, pips: false });
      return rects.join(";");
    });
    expect(new Set(signatures).size).toBe(TANK_TYPES.length);
  });
});
