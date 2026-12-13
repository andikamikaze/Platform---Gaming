import { describe, expect, it } from "vitest";
import { STORAGE_KEY, PemimpinSession, loadSave, saveSave, type StorageLike } from "./session";

class MemoryStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe("pemimpin-nusantara session", () => {
  it("starts a level without touching the shell or legacy keys", () => {
    const storage = new MemoryStorage();
    storage.setItem("pemimpinNusantaraBest_v2", "999");
    const session = new PemimpinSession(storage, 1);
    // Tier 0 has no staff: the legacy flow jumps straight to campaign promises.
    expect(session.state.phase).toBe("janji");
    expect(session.state.levelNum).toBe(1);
    expect(session.state.reports).toHaveLength(1);
    expect(session.state.p.s).toEqual([46, 53, 50, 52, 71]);
    // Legacy keys are never read.
    expect(session.best).toBe(0);
    for (const key of [...storage.map.keys()]) {
      if (key !== STORAGE_KEY) expect(key).toBe("pemimpinNusantaraBest_v2");
    }
  });

  it("walks promises, budget and the first turn", () => {
    const session = new PemimpinSession(new MemoryStorage(), 1);
    session.announcePromises([0, 1, 2]);
    expect(session.state.phase).toBe("budget");
    expect(session.state.p.janji).toEqual([0, 1, 2]);
    session.setBudget([25, 25, 25, 25]);
    expect(session.state.phase).toBe("play");
    expect(session.state.reports.length).toBeGreaterThanOrEqual(2);
    const before = session.state.round;
    const outcome = session.chooseOption(0);
    expect(outcome.ok).toBe(true);
    expect(session.state.round).toBe(before + 1);
  });

  it("appoints staff when the tier has a cabinet", () => {
    const session = new PemimpinSession(new MemoryStorage(), 29);
    expect(session.state.phase).toBe("staff");
    session.appointStaff(0);
    expect(session.state.p.staff).toHaveLength(1);
    expect(session.state.phase).toBe("janji");
  });

  it("responds to citizen reports with a quick inspection", () => {
    const session = new PemimpinSession(new MemoryStorage(), 1);
    session.announcePromises([0, 1, 2]);
    session.setBudget([25, 25, 25, 25]);
    const report = session.state.reports.find((r) => r.p == null);
    expect(report).toBeDefined();
    const sidak = session.state.p.sidak;
    session.respond(report!.id, 0);
    expect(session.state.p.sidak).toBe(sidak - 1);
    expect(report!.p).toBe(0);
  });

  it("ends the term when an indicator runs out", () => {
    const session = new PemimpinSession(new MemoryStorage(), 1);
    session.announcePromises([0, 1, 2]);
    session.setBudget([25, 25, 25, 25]);
    session.state.p.s[2] = 0;
    session.chooseOption(0);
    expect(session.over).not.toBeNull();
    expect(session.state.phase).toBe("end");
  });

  it("applies the legacy cheat actions", () => {
    const session = new PemimpinSession(new MemoryStorage(), 1);
    const before = [...session.state.p.s];
    session.boostCheat();
    expect(session.state.p.s).toEqual(before.map((v) => Math.min(100, v + 20)));
    expect(session.state.p.cheat).toBe(true);
    const money = session.state.p.assets.logistik;
    session.moneyCheat();
    expect(session.state.p.assets.logistik).toBe(money + 30);
    session.shieldCheat();
    expect(session.state.p.shield).toBe(true);
  });

  it("round-trips the gamespace.v2 save data", () => {
    const storage = new MemoryStorage();
    const save = loadSave(storage);
    save.best = 321;
    save.rank = 12;
    save.progress.currentLevel = 7;
    save.career.tier = 3;
    saveSave(storage, save);
    const loaded = loadSave(storage);
    expect(loaded.best).toBe(321);
    expect(loaded.rank).toBe(12);
    expect(loaded.progress.currentLevel).toBe(7);
    expect(loaded.career.tier).toBe(3);
    expect(storage.getItem(STORAGE_KEY)).toContain("\"best\":321");
  });

  it("ignores corrupt or legacy-shaped storage", () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, "{not json");
    expect(loadSave(storage).best).toBe(0);
    storage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, best: 999 }));
    expect(loadSave(storage).best).toBe(0);
  });

  it("migrates a flat level field into progress", () => {
    const storage = new MemoryStorage();
    // Shape written by the audit level override on a fresh save.
    storage.setItem(STORAGE_KEY, JSON.stringify({ schema: 2, unlocked: 100, level: 100, unlockedLevel: 100, currentLevel: 100 }));
    const loaded = loadSave(storage);
    expect(loaded.progress.currentLevel).toBe(100);
    expect(loaded.progress.unlockedLevel).toBe(100);
    expect(new PemimpinSession(storage).levelNum).toBe(100);
  });

  it("plays a full level to an end state without crashing", () => {
    const session = new PemimpinSession(new MemoryStorage(), 1);
    session.announcePromises([0, 1, 2]);
    session.setBudget([25, 25, 25, 25]);
    let guard = 0;
    while (!session.over && guard < 200) {
      guard += 1;
      const state = session.state;
      if (state.phase !== "play") break;
      if (state.sub === "instr") {
        session.chooseOption(0);
        continue;
      }
      const report = state.reports.find((r) => r.p == null);
      if (report && state.p.sidak > 0 && (state.p.s[1] ?? 0) > 5) {
        session.respond(report.id, 0);
        if (session.over) break;
      }
      const options = state.lv.deck[state.round]?.o ?? [];
      let best = 0;
      let bestSum = -Infinity;
      options.forEach((option, index) => {
        const sum = option.e.reduce((a, b) => a + b, 0);
        if (sum > bestSum) {
          bestSum = sum;
          best = index;
        }
      });
      session.chooseOption(best);
    }
    expect(session.over).not.toBeNull();
    expect(session.state.phase).toBe("end");
    expect(guard).toBeLessThan(200);
    expect(session.state.log.length).toBeGreaterThan(0);
  });
});

