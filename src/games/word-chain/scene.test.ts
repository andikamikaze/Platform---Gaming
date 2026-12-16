// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The stamp routing
// under test is pure data: tile role, feedback shape, timer shape, key labels.
vi.mock("phaser", () => {
  class Scene {
    constructor(_config?: unknown) {}
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { PIXEL_TEXT_SIZES } from "../../engine/pixel";
import { wordChainGame } from "./index";
import {
  URGENT_MS,
  feedbackStampFor,
  filledSegmentCount,
  keyFontSize,
  keyLabelFor,
  segmentCountForWidth,
  tileRole,
  timerStampFor,
} from "./scene";

describe("word-chain scene stamp routing", () => {
  it("codes seed, active link and played cards by shape, not colour alone", () => {
    expect(tileRole(0, 1)).toBe("start-active");
    expect(tileRole(0, 3)).toBe("start");
    expect(tileRole(1, 3)).toBe("played");
    expect(tileRole(2, 3)).toBe("active");
  });

  it("pairs each feedback kind with a distinct stamp shape", () => {
    expect(feedbackStampFor("good")).toBe("tick");
    expect(feedbackStampFor("bad")).toBe("cross");
    expect(feedbackStampFor("cheat")).toBe("bang");
    expect(feedbackStampFor("info")).toBe("dot");
  });

  it("stamps the clock by state at the legacy five-second threshold", () => {
    expect(URGENT_MS).toBe(5000);
    expect(timerStampFor(20000, false, false)).toBe("clock");
    expect(timerStampFor(5000, false, false)).toBe("bang");
    expect(timerStampFor(20000, true, false)).toBe("pause");
    expect(timerStampFor(20000, false, true)).toBe("pause");
  });

  it("keeps the segmented meter discrete and bounded", () => {
    expect(segmentCountForWidth(340)).toBe(34);
    expect(segmentCountForWidth(40)).toBe(10);
    expect(segmentCountForWidth(900)).toBe(36);
    expect(filledSegmentCount(1, 20, 20000)).toBe(20);
    expect(filledSegmentCount(0.5, 20, 10000)).toBe(10);
    expect(filledSegmentCount(0.01, 20, 100)).toBe(1);
    expect(filledSegmentCount(1, 20, 0)).toBe(0);
  });

  it("labels back/enter as Del/Add pixel text instead of glyphs", () => {
    expect(keyLabelFor("back")).toBe("Del");
    expect(keyLabelFor("enter")).toBe("Add");
    expect(keyLabelFor("Q")).toBe("Q");
  });

  it("only uses the tested pixel text sizes", () => {
    for (const height of [32, 40, 44, 48]) {
      expect(PIXEL_TEXT_SIZES).toContain(keyFontSize("Q", height));
      expect(PIXEL_TEXT_SIZES).toContain(keyFontSize("enter", height));
    }
    expect(keyFontSize("back", 44)).toBe(12);
  });

  it("declares pixelArt rendering and keeps the legacy pad labels", () => {
    expect(wordChainGame.meta.pixelArt).toBe(true);
    const labels = (wordChainGame.meta.pad?.actions ?? []).map((action) => action.label);
    expect(labels).toEqual(["Hint", "Keys", "Skip", "Add"]);
  });
});
