// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_INPUT, applyCheatAction } from "./logic";
import { BeatEmUpSession, dailySeed, previousDateKey, utcDateKey } from "./session";

const KEY = "gamespace.v2.stickman-beat-em-up";

describe("BeatEmUpSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        best: { "11": 300 },
        bestScore: 300,
        clears: 7,
      }),
    );
    const session = new BeatEmUpSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.clears).toBe(0);
    expect(session.phase).toBe("play");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.best).toEqual({});
  });

  it("migrates schema 1 saves with defaults for the v2 fields", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 12, best: { "11": 300 }, bestScore: 300, clears: 7 }));
    const session = new BeatEmUpSession();
    expect(session.levelIndex).toBe(12);
    expect(session.difficulty).toBe("normal");
    expect(session.medalsFor(11)).toBe(0);
    expect(session.dailyStreak).toBe(0);
    expect(session.skin).toBe(0);
    expect(session.stats.clears).toBe(0);
  });

  it("derives deterministic daily seeds and previous date keys", () => {
    expect(dailySeed("2026-01-01")).toBe(dailySeed("2026-01-01"));
    expect(dailySeed("2026-01-01")).not.toBe(dailySeed("2026-01-02"));
    expect(previousDateKey("2026-03-01")).toBe("2026-02-28");
    expect(previousDateKey("2024-03-01")).toBe("2024-02-29");
    expect(utcDateKey(new Date("2026-05-04T23:30:00Z"))).toBe("2026-05-04");
  });

  it("offers and applies endless boons at a milestone", () => {
    const session = new BeatEmUpSession();
    session.goTo(105);
    session.next();
    const options = session.pendingBoons;
    expect(options).toHaveLength(3);
    const chosen = options![0]!;
    session.chooseBoon(chosen);
    expect(session.pendingBoons).toBeNull();
    expect(session.boons).toContain(chosen);
    expect(session.state.boons).toContain(chosen);
    expect(session.phase).toBe("play");
  });

  it("records medals, stats and achievements on a clean win", () => {
    const session = new BeatEmUpSession();
    session.load(1);
    session.start();
    applyCheatAction(session.state, session.level, "boss", []);
    const player = session.state.players[0]!;
    const boss = session.state.foes.find((foe) => foe.type === "boss");
    expect(boss).toBeDefined();
    if (boss) {
      boss.hp = 1;
      boss.x = player.x + 30;
    }
    session.state.foes = session.state.foes.filter((foe) => foe.type === "boss");
    for (let i = 0; i < 240 && session.phase === "play"; i += 1) {
      session.advance(1 / 60, { ...EMPTY_INPUT, a: true });
    }
    expect(session.phase).toBe("win");
    expect(session.unlocked).toBe(2);
    expect(session.medalsFor(1) & 1).toBe(1);
    expect(session.achievements).toContain("first-blood");
    expect(session.stats.clears).toBe(1);
  });

  it("saves the daily challenge by date with a streak", () => {
    let today = "2026-01-01";
    const session = new BeatEmUpSession({}, { dateKey: () => today });
    session.enterDaily();
    expect(session.isDaily).toBe(true);
    applyCheatAction(session.state, session.level, "boss", []);
    const player = session.state.players[0]!;
    const boss = session.state.foes.find((foe) => foe.type === "boss");
    if (boss) {
      boss.hp = 1;
      boss.x = player.x + 30;
    }
    session.state.foes = session.state.foes.filter((foe) => foe.type === "boss");
    for (let i = 0; i < 240 && session.phase === "play"; i += 1) {
      session.advance(1 / 60, { ...EMPTY_INPUT, a: true });
    }
    expect(session.dailyBest).toBeGreaterThan(0);
    expect(session.dailyStreak).toBe(1);

    today = "2026-01-02";
    const next = new BeatEmUpSession({}, { dateKey: () => today });
    next.enterDaily();
    applyCheatAction(next.state, next.level, "boss", []);
    const nextPlayer = next.state.players[0]!;
    const nextBoss = next.state.foes.find((foe) => foe.type === "boss");
    if (nextBoss) {
      nextBoss.hp = 1;
      nextBoss.x = nextPlayer.x + 30;
    }
    next.state.foes = next.state.foes.filter((foe) => foe.type === "boss");
    for (let i = 0; i < 240 && next.phase === "play"; i += 1) {
      next.advance(1 / 60, { ...EMPTY_INPUT, a: true });
    }
    expect(next.dailyStreak).toBe(2);
  });
});
