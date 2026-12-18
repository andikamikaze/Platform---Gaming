// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { blankInput, mulberry32 } from "./logic";
import { MiniSoccerSession, type SoccerMatchResult } from "./session";

const STORAGE_KEY = "gamespace.v2.soccer";

describe("soccer session", () => {
  beforeEach(() => localStorage.clear());

  it("saves campaign progress under gamespace.v2.soccer", () => {
    const results: SoccerMatchResult[] = [];
    const session = new MiniSoccerSession(
      { onMatchEnd: (result) => results.push(result) },
      { random: mulberry32(3) },
    );
    expect(session.levelIndex).toBe(1);
    session.cheatClear();
    expect(results[0]?.phase).toBe("clear");
    expect(session.bestLevel).toBe(2);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      schema: number;
      level: number;
      bestLevel: number;
    } | null;
    expect(saved?.schema).toBe(1);
    expect(saved?.level).toBe(2);
    expect(saved?.bestLevel).toBe(2);
    const reloaded = new MiniSoccerSession();
    expect(reloaded.levelIndex).toBe(2);
  });

  it("ignores the legacy progress key", () => {
    localStorage.setItem("miniSoccerProgress_v2", JSON.stringify({ schema: 2, bestLevel: 50 }));
    const session = new MiniSoccerSession();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
  });

  it("advances the clock and simulation with input", () => {
    const session = new MiniSoccerSession({}, { random: mulberry32(4) });
    const input = { ...blankInput(), x: 1 };
    for (let i = 0; i < 150; i += 1) session.advance(1 / 60, input);
    expect(session.state.t).toBeLessThan(60);
    expect(session.state.phase).toBe("play");
  });

  it("switches into a friendly match and back", () => {
    const session = new MiniSoccerSession({}, { random: mulberry32(5) });
    session.startFriendly();
    expect(session.mode).toBe("match");
    expect(session.state.type).toBe("match");
    session.resumeCampaign();
    expect(session.mode).toBe("level");
    expect(session.state.type).toBe("level");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, level: 6, bestLevel: 6, wins: 5, losses: 1 }),
    );
    const session = new MiniSoccerSession({}, { random: mulberry32(3) });
    expect(session.levelIndex).toBe(6);
    expect(session.bestLevel).toBe(6);
    expect(session.record).toEqual({ wins: 5, losses: 1 });

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.record).toEqual({ wins: 0, losses: 0 });
    expect(session.mode).toBe("level");
    expect(session.state.type).toBe("level");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      level: number;
      bestLevel: number;
    } | null;
    expect(stored?.level).toBe(1);
    expect(stored?.bestLevel).toBe(1);
  });

  it("navigates levels and keeps the endless generator reachable", () => {
    const session = new MiniSoccerSession();
    session.goTo(101);
    expect(session.levelIndex).toBe(101);
    expect(session.endless).toBe(true);
    expect(session.level.n).toBe(101);
    session.next();
    expect(session.levelIndex).toBe(102);
    session.restart();
    expect(session.levelIndex).toBe(102);
  });
});
