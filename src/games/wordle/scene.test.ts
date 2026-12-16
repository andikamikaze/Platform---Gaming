// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The stamp routing
// under test is pure data: score -> shape, key id -> pixel label, legend text.
vi.mock("phaser", () => {
  class Scene {
    constructor(_config?: unknown) {}
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { PIXEL_TEXT_SIZES } from "../../engine/pixel";
import { wordleGame } from "./index";
import { LEGEND, keyFontSize, keyLabelFor, stampForScore, tileFontSize } from "./scene";

describe("wordle scene stamp routing", () => {
  it("codes exact, present and absent by shape, not colour alone", () => {
    expect(stampForScore("ok")).toBe("tick");
    expect(stampForScore("near")).toBe("dot");
    expect(stampForScore("no")).toBe("cross");
    expect(stampForScore(undefined)).toBe("none");
  });

  it("keeps the legend labels and order for tiles and keys", () => {
    expect(LEGEND.map((item) => item.label)).toEqual(["EXACT", "ELSEWHERE", "ABSENT"]);
    expect(LEGEND.map((item) => item.stamp)).toEqual(["tick", "dot", "cross"]);
    expect(LEGEND.map((item) => item.score)).toEqual(["ok", "near", "no"]);
  });

  it("labels BACK as DEL pixel text instead of a glyph", () => {
    expect(keyLabelFor("BACK")).toBe("DEL");
    expect(keyLabelFor("ENTER")).toBe("ENTER");
    expect(keyLabelFor("Q")).toBe("Q");
  });

  it("only uses the tested pixel text sizes", () => {
    for (const size of [18, 24, 30, 40, 52, 64]) {
      expect(PIXEL_TEXT_SIZES).toContain(tileFontSize(size));
    }
    for (const height of [28, 36, 44, 48]) {
      expect(PIXEL_TEXT_SIZES).toContain(keyFontSize("Q", height));
      expect(PIXEL_TEXT_SIZES).toContain(keyFontSize("ENTER", height));
    }
    expect(tileFontSize(64)).toBeGreaterThan(tileFontSize(20));
    expect(keyFontSize("BACK", 44)).toBe(12);
  });

  it("declares pixelArt rendering and text pad labels", () => {
    expect(wordleGame.meta.pixelArt).toBe(true);
    const labels = (wordleGame.meta.pad?.actions ?? []).map((action) => action.label);
    expect(labels).toEqual(["Hint", "Restart"]);
    for (const label of labels) expect(label.length).toBeGreaterThan(1);
  });
});
