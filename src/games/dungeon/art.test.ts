import { describe, expect, it } from "vitest";
import { ACTOR_ART } from "./art";

describe("dungeon actor art", () => {
  it("keeps every character bitmap rectangular", () => {
    for (const [kind, art] of Object.entries(ACTOR_ART)) {
      art.frames.forEach((frame, index) => {
        expect(new Set(frame.rows.map((row) => row.length)).size, `${kind} frame ${index}`).toBe(1);
      });
    }
  });

  it("maps every character used in a bitmap to a palette colour", () => {
    for (const [kind, art] of Object.entries(ACTOR_ART)) {
      for (const frame of art.frames) {
        for (const row of frame.rows) {
          for (const ch of row) {
            if (ch === ".") continue;
            expect(art.palette[ch], `${kind} uses "${ch}"`).toBeDefined();
          }
        }
      }
    }
  });
});
