import { describe, expect, it } from "vitest";
import { HIDDEN_PALETTE, type NinjaPose, mirrorRows, ninjaPalette, ninjaRows } from "./sprites";

const POSES: NinjaPose[] = [
  "idle",
  "runA",
  "runB",
  "runC",
  "runD",
  "jump",
  "fall",
  "land",
  "climbA",
  "climbB",
  "aim",
  "strike",
  "crouch",
];

describe("stickman-ninja sprites", () => {
  it("keeps every frame rectangular and palette-valid", () => {
    const palette = ninjaPalette(0);
    for (const pose of POSES) {
      const rows = ninjaRows(pose);
      expect(rows.length, pose).toBeGreaterThan(10);
      const width = rows[0]?.length ?? 0;
      expect(width, pose).toBe(12);
      for (const row of rows) {
        expect(row, pose).toHaveLength(width);
        for (const ch of row) expect(ch === "." || palette[ch] !== undefined, `${pose}: ${ch}`).toBe(true);
      }
    }
  });

  it("mirrors rows without losing width", () => {
    const rows = ninjaRows("runA");
    const mirrored = mirrorRows(rows);
    expect(mirrored).toHaveLength(rows.length);
    expect(mirrored[5]).toBe([...(rows[5] ?? "")].reverse().join(""));
  });

  it("gives the rival and hidden states their own palettes", () => {
    expect(ninjaPalette(1).b).not.toBe(ninjaPalette(0).b);
    expect(HIDDEN_PALETTE.b).not.toBe(ninjaPalette(0).b);
  });
});
