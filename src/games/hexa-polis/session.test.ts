// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { loadProgress, resetProgress, saveProgress } from "./session";

describe("hexa polis progress", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("new game clears saved campaign progress", () => {
    saveProgress({ unlocked: 12, last: 12, best: { "4": 900 }, wins: 7, losses: 3 });
    const progress = loadProgress();
    expect(progress.unlocked).toBe(12);
    expect(progress.best["4"]).toBe(900);

    resetProgress(progress);
    expect(progress.unlocked).toBe(1);
    expect(progress.last).toBe(1);
    expect(progress.best).toEqual({});
    expect(progress.wins).toBe(0);
    expect(progress.losses).toBe(0);

    const stored = loadProgress();
    expect(stored.unlocked).toBe(1);
    expect(stored.last).toBe(1);
    expect(stored.best).toEqual({});
  });
});