describe("pemimpin-nusantara resume", () => {
  function resumeStorage(level: number): MemoryStorage {
    const storage = new MemoryStorage();
    const save = loadSave(storage);
    save.progress.unlockedLevel = level;
    save.progress.currentLevel = level;
    saveSave(storage, save);
    return storage;
  }

  it.each([100, 101])("restores level %i from progress.currentLevel", (level) => {
    const session = new PemimpinSession(resumeStorage(level));
    expect(session.levelNum).toBe(level);
    expect(session.state.levelNum).toBe(level);
    expect(session.levelLabel).toBe(`L${level}`);
    expect(session.level.id).toBe(level);
  });

  it.each([100, 101])("keeps level %i on restart and advances past it after a win", (level) => {
    const storage = resumeStorage(level);
    const session = new PemimpinSession(storage);

    session.newGame();
    expect(session.levelNum).toBe(level);
    expect(loadSave(storage).progress.currentLevel).toBe(level);

    session.state.over = { win: true, why: "test", sc: 0, levelNum: level, nextLevel: level + 1 };
    session.continueAfterEnd();
    expect(session.levelNum).toBe(level + 1);
    expect(session.state.levelNum).toBe(level + 1);
    expect(session.levelLabel).toBe(`L${level + 1}`);
    expect(loadSave(storage).progress.currentLevel).toBe(level + 1);
  });

  it("retries the resumed level instead of falling back to the first levels", () => {
    const session = new PemimpinSession(resumeStorage(100));
    session.state.over = { win: false, why: "test", sc: 0, levelNum: 100, nextLevel: 100 };
    session.continueAfterEnd();
    expect(session.levelNum).toBe(100);
    expect(session.state.levelNum).toBe(100);
  });

  it("persists a level jump as the resume point", () => {
    const storage = new MemoryStorage();
    const session = new PemimpinSession(storage);
    session.newGame(57);
    expect(loadSave(storage).progress.currentLevel).toBe(57);
    expect(new PemimpinSession(storage).levelNum).toBe(57);
  });
});
