import { describe, expect, it } from "vitest";
import { CoinSession, type CoinResult } from "./session";

describe("coin-flip campaign session", () => {
  it("never emits HUD/result events from the constructor", () => {
    let hud = 0;
    let results = 0;
    new CoinSession({ onHud: () => { hud += 1; }, onResult: () => { results += 1; } });
    expect(hud).toBe(0);
    expect(results).toBe(0);
  });

  it("reports a win once and unlocks the next level", () => {
    const results: CoinResult[] = [];
    const session = new CoinSession({ onResult: (result) => results.push(result) });
    expect(session.levelIndex).toBe(1);

    session.cheat("win");
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ level: 1, won: true, cheated: true });
    expect(session.unlocked).toBe(2);

    // A later resolve/cheat must not report the same level twice.
    session.cheat("win");
    expect(results).toHaveLength(1);

    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.over).toBe(false);
  });

  it("keeps the current level on restart and drops the old match", () => {
    const session = new CoinSession();
    session.load(1);
    const first = session.match;
    session.restart();
    expect(session.levelIndex).toBe(1);
    expect(session.match).not.toBe(first);
    expect(session.match.phase).toBe("call");
    expect(session.cheated).toBe(false);
  });
});
