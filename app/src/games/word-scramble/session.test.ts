import { describe, expect, it } from "vitest";
import { REVEAL_MS, WRONG_FOR_HINT } from "./logic";
import {
  PROGRESS_KEY,
  WordScrambleSession,
  loadProgress,
  type LoseResult,
  type ProgressStorage,
  type WinResult,
} from "./session";

function memoryStorage(): ProgressStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function typeWord(session: WordScrambleSession, word: string): void {
  for (const letter of word) session.addLetter(letter);
}

describe("word-scramble session", () => {
  it("starts on level 1 in the ready phase", () => {
    const session = new WordScrambleSession({}, memoryStorage());
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("ready");
    expect(session.level.word).toBe("LAMP");
    expect(session.timeLeftMs).toBe(30_000);
    expect(session.maxAttempts).toBe(6);
  });

  it("solves the word, scores the round and unlocks the next level", () => {
    const wins: WinResult[] = [];
    const storage = memoryStorage();
    const session = new WordScrambleSession({ onWin: (result) => wins.push(result) }, storage);

    session.begin();
    typeWord(session, "LAMP");
    expect(session.entryWord()).toBe("LAMP");
    expect(session.submit()).toBe("solved");
    expect(session.phase).toBe("reveal");
    expect(session.revealWord).toBe("LAMP");

    expect(session.tick(REVEAL_MS)).toBe(true);
    expect(session.phase).toBe("cleared");
    expect(session.score).toBe(160);
    expect(wins).toHaveLength(1);
    expect(wins[0]).toMatchObject({ level: 1, score: 160, cheated: false });
    expect(session.progress.unlocked).toBe(2);
    expect(session.progress.bestLevel).toBe(1);
    expect(session.progress.bestScore).toBe(160);
  });

  it("uses each tile once even when letters repeat", () => {
    const session = new WordScrambleSession({}, memoryStorage());
    session.start(3);
    session.begin();
    expect(session.level.word).toBe("MOON");
    typeWord(session, "MOON");
    expect(session.entry).toHaveLength(4);
    expect(new Set(session.entry).size).toBe(4);
    expect(session.submit()).toBe("solved");
  });

  it("rejects an incomplete entry with a toast", () => {
    const session = new WordScrambleSession({}, memoryStorage());
    session.begin();
    session.addLetter("L");
    expect(session.submit()).toBe("incomplete");
    expect(session.message().text).toBe("Use all the letters first.");
  });

  it("counts wrong guesses and fails when attempts run out", () => {
    const losses: LoseResult[] = [];
    const session = new WordScrambleSession({ onLose: (result) => losses.push(result) }, memoryStorage());
    session.begin();
    let outcome = "";
    for (let attempt = 0; attempt < 6; attempt += 1) {
      session.clearEntry();
      typeWord(session, "PLAM");
      outcome = session.submit();
    }
    expect(outcome).toBe("failed");
    expect(session.phase).toBe("reveal");
    session.tick(REVEAL_MS);
    expect(session.phase).toBe("failed");
    expect(losses[0]?.reason).toBe("attempts");
  });

  it("fails when the clock runs out", () => {
    const losses: LoseResult[] = [];
    const session = new WordScrambleSession({ onLose: (result) => losses.push(result) }, memoryStorage());
    session.begin();
    expect(session.tick(30_000)).toBe(true);
    expect(session.phase).toBe("reveal");
    expect(session.tick(REVEAL_MS)).toBe(true);
    expect(session.phase).toBe("failed");
    expect(losses[0]?.reason).toBe("timeout");
  });

  it("reveals the answer when skipped", () => {
    const losses: LoseResult[] = [];
    const session = new WordScrambleSession({ onLose: (result) => losses.push(result) }, memoryStorage());
    session.begin();
    expect(session.skip()).toBe(true);
    expect(session.revealWord).toBe("LAMP");
    expect(session.message().text).toContain("it was LAMP");
    session.tick(REVEAL_MS);
    expect(session.phase).toBe("failed");
    expect(losses[0]?.reason).toBe("skip");
  });

  it("freezes the clock and adds time through cheats", () => {
    const session = new WordScrambleSession({}, memoryStorage());
    session.begin();
    const before = session.timeLeftMs;
    expect(session.cheat("freeze")).toBe(true);
    expect(session.frozen).toBe(true);
    expect(session.tick(5_000)).toBe(false);
    expect(session.timeLeftMs).toBe(before);
    session.cheat("time");
    session.cheat("freeze");
    expect(session.frozen).toBe(false);
    expect(session.timeLeftMs).toBe(before + 15_000);
    session.tick(1_000);
    expect(session.timeLeftMs).toBe(before + 14_000);
  });

  it("opens the hint after two wrong guesses and with the hint cheat", () => {
    const session = new WordScrambleSession({}, memoryStorage());
    session.begin();
    expect(session.hintView()?.text).toBe("Clue: A desk light source");
    session.cheat("hint");
    expect(session.wrong).toBe(WRONG_FOR_HINT);
    expect(session.hintView()?.text).toContain("It starts with L");
    expect(session.cheated).toBe(true);
  });

  it("marks cheat runs and skips best-score saving but still unlocks", () => {
    const session = new WordScrambleSession({}, memoryStorage());
    session.begin();
    session.cheat("reveal");
    expect(session.hintView()?.cheat).toBe(true);
    session.cheat("solve");
    session.tick(REVEAL_MS);
    expect(session.phase).toBe("cleared");
    expect(session.progress.unlocked).toBe(2);
    expect(session.progress.bestScore).toBe(0);
  });

  it("persists progress under the v2 namespace and resumes there", () => {
    const storage = memoryStorage();
    const first = new WordScrambleSession({}, storage);
    first.begin();
    typeWord(first, "LAMP");
    first.submit();
    first.tick(REVEAL_MS);

    expect(loadProgress(storage)).toMatchObject({ unlocked: 2, bestLevel: 1, bestScore: 160 });
    expect(JSON.parse(storage.getItem(PROGRESS_KEY) ?? "{}")).toMatchObject({ schema: 1, unlocked: 2 });

    const second = new WordScrambleSession({}, storage);
    expect(second.levelIndex).toBe(2);
    expect(second.bestScore).toBe(160);
    expect(second.bestLevel).toBe(1);
  });

  it("restarts to the ready screen and retries or advances into play", () => {
    const session = new WordScrambleSession({}, memoryStorage());
    session.begin();
    session.addLetter("L");
    session.restart();
    expect(session.phase).toBe("ready");
    expect(session.entry).toEqual([]);

    session.retry();
    expect(session.phase).toBe("playing");
    expect(session.levelIndex).toBe(1);

    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("playing");
    expect(session.level.word).toBe("STAR");
  });
});
