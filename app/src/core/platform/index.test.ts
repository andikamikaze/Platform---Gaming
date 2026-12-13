// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { detectPlatform, createPlatform } from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("platform detection", () => {
  it("defaults to web", () => {
    expect(detectPlatform({})).toBe("web");
  });

  it("detects a native Capacitor shell", () => {
    expect(detectPlatform({ Capacitor: { isNativePlatform: () => true } })).toBe("capacitor");
  });

  it("ignores Capacitor when it reports web", () => {
    expect(detectPlatform({ Capacitor: { isNativePlatform: () => false } })).toBe("web");
  });

  it("detects Tauri", () => {
    expect(detectPlatform({ __TAURI_INTERNALS__: {} })).toBe("tauri");
  });
});

describe("web platform adapter", () => {
  it("is not native", () => {
    const adapter = createPlatform({});
    expect(adapter.kind).toBe("web");
    expect(adapter.isNative).toBe(false);
  });

  it("does not lock orientation outside fullscreen", async () => {
    const adapter = createPlatform({});
    await expect(adapter.lockOrientation("landscape")).resolves.toBe(false);
  });

  it("vibrates for haptics when the browser supports it", async () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...navigator, vibrate });
    const adapter = createPlatform({});
    await adapter.haptic("heavy");
    expect(vibrate).toHaveBeenCalledWith(30);
  });
});
