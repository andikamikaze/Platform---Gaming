import { describe, expect, it } from "vitest";
import { hauntedZoom } from "./view";

describe("haunted-house camera zoom", () => {
  it("zooms in on desktop stages", () => {
    expect(hauntedZoom(1517, 909)).toBe(2.5);
    expect(hauntedZoom(1366, 768)).toBe(2);
  });

  it("keeps a playable window on tablets and phones", () => {
    expect(hauntedZoom(768, 1024)).toBe(1);
    expect(hauntedZoom(390, 844)).toBe(1);
    expect(hauntedZoom(320, 480)).toBe(1);
  });

  it("caps at 3x on very large displays", () => {
    expect(hauntedZoom(3840, 2160)).toBe(3);
  });
});
