import { describe, expect, it } from "vitest";
import { MAX_TRIES } from "./logic";
import { PROGRESS_KEY, WordleSession, type ProgressStorage, type WordleSessionOptions } from "./session";

class MemoryStorage implements ProgressStorage {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function makeSession(options: WordleSessionOptions = {}): WordleSession {
  const session = new WordleSession(options);
  session.onChange = () => {};
  session.start();
  return session;
}

function typeWord(session: WordleSession, word: string): void {
  for (const letter of word) session.press(letter);
  session.press("ENTER");
}

describe("wordle session", () => {
  it("starts at the highest unlocked level", () => {
    const session = makeSession({ storage: new MemoryStorage() });
    expect(session.state?.levelNum).toBe(1);
    expect(session.state?.answer).toBe("APPLE");
    expect(session.state?.status).toBe("playing");
  });

  it("wins a level, unlocks the next one and saves progress", () => {
    const storage = new MemoryStorage();
    const session = makeSession({ storage });
    typeWord(session, "APPLE");
    expect(session.state?.status).toBe("won");
    expect(session.progress.unlocked).toBe(2);
    expect(session.progress.bestLevel).toBe(1);

    const resumed = new WordleSession({ storage });
    resumed.onChange = () => {};
    resumed.start();
    expect(resumed.state?.levelNum).toBe(2);
  });

  it("loses after the allowed tries without unlocking anything", () => {
    const session = makeSession({ storage: new MemoryStorage() });
    for (const word of ["ABOUT", "ABOVE", "ACTOR", "ADOPT", "AFTER", "AGAIN"]) typeWord(session, word);
    expect(session.state?.status).toBe("lost");
    expect(session.state?.rows).toHaveLength(6);
    expect(session.progress.unlocked).toBe(1);
    expect(session.progress.bestLevel).toBe(0);
  });

  it("rejects short and unknown words without spending a try", () => {
    const session = makeSession({ storage: new MemoryStorage() });
    for (const letter of "ABC") session.press(letter);
    expect(session.submit()).toBe("short");
    for (let i = 0; i < 3; i += 1) session.backspace();
    for (const letter of "ZZZZZ") session.press(letter);
    expect(session.submit()).toBe("unknown");
    expect(session.state?.rows).toHaveLength(0);
    expect(session.state?.current).toBe("ZZZZZ");
  });

  it("gives no campaign progress when cheats were used", () => {
    const session = makeSession({ storage: new MemoryStorage() });
    expect(session.cheatPeek()).toBe(true);
    expect(session.state?.peeked).toBe(true);
    expect(session.state?.cheated).toBe(true);
    typeWord(session, "APPLE");
    expect(session.state?.status).toBe("won");
    expect(session.progress.unlocked).toBe(1);
    expect(session.progress.bestLevel).toBe(0);
  });

  it("reveals letters deterministically and fills the active row", () => {
    const session = makeSession({ storage: new MemoryStorage(), random: () => 0 });
    session.cheatReveal();
    session.cheatReveal();
    expect(session.state?.reveals).toEqual([0, 1]);
    session.cheatFill();
    expect(session.state?.current).toBe("APPLE");
    expect(session.submit()).toBe("won");
  });

  it("adds two tries per cheat up to the hard cap", () => {
    const session = makeSession({ storage: new MemoryStorage() });
    const before = session.state?.tries ?? 0;
    session.cheatTries();
    expect(session.state?.tries).toBe(Math.min(MAX_TRIES, before + 2));
    for (let i = 0; i < 10; i += 1) session.cheatTries();
    expect(session.state?.tries).toBe(MAX_TRIES);
  });

  it("restarts the same level after a win and advances with next", () => {
    const session = makeSession({ storage: new MemoryStorage() });
    typeWord(session, "APPLE");
    session.restart();
    expect(session.state?.levelNum).toBe(1);
    expect(session.state?.status).toBe("playing");
    typeWord(session, "APPLE");
    session.next();
    expect(session.state?.levelNum).toBe(2);
  });

  it("loads generated endless levels past 100", () => {
    const session = makeSession({ storage: new MemoryStorage() });
    session.loadLevel(101);
    expect(session.state?.levelNum).toBe(101);
    expect(session.state?.endless).toBe(true);
  });

  it("ignores legacy progress and mismatched schemas", () => {
    const storage = new MemoryStorage();
    storage.setItem("wordleCampaign_v1", JSON.stringify({ schemaVersion: 1, unlocked: 42, bestLevel: 41 }));
    storage.setItem(PROGRESS_KEY, JSON.stringify({ schema: 99, unlocked: 42, bestLevel: 41 }));
    const session = makeSession({ storage });
    expect(session.state?.levelNum).toBe(1);
    expect(session.progress.bestLevel).toBe(0);
  });

  it("marks the help as seen once", () => {
    const storage = new MemoryStorage();
    const session = makeSession({ storage });
    session.markHelpSeen();
    expect(session.progress.seenHelp).toBe(true);
    const resumed = new WordleSession({ storage });
    expect(resumed.progress.seenHelp).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, seenHelp: true }),
    );
    const session = makeSession({ storage });
    expect(session.state?.levelNum).toBe(7);
    expect(session.bestLevel).toBe(6);
    session.press("A");
    session.cheatReveal();
    expect(session.state?.cheated).toBe(true);

    session.newGame();
    expect(session.state?.levelNum).toBe(1);
    expect(session.state?.rows).toEqual([]);
    expect(session.state?.current).toBe("");
    expect(session.state?.status).toBe("playing");
    expect(session.state?.cheated).toBe(false);
    expect(session.progress.unlocked).toBe(1);
    expect(session.progress.bestLevel).toBe(0);

    const stored = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });
});
