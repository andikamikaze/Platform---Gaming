import { afterEach, describe, expect, it, vi } from "vitest";
import { accessibleScrews, solveState } from "./logic";
import { ScrewOutSession } from "./session";

const STORAGE_KEY = "gamespace.v2.screw-out";

/** Installs a localStorage stub holding one saved campaign. */
function withSavedProgress(unlocked: number, bestScores: Record<string, number> = {}): void {
  const store = new Map<string, string>();
  store.set(
    STORAGE_KEY,
    JSON.stringify({ schema: 1, unlocked, bestLevel: unlocked - 1, bestScores }),
  );
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("screw-out session resume", () => {
  it("keeps a fresh save on level 1", () => {
    vi.stubGlobal("localStorage", undefined);
    const session = new ScrewOutSession();
    expect(session.levelIndex).toBe(1);
    expect(session.levelLabel).toBe("1/100");
  });

  it("restores the saved level index and HUD label at level 100", () => {
    withSavedProgress(100, { "100": 4321 });
    const session = new ScrewOutSession();
    expect(session.levelIndex).toBe(100);
    expect(session.levelLabel).toBe("100/100");
    expect(session.bestScore).toBe(4321);
    expect(session.panels.length).toBeGreaterThan(0);
    session.next();
    expect(session.levelIndex).toBe(101);
    expect(session.levelLabel).toBe("101+");
    expect(session.phase).toBe("playing");
  });

  it("restores an endless save at level 101 and advances to 102", () => {
    withSavedProgress(101);
    const session = new ScrewOutSession();
    expect(session.levelIndex).toBe(101);
    expect(session.levelLabel).toBe("101+");
    expect(session.level.panels.length).toBeGreaterThan(0);
    session.restart();
    expect(session.levelIndex).toBe(101);
    session.next();
    expect(session.levelIndex).toBe(102);
    expect(session.levelLabel).toBe("102+");
  });
});

describe("screw-out new game", () => {
  it("wipes saved progress and starts over at level 1", () => {
    withSavedProgress(12, { "3": 120 });
    const session = new ScrewOutSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);

    session.start("solo", 12);
    session.addTime();
    session.newGame();

    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.score).toBe(0);
    expect(session.scores).toEqual([0, 0]);
    expect(session.phase).toBe("playing");
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScores?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScores).toEqual({});
  });
});

describe("screw-out session", () => {
  it("starts a solo run on the requested level", () => {
    const session = new ScrewOutSession();
    expect(session.phase).toBe("ready");
    session.start("solo", 1);
    expect(session.phase).toBe("playing");
    expect(session.levelIndex).toBe(1);
    expect(session.timeLeft).toBeGreaterThan(0);
    expect(session.panels.length).toBeGreaterThan(0);
  });

  it("turns an accessible screw into score and tray state", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    const move = accessibleScrews(session.boardState)[0];
    expect(move).toBeDefined();
    if (!move) return;
    const result = session.pick(move.pi, move.si);
    expect(result.ok).toBe(true);
    expect(session.scores[0]).toBeGreaterThan(0);
  });

  it("counts down and ends when the clock hits zero", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    const total = session.timeLeft;
    session.tick(1000);
    expect(session.timeLeft).toBeLessThan(total);
    session.tick(total * 1000);
    expect(session.phase).toBe("over");
    expect(session.endReason).toBe("time");
  });

  it("freezes the clock while paused or timer-frozen", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    const before = session.timeLeft;
    session.pause(true);
    session.tick(5000);
    expect(session.timeLeft).toBe(before);
    session.pause(false);
    session.tick(5000);
    expect(session.timeLeft).toBeLessThan(before);

    session.toggleFreeze();
    const frozen = session.timeLeft;
    session.tick(5000);
    expect(session.timeLeft).toBe(frozen);
  });

  it("spends hints and applies the tray/time cheats", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    expect(session.hint()).not.toBeNull();
    expect(session.hintsLeft).toBe(2);
    const before = session.timeLeft;
    session.addTime();
    expect(session.timeLeft).toBeGreaterThan(before);
    session.emptyTray();
    expect(session.slots).toEqual([]);
    expect(session.cheated).toBe(true);
  });

  it("skips ahead and unlocks the next level", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    session.skipLevel();
    expect(session.levelIndex).toBe(2);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.phase).toBe("playing");
  });

  it("clears a whole level by following the solver", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    for (let guard = 0; guard < 200 && session.phase === "playing"; guard += 1) {
      const info = solveState(session.boardState);
      expect(info.solvable).toBe(true);
      const move = info.firstMove;
      if (!move) break;
      expect(session.pick(move.pi, move.si).ok).toBe(true);
    }
    expect(session.phase).toBe("between");
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
  });

  it("alternates turns in vs-bot games", () => {
    const session = new ScrewOutSession();
    session.start("bot", 1);
    expect(session.turn).toBe(0);
    const move = accessibleScrews(session.boardState)[0];
    if (move) session.pick(move.pi, move.si);
    if (session.phase === "playing") expect(session.turn).toBe(1);
  });
});
