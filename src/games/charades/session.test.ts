import { describe, expect, it } from "vitest";
import { PROGRESS_KEY, CharadesSession, loadProgress, type ProgressStorage } from "./session";

function memoryStorage(): ProgressStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("charades session", () => {
  it("starts on level 1 in campaign mode and keeps progress in the v2 namespace", () => {
    const storage = memoryStorage();
    const session = new CharadesSession({ storage, seed: () => 1 });
    expect(session.state).toBeNull();
    session.start();
    expect(session.state?.mode).toBe("campaign");
    expect(session.state?.levelNum).toBe(1);
    expect(session.state?.config?.name).toBe("Warm-Up 1");
    expect(storage.getItem(PROGRESS_KEY)).toBeNull();
  });

  it("clears a level after enough correct answers and saves progress", () => {
    const storage = memoryStorage();
    const session = new CharadesSession({ storage, seed: () => 1 });
    session.start();
    const target = session.state?.config?.targetCorrect ?? 1;
    for (let index = 0; index < target; index += 1) {
      expect(session.chooseOption(session.state?.round?.word.w ?? "")).toBe(true);
      session.advance(800);
    }
    expect(session.state?.phase).toBe("over");
    expect(session.state?.overKind).toBe("cleared");
    expect(loadProgress(storage).highestCleared).toBe(1);
    expect(new CharadesSession({ storage }).progress.highestCleared).toBe(1);
    expect(storage.getItem(PROGRESS_KEY)).toContain("\"highestCleared\":1");
  });

  it("charges five seconds for a wrong answer", () => {
    const session = new CharadesSession({ storage: memoryStorage(), seed: () => 1 });
    session.start();
    const before = session.state?.remainingMs ?? 0;
    session.submitGuess("zzzz");
    expect(session.state?.remainingMs).toBe(Math.max(0, before - 5000));
    expect(session.state?.feedback?.tone).toBe("bad");
  });

  it("counts a timeout as a pass and moves to the next round", () => {
    const session = new CharadesSession({ storage: memoryStorage(), seed: () => 1 });
    session.start();
    session.advance(90_000);
    expect(session.state?.passes).toBe(1);
    session.advance(300);
    expect(session.state?.index).toBe(1);
  });

  it("fails when the pass limit is exceeded", () => {
    const session = new CharadesSession({ storage: memoryStorage(), seed: () => 1 });
    session.start();
    const limit = session.state?.config?.passLimit ?? 1;
    for (let index = 0; index <= limit; index += 1) {
      session.pass(false);
      session.advance(300);
    }
    expect(session.state?.phase).toBe("over");
    expect(session.state?.overKind).toBe("failed");
  });

  it("marks cheat runs and skips saved progress", () => {
    const storage = memoryStorage();
    const session = new CharadesSession({ storage, seed: () => 1 });
    session.start();
    const target = session.state?.config?.targetCorrect ?? 1;
    for (let index = 0; index < target; index += 1) {
      session.applyCheat("solve");
      session.advance(500);
    }
    expect(session.state?.cheated).toBe(true);
    expect(session.state?.overKind).toBe("cleared");
    expect(loadProgress(storage).highestCleared).toBe(0);
  });

  it("runs a party round, scores words and stores the party best", () => {
    const storage = memoryStorage();
    const session = new CharadesSession({ storage, seed: () => 42 });
    session.startParty(30);
    expect(session.state?.mode).toBe("party");
    session.partyNext(true);
    session.partyNext(false);
    expect(session.state?.party?.score).toBe(1);
    session.advance(30_000);
    expect(session.state?.phase).toBe("over");
    expect(session.state?.overKind).toBe("party");
    expect(loadProgress(storage).partyBest).toBe(1);
  });

  it("pauses the clock and the scheduled transitions", () => {
    const session = new CharadesSession({ storage: memoryStorage(), seed: () => 1 });
    session.start();
    session.setPaused(true);
    const before = session.state?.remainingMs ?? 0;
    session.advance(10_000);
    expect(session.state?.remainingMs).toBe(before);
    session.setPaused(false);
    session.advance(1_000);
    expect(session.state?.remainingMs).toBe(before - 1_000);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const storage = memoryStorage();
    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ schema: 1, highestCleared: 5, endlessBest: 100, bestScore: 8, partyBest: 3 }),
    );
    const session = new CharadesSession({ storage, seed: () => 1 });
    session.start();
    expect(session.state?.levelNum).toBe(6);

    session.newGame();
    expect(session.state?.levelNum).toBe(1);
    expect(session.state?.correct).toBe(0);
    expect(session.progress.highestCleared).toBe(0);
    expect(session.progress.bestScore).toBe(0);

    const stored = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "{}") as {
      highestCleared?: number;
      bestScore?: number;
      partyBest?: number;
    };
    expect(stored.highestCleared).toBe(0);
    expect(stored.bestScore).toBe(0);
    expect(stored.partyBest).toBe(0);
  });
});
