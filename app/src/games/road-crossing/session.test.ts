// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CAMPAIGN_LEVELS } from "./logic";
import { RoadCrossingSession } from "./session";

const STORAGE_KEY = "gamespace.v2.road-crossing";

function saveProgress(unlocked: number, bestRow: number): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, unlocked, bestRow }));
}

describe("road-crossing session resume", () => {
  beforeEach(() => localStorage.clear());

  it.each([100, 101] as const)("resumes a save at level %i and advances past it", (level) => {
    saveProgress(level, 321);
    const session = new RoadCrossingSession();

    expect(session.levelIndex).toBe(level);
    expect(session.level.id).toBe(level);
    expect(session.endless).toBe(level > CAMPAIGN_LEVELS);
    expect(session.bestRow).toBe(321);
    expect(session.bestLabel()).toBe("321");
    expect(session.levelLabel()).toBe(
      level > CAMPAIGN_LEVELS ? `Endless ${level}` : `Level ${level}/${CAMPAIGN_LEVELS}`,
    );
    expect(session.chipLabel()).toBe(
      level > CAMPAIGN_LEVELS ? `E${level - CAMPAIGN_LEVELS}` : `${level}/${CAMPAIGN_LEVELS}`,
    );

    session.next();
    expect(session.levelIndex).toBe(level + 1);

    session.restart();
    expect(session.levelIndex).toBe(level + 1);
  });
});
