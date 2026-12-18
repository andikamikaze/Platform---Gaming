// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { lcg, scoreGame } from "./logic";
import {
  BowlingSession,
  type BowlingRoundResult,
  type RollBanner,
} from "./session";

function playFullGame(): {
  session: BowlingSession;
  banners: RollBanner[];
  result: BowlingRoundResult | null;
} {
  const banners: RollBanner[] = [];
  let result: BowlingRoundResult | null = null;
  const session = new BowlingSession(
    {
      onBanner: (banner) => banners.push(banner),
      onGameEnd: (round) => {
        result = round;
      },
    },
    lcg(123),
  );
  let guard = 0;
  while (session.state.phase !== "over" && guard < 5000) {
    guard += 1;
    if (session.state.phase === "aim") {
      // Auto-strike cheat keeps every roll deterministic: all standing pins fall.
      expect(session.roll({ x0: 0, hook: 0, power: 0.9, seed: guard, cheat: true })).toBe(true);
    } else {
      session.advance(0.05);
    }
  }
  return { session, banners, result };
}

const STORAGE_KEY = "gamespace.v2.bowling";

describe("bowling session", () => {
  beforeEach(() => localStorage.clear());

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 5, bestScore: 180, muted: true, seenHelp: true }),
    );
    const session = new BowlingSession({}, lcg(3));
    expect(session.levelIndex).toBe(5);
    expect(session.unlocked).toBe(5);
    expect(session.bestScore).toBe(180);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.state.frame).toBe(0);
    expect(session.state.rolls).toEqual([[], []]);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      unlocked: number;
      bestScore: number;
    } | null;
    expect(stored?.unlocked).toBe(1);
    expect(stored?.bestScore).toBe(0);
  });

  it("plays all ten frames for both seats and finishes with a perfect game", () => {
    const { session, result } = playFullGame();
    expect(session.state.phase).toBe("over");
    expect(session.state.frame).toBe(10);
    expect(session.state.rolls[0]).toHaveLength(12);
    expect(session.state.rolls[1]).toHaveLength(12);
    expect(scoreGame(session.state.rolls[0]).total).toBe(300);
    expect(scoreGame(session.state.rolls[1]).total).toBe(300);
    expect(result).not.toBeNull();
    expect(result?.won).toBe(true);
    expect(result?.level).toBe(1);
    expect(result?.score).toBe(300);
  });

  it("reports strike banners with the running streak", () => {
    const { banners } = playFullGame();
    const strikes = banners.filter((banner) => banner.kind === "strike");
    expect(strikes.length).toBeGreaterThan(0);
    expect(strikes.some((banner) => banner.streak >= 2)).toBe(true);
  });

  it("marks a spare when the rest of the rack is cleaned up", () => {
    const banners: RollBanner[] = [];
    const session = new BowlingSession({ onBanner: (banner) => banners.push(banner) }, lcg(7));
    session.state.turn = 0;
    session.state.first = 0;
    session.state.standing[0] = [0];
    expect(session.roll({ x0: 0, hook: 0, power: 0.5, seed: 5, cheat: true })).toBe(true);
    for (let i = 0; i < 200 && session.state.pending?.knocked === null; i += 1) session.advance(0.05);
    const banner = banners[banners.length - 1];
    expect(banner?.kind).toBe("spare");
    expect(banner?.count).toBe(1);
  });

  it("restarts and advances levels without emitting from the constructor", () => {
    const events: string[] = [];
    const session = new BowlingSession(
      {
        onHud: () => events.push("hud"),
        onBanner: () => events.push("banner"),
        onGameEnd: () => events.push("end"),
      },
      lcg(3),
    );
    expect(events).toEqual([]);
    session.restart();
    expect(events).toContain("hud");
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.currentLevel.name).toBe("First Spare");
  });
});
