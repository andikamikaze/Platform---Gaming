// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { findPath } from "./logic";
import { WordChainSession } from "./session";

function play(session: WordChainSession, word: string): void {
  for (const letter of word) session.typeChar(letter);
  session.submit();
}

describe("word-chain session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts on the first level with the legacy defaults", () => {
    const session = new WordChainSession();
    expect(session.levelIndex).toBe(1);
    expect(session.chain).toEqual(["APPLE"]);
    expect(session.chainTarget).toBe(8);
    expect(session.skips).toBe(2);
    expect(session.remainingMs).toBe(20000);
    expect(session.phase).toBe("play");
  });

  it("accepts a linked dictionary word and scores 10 per letter", () => {
    const session = new WordChainSession();
    play(session, "EAGLE");
    expect(session.chain).toEqual(["APPLE", "EAGLE"]);
    expect(session.score).toBe(50);
    expect(session.typed).toBe("");
    expect(session.remainingMs).toBe(20000);
  });

  it("rejects a bad link, keeps the word and counts a miss", () => {
    const session = new WordChainSession();
    play(session, "TIGER");
    expect(session.chain).toHaveLength(1);
    expect(session.misses).toBe(1);
    expect(session.feedback.kind).toBe("bad");
    expect(session.typed).toBe("TIGER");
    expect(session.hintText()).toBe("");
  });

  it("reveals a hint after two misses", () => {
    const session = new WordChainSession();
    play(session, "TIGER");
    play(session, "MUSIC");
    expect(session.misses).toBe(2);
    expect(session.hintText()).toContain("\u2022");
  });

  it("skip spends a skip, adds 5 points and advances the chain", () => {
    const session = new WordChainSession();
    const before = session.chain.length;
    expect(session.skip()).toBe(true);
    expect(session.chain).toHaveLength(before + 1);
    expect(session.skips).toBe(1);
    expect(session.score).toBe(5);
  });

  it("times out when the clock runs out", () => {
    const session = new WordChainSession();
    for (let tick = 0; tick < 21; tick += 1) session.tick(1000);
    expect(session.phase).toBe("over");
    expect(session.endReason).toBe("timeout");
    expect(session.won).toBe(false);
  });

  it("freezes the clock with the freeze cheat", () => {
    const session = new WordChainSession();
    expect(session.cheat("freeze")).toBe(true);
    session.tick(5000);
    expect(session.remainingMs).toBe(20000);
    expect(session.cheated).toBe(true);
    expect(session.cheat("freeze")).toBe(true);
    session.tick(1000);
    expect(session.remainingMs).toBe(19000);
  });

  it("adds time and skips with the legacy cheats", () => {
    const session = new WordChainSession();
    const before = session.remainingMs;
    session.cheat("time");
    expect(session.remainingMs).toBe(before + 15000);
    session.cheat("skips");
    expect(session.skips).toBe(4);
  });

  it("clears a level when the chain reaches its target", () => {
    const session = new WordChainSession();
    const path = findPath(session.chain[0] ?? "APPLE", session.chainTarget, 3);
    expect(path).not.toBeNull();
    if (!path) return;
    for (const word of path.slice(1)) play(session, word);
    expect(session.phase).toBe("over");
    expect(session.won).toBe(true);
    expect(session.endReason).toBe("complete");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.word-chain",
      JSON.stringify({ schema: 1, unlocked: 5, bestScore: 400, bestLevel: 4 }),
    );
    const session = new WordChainSession();
    expect(session.levelIndex).toBe(5);
    expect(session.bestScore).toBe(400);
    expect(session.skip()).toBe(true);
    expect(session.score).toBeGreaterThan(0);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.chain).toEqual(["APPLE"]);
    expect(session.phase).toBe("play");
    expect(session.won).toBe(false);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.word-chain") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
