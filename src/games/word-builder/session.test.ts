import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildableWords } from "./logic";
import { WordBuilderSession, type LoseResult, type WinResult } from "./session";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

function type(session: WordBuilderSession, word: string): void {
  for (const letter of word) session.addLetter(letter);
}

describe("word-builder session", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts on level 1 in the ready phase", () => {
    const session = new WordBuilderSession();
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("ready");
    expect(session.letters).toHaveLength(7);
    expect(session.target).toBe(4);
    expect(session.timeLeftMs).toBe(120_000);
  });

  it("claims a valid word and scores by length", () => {
    const session = new WordBuilderSession();
    session.begin();
    type(session, "GARDEN");
    expect(session.trayWord()).toBe("GARDEN");
    expect(session.submit()).toBe("claimed");
    expect(session.words).toEqual(["GARDEN"]);
    expect(session.score).toBe(60);
    expect(session.tray).toEqual([]);
  });

  it("uses each rack tile at most once per word", () => {
    const session = new WordBuilderSession();
    session.begin();
    expect(session.addLetter("G")).toBe(true);
    const otherG = session.letters.indexOf("G", session.letters.indexOf("G") + 1);
    if (otherG >= 0) expect(session.addLetter("G")).toBe(true);
    else expect(session.addLetter("G")).toBe(false);
    expect(session.tray.length).toBe(otherG >= 0 ? 2 : 1);
    expect(session.addTile(session.tray[0] ?? 0)).toBe(false);
  });

  it("rejects invalid words and opens the hint after two misses", () => {
    const session = new WordBuilderSession();
    session.begin();
    expect(session.submit("AT")).toBe("invalid");
    expect(session.hint).toBeNull();
    expect(session.submit("ZZZ")).toBe("invalid");
    expect(session.hint).not.toBeNull();
    expect(session.hint?.reveal).toBe(1);
    expect(session.submit("QQQQ")).toBe("invalid");
    expect(session.hint?.reveal).toBe(2);
  });

  it("clears the hint streak after a correct word", () => {
    const session = new WordBuilderSession();
    session.begin();
    session.submit("AT");
    session.submit("ZZZ");
    expect(session.hint).not.toBeNull();
    session.submit("GARDEN");
    expect(session.hint).toBeNull();
    expect(session.wrong).toBe(0);
  });

  it("wins after the target number of words", () => {
    const wins: WinResult[] = [];
    const session = new WordBuilderSession({ onWin: (result) => wins.push(result) });
    session.begin();
    const words = buildableWords(session.letters.join("")).slice(0, session.target);
    for (const word of words) session.submit(word);
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(0);
    expect(session.endReason).toBe("target");
    expect(wins).toHaveLength(1);
    expect(wins[0]?.level).toBe(1);
  });

  it("loses when the clock expires", () => {
    const losses: LoseResult[] = [];
    const session = new WordBuilderSession({ onLose: (result) => losses.push(result) });
    session.begin();
    expect(session.tick(session.timeLeftMs + 1)).toBe(true);
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(-1);
    expect(losses[0]?.reason).toBe("time");
  });

  it("spends time on skip", () => {
    const session = new WordBuilderSession();
    session.begin();
    const before = session.timeLeftMs;
    expect(session.pass()).toBe("skipped");
    expect(session.timeLeftMs).toBe(before - session.passCostMs);
    expect(session.lastMove?.pass).toBe(true);
  });

  it("does not tick while the clock is frozen", () => {
    const session = new WordBuilderSession();
    session.begin();
    session.setFreeze(true);
    expect(session.tick(10_000)).toBe(false);
    expect(session.timeLeftMs).toBe(120_000);
    session.setFreeze(false);
    expect(session.tick(10_000)).toBe(false);
    expect(session.timeLeftMs).toBe(110_000);
  });

  it("saves progress and resumes at the next level", () => {
    const session = new WordBuilderSession();
    session.begin();
    const words = buildableWords(session.letters.join("")).slice(0, session.target);
    for (const word of words) session.submit(word);
    expect(session.phase).toBe("over");

    const resumed = new WordBuilderSession();
    expect(resumed.levelIndex).toBe(2);
    expect(resumed.bestScore).toBeGreaterThan(0);
    expect(resumed.maxUnlocked).toBe(2);
  });

  it("marks cheat runs and skips progress", () => {
    const wins: WinResult[] = [];
    const session = new WordBuilderSession({ onWin: (result) => wins.push(result) });
    session.begin();
    expect(session.cheatTime()).toBe(true);
    expect(session.timeLeftMs).toBe(150_000);
    expect(session.cheatWin()).toBe(true);
    expect(session.assisted).toBe(true);
    expect(wins[0]?.cheated).toBe(true);
    expect(new WordBuilderSession().levelIndex).toBe(1);
  });

  it("auto-plays the best remaining word", () => {
    const session = new WordBuilderSession();
    session.begin();
    const best = session.remainingWords().at(-1);
    expect(session.cheatAuto()).toBe(true);
    expect(session.words).toEqual([best]);
  });

  it("keeps the tray word when the rack is shuffled", () => {
    const session = new WordBuilderSession();
    session.begin();
    type(session, "GAR");
    const before = session.trayWord();
    session.shuffleRack();
    expect(session.trayWord()).toBe(before);
    expect([...session.letters].sort().join("")).toBe(
      [...session.level.letters].sort().join(""),
    );
  });

  it("restarts the same level with a clean board", () => {
    const session = new WordBuilderSession();
    session.begin();
    type(session, "GAR");
    session.submit("GARDEN");
    session.restart();
    expect(session.levelIndex).toBe(1);
    expect(session.words).toEqual([]);
    expect(session.score).toBe(0);
    expect(session.tray).toEqual([]);
    expect(session.phase).toBe("ready");
    expect(session.timeLeftMs).toBe(120_000);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const first = new WordBuilderSession();
    first.begin();
    const words = buildableWords(first.letters.join("")).slice(0, first.target);
    for (const word of words) first.submit(word);
    expect(first.phase).toBe("over");
    expect(localStorage.getItem("gamespace.v2.word-builder")).not.toBeNull();

    const session = new WordBuilderSession();
    expect(session.levelIndex).toBe(2);
    expect(session.maxUnlocked).toBe(2);
    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.maxUnlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.words).toEqual([]);
    expect(session.phase).toBe("ready");

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.word-builder") ?? "{}") as {
      maxUnlocked?: number;
      bestScore?: number;
    };
    expect(stored.maxUnlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
