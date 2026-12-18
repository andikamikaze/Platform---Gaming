// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PokerSession } from "./session";

class ManualScheduler {
  private queue: Array<() => void> = [];

  later = (_ms: number, fn: () => void): void => {
    this.queue.push(fn);
  };

  clearTimers = (): void => {
    this.queue = [];
  };

  runNext(): void {
    this.queue.shift()?.();
  }
}

const KEY = "gamespace.v2.poker";

beforeEach(() => {
  localStorage.clear();
});

describe("poker session", () => {
  it("stays silent in the constructor and publishes on begin", () => {
    let hud = 0;
    const session = new PokerSession({ onHud: () => { hud += 1; } }, new ManualScheduler());
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.state?.phase).toBe("idle");

    session.begin();
    expect(hud).toBeGreaterThan(0);
    expect(session.level?.playerChips).toBe(1400);
    expect(session.state?.players[0]?.chips).toBeLessThanOrEqual(1400);
    expect(session.handNum).toBe(1);
  });

  it("restores saved progress from gamespace.v2.poker and ignores legacy keys", () => {
    localStorage.setItem("pokerCampaignBest_v1", "42");
    localStorage.setItem("pokerBestLevel", "42");
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, handsWon: 3 }));
    const session = new PokerSession({}, new ManualScheduler());
    expect(session.levelIndex).toBe(7);
    expect(session.bestLevel).toBe(6);
    expect(session.handsWon).toBe(3);
  });

  it("starts endless levels from the saved campaign level", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 101, bestLevel: 100, handsWon: 9 }));
    const session = new PokerSession({}, new ManualScheduler());
    expect(session.levelIndex).toBe(101);
    expect(session.level?.bb).toBe(160);
    expect(session.level?.playerChips).toBeGreaterThanOrEqual(160 * 50);
    session.begin();
    expect(session.state?.phase).toBe("dealing");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, handsWon: 3 }));
    const session = new PokerSession({}, new ManualScheduler());
    expect(session.levelIndex).toBe(7);
    expect(session.bestLevel).toBe(6);
    expect(session.handsWon).toBe(3);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.handsWon).toBe(0);
    expect(session.level?.num).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      handsWon?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.handsWon).toBe(0);
  });
});
