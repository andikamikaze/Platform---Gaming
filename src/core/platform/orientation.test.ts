// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyOrientation, readOrientation, watchOrientation } from "./orientation";

afterEach(() => {
  delete document.documentElement.dataset.orientation;
  vi.restoreAllMocks();
});

describe("orientation", () => {
  it("reads portrait and landscape from the viewport", () => {
    expect(readOrientation({ innerWidth: 390, innerHeight: 844 })).toBe("portrait");
    expect(readOrientation({ innerWidth: 844, innerHeight: 390 })).toBe("landscape");
    expect(readOrientation({ innerWidth: 500, innerHeight: 500 })).toBe("landscape");
  });

  it("writes the mode to the html data attribute", () => {
    applyOrientation("portrait");
    expect(document.documentElement.dataset.orientation).toBe("portrait");
    applyOrientation("landscape");
    expect(document.documentElement.dataset.orientation).toBe("landscape");
  });

  it("reports changes once and stops after cleanup", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });

    const changes = vi.fn();
    const stop = watchOrientation(changes);
    expect(document.documentElement.dataset.orientation).toBe("portrait");

    Object.defineProperty(window, "innerWidth", { configurable: true, value: 844 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 390 });
    window.dispatchEvent(new Event("resize"));
    expect(changes).toHaveBeenCalledWith("landscape");

    // Same dimensions: no duplicate callback.
    window.dispatchEvent(new Event("resize"));
    expect(changes).toHaveBeenCalledTimes(1);

    stop();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    window.dispatchEvent(new Event("resize"));
    expect(changes).toHaveBeenCalledTimes(1);
  });
});
