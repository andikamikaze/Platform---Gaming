// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { loadProgress, resetProgress, saveProgress } from "./session";

describe("city take over progress", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("new game clears saved campaign progress", () => {
    saveProgress({ unlocked: 12, best: { "4": 33.5 } });
    const progress = loadProgress();
    expect(progress.unlocked).toBe(12);
    expect(progress.best["4"]).toBe(33.5);

    resetProgress(progress);
    expect(progress.unlocked).toBe(1);
    expect(progress.best).toEqual({});

    const stored = loadProgress();
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
