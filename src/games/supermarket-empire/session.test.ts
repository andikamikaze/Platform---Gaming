import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, SupermarketSession } from "./session";

function installStorage(): Map<string, string> {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string): string | null => data.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        data.set(key, value);
      },
      removeItem: (key: string): void => {
        data.delete(key);
      },
      clear: (): void => data.clear(),
    },
  });
  return data;
}

describe("supermarket-empire session", () => {
  let storage = new Map<string, string>();

  beforeEach(() => {
    storage = installStorage();
  });

  it("ignores legacy progress keys and writes only the v2 namespace", () => {
    storage.set(
      "supermarketEmpireCampaignV1",
      JSON.stringify({ schema: 1, unlocked: 9, last: 9, bestMoney: 9999 }),
    );
    storage.set("supermarketEmpireBestMoney", "9999");

    const session = new SupermarketSession();
    expect(session.levelIndex).toBe(1);
    expect(session.bestMoney).toBe(0);

    session.state.money = session.level.targetMoney;
    expect(session.apply({ type: "change_price", item: "apple", delta: 1 })).toBe(true);
    expect(storage.has(STORAGE_KEY)).toBe(true);
    expect(JSON.parse(storage.get(STORAGE_KEY) ?? "{}")).toMatchObject({ schema: 1, unlocked: 2 });
  });

  it("advances the campaign on a win and keeps the best money", () => {
    const ended: number[] = [];
    const session = new SupermarketSession({ onEnd: (result) => ended.push(result.level) });

    session.state.money = session.level.targetMoney;
    session.apply({ type: "change_price", item: "apple", delta: 1 });

    expect(session.state.result).toBe("won");
    expect(ended).toEqual([1]);
    expect(session.unlocked).toBe(2);
    expect(session.bestMoney).toBe(session.level.targetMoney);

    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.state.levelId).toBe(2);
  });

  it("reports a loss without saving progress", () => {
    const results: boolean[] = [];
    const session = new SupermarketSession({ onEnd: (result) => results.push(result.won) });
    session.state.day = session.level.dayLimit;
    session.state.time = 99.8;
    session.state.money = 50;

    session.tick();

    expect(session.state.result).toBe("lost");
    expect(results).toEqual([false]);
    expect(storage.has(STORAGE_KEY)).toBe(false);
    expect(session.unlocked).toBe(1);
  });

  it("restarts the same level with a fresh shop state", () => {
    const session = new SupermarketSession();
    session.state.money = 1234;
    session.state.day = 3;
    session.restart();
    expect(session.levelIndex).toBe(1);
    expect(session.state.money).toBe(session.level.startMoney);
    expect(session.state.day).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    storage.set(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 9, last: 9, bestMoney: 7777 }),
    );
    const session = new SupermarketSession();
    expect(session.levelIndex).toBe(9);
    expect(session.bestMoney).toBe(7777);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestMoney).toBe(0);
    expect(session.state.money).toBe(session.level.startMoney);
    expect(session.state.day).toBe(1);

    expect(JSON.parse(storage.get(STORAGE_KEY) ?? "{}")).toMatchObject({
      schema: 1,
      unlocked: 1,
      last: 1,
      bestMoney: 0,
    });
  });
});
