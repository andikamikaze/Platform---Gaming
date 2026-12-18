import { beforeEach, describe, expect, it, vi } from "vitest";
import { bonusWords } from "./logic";
import {
  HINT_LETTER_COST,
  REWARD_BONUS,
  REWARD_LEVEL,
  REWARD_NO_HINT,
  STORAGE_KEY,
  WordFinderSession,
} from "./session";

class MemoryStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  clear(): void {
    this.data.clear();
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  get length(): number {
    return this.data.size;
  }
}

/** Appends the wheel positions that spell `word`. */
function spell(session: WordFinderSession, word: string): void {
  session.clearSelection();
  for (const ch of word.toLowerCase()) {
    const index = session.wheel.findIndex((letter, position) => letter === ch && !session.selection.includes(position));
    expect(index, `${word}:${ch}`).toBeGreaterThanOrEqual(0);
    expect(session.appendWheel(index), `${word}:${ch}`).toBe(true);
  }
}

function findWord(session: WordFinderSession, word: string): ReturnType<WordFinderSession["submit"]> {
  spell(session, word);
  return session.submit();
}

function findEveryTarget(session: WordFinderSession): void {
  for (const word of [...session.level.words]) findWord(session, word);
}

describe("word finder session", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", new MemoryStorage());
  });

  it("pays the level and no-hint rewards exactly once", () => {
    const session = new WordFinderSession();
    expect(session.coins).toBe(0);
    findEveryTarget(session);
    expect(session.over).toBe(true);
    expect(session.coins).toBe(REWARD_LEVEL + REWARD_NO_HINT);

    session.replay();
    expect(session.over).toBe(false);
    findEveryTarget(session);
    expect(session.coins).toBe(REWARD_LEVEL + REWARD_NO_HINT);
  });

  it("pays a bonus word once per level and never on replay", () => {
    const session = new WordFinderSession();
    let bonus: string | undefined;
    for (let level = 2; level <= 20 && !bonus; level += 1) {
      session.start(level);
      bonus = bonusWords(session.level)[0];
    }
    expect(bonus).toBeDefined();
    if (!bonus) return;

    const first = findWord(session, bonus);
    expect(first.kind).toBe("bonus");
    expect(first.coins).toBe(REWARD_BONUS);
    expect(session.coins).toBe(REWARD_BONUS);

    const again = findWord(session, bonus);
    expect(again.kind).toBe("repeat");
    expect(session.coins).toBe(REWARD_BONUS);

    session.replay();
    const replayed = findWord(session, bonus);
    expect(replayed.coins).toBe(0);
    expect(session.coins).toBe(REWARD_BONUS);
  });

  it("never lets hints push coins negative", () => {
    const session = new WordFinderSession();
    const poor = session.hintLetter();
    expect(poor.kind).toBe("none");
    expect(poor.reason).toBe("unaffordable");
    expect(session.coins).toBe(0);

    session.grantCoins(HINT_LETTER_COST);
    const hint = session.hintLetter();
    expect(hint.kind).toBe("letter");
    expect(session.coins).toBe(0);
    expect(session.hints).toBe(1);
  });

  it("saves progress after every word", () => {
    const session = new WordFinderSession();
    const firstTarget = session.level.words[0];
    expect(firstTarget).toBeDefined();
    if (!firstTarget) return;
    findWord(session, firstTarget);
    expect(globalThis.localStorage.getItem(STORAGE_KEY)).not.toBeNull();

    const reloaded = new WordFinderSession();
    expect(reloaded.found.has(firstTarget)).toBe(true);
    expect(reloaded.levelIndex).toBe(session.levelIndex);
  });

  it("unlocks levels in order and restores them", () => {
    const session = new WordFinderSession();
    expect(session.isUnlocked(1)).toBe(true);
    expect(session.isUnlocked(2)).toBe(false);
    findEveryTarget(session);
    expect(session.isUnlocked(2)).toBe(true);
    const reloaded = new WordFinderSession();
    expect(reloaded.isUnlocked(2)).toBe(true);
    expect(reloaded.isCompleted(1)).toBe(true);
  });

  it("drops the no-hint bonus when a hint was used", () => {
    const session = new WordFinderSession();
    session.grantCoins(200);
    while (!session.over) session.hintWord();
    expect(session.hints).toBeGreaterThan(0);
    expect(session.coins).toBe(200 - session.hints * 40 + REWARD_LEVEL);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const first = new WordFinderSession();
    findEveryTarget(first);
    expect(first.coins).toBeGreaterThan(0);
    expect(first.unlocked).toBe(2);

    const session = new WordFinderSession();
    expect(session.levelIndex).toBe(2);
    expect(session.coins).toBeGreaterThan(0);
    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.coins).toBe(0);
    expect(session.foundCount).toBe(0);
    expect(session.over).toBe(false);

    const stored = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      coins?: number;
      levels?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.coins).toBe(0);
    expect(stored.levels).toEqual({});
  });
});
