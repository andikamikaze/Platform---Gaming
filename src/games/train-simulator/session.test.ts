import { afterEach, describe, expect, it, vi } from "vitest";
import { brakeDistance, eventProfile } from "./logic";
import { TrainSession, type TrainResult } from "./session";

const STORAGE_KEY = "gamespace.v2.train-simulator";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("train-simulator session", () => {
  it("loads campaign progress from the v2 namespace and ignores legacy keys", () => {
    vi.stubGlobal(
      "localStorage",
      memoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          schema: 1,
          unlocked: 3,
          bestByLevel: { "1": 500, "2": 0, "99999": 900 },
          bestScore: 900,
          clears: 2,
        }),
        trainSimulatorCampaignV1: JSON.stringify({ schema: 1, unlocked: 9 }),
      }),
    );
    const session = new TrainSession();
    expect(session.levelIndex).toBe(3);
    expect(session.unlocked).toBe(3);
    expect(session.bestScore).toBe(900);
    expect(session.clears).toBe(2);
  });

  it("applies gas and brake actions and cheats", () => {
    const session = new TrainSession();
    expect(session.applyAction("gas")).toBe(true);
    expect(session.state.speed).toBe(5);
    session.applyAction("gas");
    expect(session.state.speed).toBe(10);
    session.applyAction("brake");
    expect(session.state.speed).toBe(0);

    const timeBefore = session.state.timeLimit;
    session.addTimeCheat();
    expect(session.state.timeLimit).toBe(Math.max(30, timeBefore + 30));
    const moneyBefore = session.state.startMoney;
    session.addMoneyCheat();
    expect(session.state.startMoney).toBe(moneyBefore + 500);
    expect(session.state.cheated).toBe(true);
  });

  it("loses when the clock runs out", () => {
    const results: TrainResult[] = [];
    const session = new TrainSession({ onResult: (result) => results.push(result) });
    session.state.time = session.state.timeLimit - 0.01;
    session.advance(0.1);
    expect(session.phase).toBe("lost");
    expect(results[0]?.reason).toBe("time");
    expect(results[0]?.won).toBe(false);
    expect(session.applyAction("gas")).toBe(false);
  });

  it("restarts and moves to the next level", () => {
    const session = new TrainSession();
    session.load(5);
    expect(session.levelIndex).toBe(5);
    session.state.time = 10;
    session.restart();
    expect(session.state.time).toBe(0);
    expect(session.phase).toBe("playing");
    session.next();
    expect(session.levelIndex).toBe(6);
  });

  it("can be driven to a win with the reference braking policy", () => {
    const results: TrainResult[] = [];
    const session = new TrainSession({ onResult: (result) => results.push(result) });
    const level = session.level;
    const weather = eventProfile(level.modifiers.eventBias);
    const aim = (1 - level.ai.skill) * level.platformHalfWidth * 0.55;
    const cruise = Math.max(20, level.maxSpeed * (0.5 + 0.4 * level.ai.aggression));
    let decision = 0;
    let guard = 0;
    while (session.phase === "playing" && guard < 60 * 400) {
      decision -= 1 / 60;
      if (decision <= 0) {
        decision += 0.2;
        const remaining = level.distance - session.state.distance;
        if (remaining <= brakeDistance(session.state.speed, weather) + aim) {
          session.applyAction("brake");
        } else if (session.state.speed < cruise) {
          session.applyAction("gas");
        }
      }
      session.advance(1 / 60);
      guard += 1;
    }
    expect(session.phase).toBe("won");
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.money).toBeGreaterThanOrEqual(level.targetMoney);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    vi.stubGlobal(
      "localStorage",
      memoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          schema: 1,
          unlocked: 5,
          bestByLevel: { "4": 900 },
          bestScore: 900,
          clears: 3,
        }),
      }),
    );
    const session = new TrainSession();
    expect(session.levelIndex).toBe(5);
    expect(session.bestScore).toBe(900);
    session.state.speed = 40;
    session.state.distance = 250;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.clears).toBe(0);
    expect(session.state.speed).toBe(0);
    expect(session.state.distance).toBe(0);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      clears?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.clears).toBe(0);
  });
});
