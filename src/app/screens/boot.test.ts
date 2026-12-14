// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { BootScreen } from "./boot";

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("boot screen", () => {
  it("mounts a segmented progress dialog with a skip path", () => {
    const boot = new BootScreen();
    boot.mount();
    expect(document.querySelector(".boot-screen")).not.toBeNull();
    expect(document.querySelectorAll(".boot-segment")).toHaveLength(20);
    expect(document.querySelector(".boot-skip")).not.toBeNull();
    boot.destroy();
  });

  it("finishes when skipped", async () => {
    vi.useFakeTimers();
    const boot = new BootScreen();
    boot.mount();
    const done = boot.run();
    boot.skip();
    await vi.advanceTimersByTimeAsync(200);
    await expect(done).resolves.toBeUndefined();
    expect(document.querySelector(".boot-screen")).toBeNull();
  });
});
