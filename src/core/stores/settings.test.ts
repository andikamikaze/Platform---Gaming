// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { AUTO_LOCK_DEFAULT_MINUTES, autoLockDelayMs, clampAutoLockMinutes, settingsStore } from "./settings";

beforeEach(() => {
  settingsStore.setState({ autoLock: true, autoLockMinutes: AUTO_LOCK_DEFAULT_MINUTES });
});

describe("auto-lock settings", () => {
  it("defaults to five minutes", () => {
    expect(settingsStore.getState().autoLockMinutes).toBe(5);
  });

  it("clamps picked minutes into the wheel range", () => {
    expect(clampAutoLockMinutes(-3)).toBe(0);
    expect(clampAutoLockMinutes(120)).toBe(99);
    expect(clampAutoLockMinutes(4.4)).toBe(4);
  });

  it("never locks instantly at zero", () => {
    expect(autoLockDelayMs(0)).toBe(60_000);
    expect(autoLockDelayMs(5)).toBe(300_000);
    expect(autoLockDelayMs(99)).toBe(99 * 60_000);
  });

  it("stores the picked timeout", () => {
    settingsStore.getState().setAutoLockMinutes(12);
    expect(settingsStore.getState().autoLockMinutes).toBe(12);
    settingsStore.getState().setAutoLockMinutes(500);
    expect(settingsStore.getState().autoLockMinutes).toBe(99);
  });
});
