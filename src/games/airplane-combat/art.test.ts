import { describe, expect, it } from "vitest";
import { ART_ROLES, FOE_ART, PLAYER_ART, artHeight, artWidth, resolvePalette, type SpriteArt } from "./art";
import { CRAFTS, ENEMY, type EnemyKey } from "./logic";

function expectWellFormed(name: string, art: SpriteArt): void {
  const width = artWidth(art);
  expect(width, `${name} has no pixels`).toBeGreaterThan(0);
  expect(artHeight(art), `${name} has no rows`).toBeGreaterThan(0);
  for (const [index, row] of art.rows.entries()) {
    expect(row.length, `${name} row ${index} is not full width`).toBe(width);
    for (const ch of row) {
      if (ch === ".") continue;
      expect(art.palette[ch], `${name} uses unmapped character "${ch}"`).toBeDefined();
    }
  }
}

describe("airplane-combat art", () => {
  it("defines a well-formed sprite for every player craft", () => {
    for (const key of CRAFTS) expectWellFormed(`player ${key}`, PLAYER_ART[key]);
  });

  it("defines a well-formed sprite for every foe", () => {
    for (const key of Object.keys(ENEMY) as EnemyKey[]) expectWellFormed(`foe ${key}`, FOE_ART[key]);
  });

  it("gives every craft and foe a distinct silhouette", () => {
    const playerShapes = CRAFTS.map((key) => PLAYER_ART[key].rows.join("\n"));
    expect(new Set(playerShapes).size).toBe(CRAFTS.length);
    const foeShapes = (Object.keys(ENEMY) as EnemyKey[]).map((key) => FOE_ART[key].rows.join("\n"));
    expect(new Set(foeShapes).size).toBe(foeShapes.length);
  });

  it("resolves roles to concrete colours", () => {
    const colors = { body: 1, shade: 2, light: 3, glass: 4, warm: 5, hot: 6, cool: 7, ink: 8 };
    const resolved = resolvePalette(PLAYER_ART.fighter, colors);
    expect(resolved.B).toBe(1);
    expect(resolved.K).toBe(8);
    expect(Object.keys(ART_ROLES).every((ch) => resolved[ch] !== undefined)).toBe(true);
  });
});
