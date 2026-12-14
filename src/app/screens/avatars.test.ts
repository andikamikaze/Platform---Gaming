// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AVATAR_COUNT, avatarSVG, defaultAvatarFor } from "./avatars";

describe("pixel avatars", () => {
  it("ships a set of eight", () => {
    expect(AVATAR_COUNT).toBe(8);
  });

  it("renders a 16x16 multicolour pixel svg", () => {
    const svg = avatarSVG(0);
    expect(svg.getAttribute("viewBox")).toBe("0 0 16 16");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    const fills = [...svg.querySelectorAll("path")].map((path) => path.getAttribute("fill"));
    expect(fills.length).toBeGreaterThan(2);
    expect(new Set(fills).size).toBeGreaterThan(2);
  });

  it("gives every avatar a distinct face", () => {
    const faces = Array.from({ length: AVATAR_COUNT }, (_, index) => avatarSVG(index).outerHTML);
    expect(new Set(faces).size).toBe(AVATAR_COUNT);
  });

  it("maps a name to a stable in-range default", () => {
    expect(defaultAvatarFor("Ada")).toBe(defaultAvatarFor("Ada"));
    expect(defaultAvatarFor("Ada")).toBeLessThan(AVATAR_COUNT);
    expect(defaultAvatarFor("")).toBeGreaterThanOrEqual(0);
  });

  it("wraps out-of-range indexes instead of failing", () => {
    expect(avatarSVG(AVATAR_COUNT).querySelectorAll("path").length).toBe(
      avatarSVG(0).querySelectorAll("path").length,
    );
  });
});
