// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import {
  PROGRESS_KEY,
  emptyProgress,
  loadProgress,
  resetProgress,
  saveProgress,
} from "./session";

describe("rise-of-empires progress", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("new game wipes campaign progress but keeps manual save slots", () => {
    const progress = emptyProgress();
    progress.unlocked = 20;
    progress.last = 20;
    progress.best["19"] = 900;
    progress.wins = 7;
    progress.losses = 3;
    saveProgress(progress);
    localStorage.setItem("gamespace.v2.save.rise-of-empires.1", "manual-slot");

    expect(resetProgress(loadProgress())).toEqual(emptyProgress());
    expect(loadProgress()).toEqual(emptyProgress());
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}")).toMatchObject({
      unlocked: 1,
      last: 1,
      best: {},
      wins: 0,
      losses: 0,
    });
    expect(localStorage.getItem("gamespace.v2.save.rise-of-empires.1")).toBe("manual-slot");
  });
});
