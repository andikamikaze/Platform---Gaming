import { describe, expect, it } from "vitest";
import type Phaser from "phaser";
import { PIXEL_ICON_ROWS } from "../../assets/generated/pixel-icons.generated";
import {
  BOSS_ROWS,
  BRUTE_ROWS,
  RUNNER_ROWS,
  SURVIVOR_ROWS,
  WALKER_ROWS,
  ZOMBIE_ROWS,
  drawWall,
  flipRows,
  stampIcon,
  stampRows,
  wallKind,
} from "./art";
import { SKILLS } from "./logic";

interface Run {
  color: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Records Graphics fill commands without needing a WebGL context. */
function recorder(): { g: Phaser.GameObjects.Graphics; runs: Run[] } {
  const runs: Run[] = [];
  let color = 0;
  const g = {
    fillStyle(value: number) {
      color = value;
      return g;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      runs.push({ color, x, y, w, h });
      return g;
    },
  };
  return { g: g as unknown as Phaser.GameObjects.Graphics, runs };
}

describe("zombie art", () => {
  it("keeps every character bitmap rectangular", () => {
    for (const rows of [SURVIVOR_ROWS, WALKER_ROWS, RUNNER_ROWS, BRUTE_ROWS, BOSS_ROWS]) {
      expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    }
    for (const rows of Object.values(ZOMBIE_ROWS)) {
      expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    }
  });

  it("mirrors rows without losing width", () => {
    expect(flipRows(["AB.", ".CD"])).toEqual([".BA", "DC."]);
  });

  it("assigns every skill a real pixel icon", () => {
    for (const skill of SKILLS) {
      expect(PIXEL_ICON_ROWS[skill.icon as keyof typeof PIXEL_ICON_ROWS], skill.id).toBeDefined();
    }
  });

  it("picks wall variants deterministically across all three kinds", () => {
    const kinds = new Set(Array.from({ length: 40 }, (_, index) => wallKind(index)));
    expect(kinds).toEqual(new Set(["barricade", "crate", "tombstone"]));
    expect(wallKind(17)).toBe(wallKind(17));
  });

  it("stamps bitmaps as whole-pixel runs", () => {
    const { g, runs } = recorder();
    stampRows(g, ["XX", "XX"], { X: 0xff0000 }, 10, 10, 2);
    expect(runs).toHaveLength(2);
    expect(runs.every((run) => run.w === 4 && run.h === 2 && run.color === 0xff0000)).toBe(true);
  });

  it("draws a shadowed wall for every variant", () => {
    for (const index of [0, 1, 2]) {
      const { g, runs } = recorder();
      drawWall(g, 4, 4, 24, index);
      expect(runs.some((run) => run.color === 0x000000 && run.w === 24 && run.h === 24)).toBe(true);
      expect(new Set(runs.map((run) => run.color)).size).toBeGreaterThan(2);
    }
  });

  it("stamps a shared icon by name", () => {
    const { g, runs } = recorder();
    stampIcon(g, "heart", 20, 20, 2, 0xff0000);
    expect(runs.length).toBeGreaterThan(0);
    expect(runs.every((run) => run.color === 0xff0000)).toBe(true);
  });
});
