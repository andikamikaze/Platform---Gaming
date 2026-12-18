import { beforeEach, describe, expect, it } from "vitest";
import { TURN_MS, createSeededRandom } from "./logic";
import { WhoIsItSession } from "./session";

const storage = new Map<string, string>();
const localStorageStub = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    storage.set(key, value);
  },
  removeItem: (key: string) => {
    storage.delete(key);
  },
};

Object.defineProperty(globalThis, "localStorage", {
  value: localStorageStub as unknown as Storage,
  configurable: true,
});

function clock(): { now: () => number; advance: (ms: number) => void } {
  let current = 0;
  return {
    now: () => current,
    advance: (ms) => {
      current += ms;
    },
  };
}

function saved(): { unlocked: number; cleared: number; matchBest: number | null } {
  const raw = storage.get("gamespace.v2.who-is-it");
  if (!raw) return { unlocked: 1, cleared: 0, matchBest: null };
  const parsed = JSON.parse(raw) as { unlocked: number; cleared: number; matchBest: number | null };
  return parsed;
}

describe("who-is-it session", () => {
  beforeEach(() => storage.clear());

  it("starts in setup without emitting HUD updates from the constructor", () => {
    let hud = 0;
    const session = new WhoIsItSession({ onHud: () => { hud += 1; } });
    expect(session.state.phase).toBe("setup");
    expect(hud).toBe(0);

    session.start({ campaign: true });
    expect(session.state.phase).toBe("playing");
    expect(hud).toBeGreaterThan(0);
  });

  it("runs the 30s turn clock and auto-skips the current player", () => {
    const time = clock();
    const session = new WhoIsItSession({}, { now: time.now, random: createSeededRandom(9) });
    session.start({ campaign: true });
    const turn = session.state.turn;

    time.advance(TURN_MS - 1000);
    session.tick();
    expect(session.state.log).toHaveLength(0);

    time.advance(1000);
    session.tick();
    expect(session.state.skipped[turn]).toBe(1);
    expect(session.state.turn).toBe(turn === 0 ? 1 : 0);
    expect(session.state.log.at(-1)?.t).toBe("skip");
  });

  it("does not advance the clock while paused", () => {
    const time = clock();
    const session = new WhoIsItSession({}, { now: time.now, random: createSeededRandom(11) });
    session.start({ campaign: true });

    time.advance(10_000);
    session.pause(true);
    time.advance(40_000);
    session.pause(false);
    expect(session.remainingMs()).toBe(TURN_MS - 10_000);

    time.advance(TURN_MS - 10_000);
    session.tick();
    expect(session.state.skipped.some((count) => count > 0)).toBe(true);
  });

  it("saves campaign progress on a clean win", () => {
    const session = new WhoIsItSession({}, { random: createSeededRandom(5) });
    session.start({ campaign: true });
    session.state.turn = 0;
    session.guess(session.state.secrets[1]);

    expect(session.state.phase).toBe("matchEnd");
    expect(session.clearedLevels).toBe(1);
    expect(session.unlockedLevel).toBe(2);
    expect(saved()).toMatchObject({ unlocked: 2, cleared: 1 });
    expect(session.bestLabel).toBe("L1");
  });

  it("does not save campaign progress after a cheat", () => {
    const session = new WhoIsItSession({}, { random: createSeededRandom(6) });
    session.start({ campaign: true });
    for (let index = 0; index < 5; index += 1) session.awardScoreCheat();

    expect(session.state.phase).toBe("matchEnd");
    expect(session.clearedLevels).toBe(0);
    expect(session.unlockedLevel).toBe(1);
    expect(saved().cleared).toBe(0);
  });

  it("records the best match win", () => {
    const session = new WhoIsItSession({}, { random: createSeededRandom(7) });
    session.start({ vsBot: true });
    session.state.scores = [4, 0];
    session.state.turn = 0;
    session.guess(session.state.secrets[1]);

    expect(session.state.phase).toBe("matchEnd");
    expect(session.matchBest).toBe(1);
    expect(saved().matchBest).toBe(1);
  });

  it("retries the same campaign level after a loss", () => {
    const session = new WhoIsItSession({}, { random: createSeededRandom(8) });
    session.start({ campaign: true, levelNum: 3 });
    const turn = session.state.turn;
    session.state.turn = turn;
    for (let index = 0; index < 3; index += 1) {
      session.state.turn = turn;
      session.skipTurnCheat();
    }
    expect(session.state.phase).toBe("roundEnd");
    session.next();
    expect(session.state.phase).toBe("playing");
    expect(session.state.levelNum).toBe(3);
  });

  it("wipes saved progress and starts a new campaign at level 1 on new game", () => {
    storage.set(
      "gamespace.v2.who-is-it",
      JSON.stringify({ schema: 1, unlocked: 7, cleared: 6, matchBest: 4 }),
    );
    const session = new WhoIsItSession({}, { random: createSeededRandom(12) });
    expect(session.unlockedLevel).toBe(7);
    expect(session.clearedLevels).toBe(6);
    session.start({ campaign: true, levelNum: 7 });
    expect(session.state.levelNum).toBe(7);

    session.newGame();
    expect(session.state.phase).toBe("playing");
    expect(session.state.campaign).toBe(true);
    expect(session.state.levelNum).toBe(1);
    expect(session.unlockedLevel).toBe(1);
    expect(session.clearedLevels).toBe(0);
    expect(session.matchBest).toBeNull();

    expect(saved()).toEqual({ schema: 1, unlocked: 1, cleared: 0, matchBest: null });
  });
});
