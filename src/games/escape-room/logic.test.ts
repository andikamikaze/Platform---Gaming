import { describe, expect, it } from "vitest";
import {
  ITEM_IDS,
  MAX_ROUNDS,
  generateLayout,
  levelName,
  mulberry32,
  solveLevel,
  validateLayout,
  validateLevelData,
} from "./logic";
import { escapeRoomCampaign, levelConfig } from "./levels";
import { EscapeRoomSession, loadProgress, type StorageLike } from "./session";

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("escape-room helpers", () => {
  it("seeds the same RNG stream from the same seed", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 8; i += 1) expect(a()).toBe(b());
    expect(mulberry32(42)()).not.toBe(mulberry32(43)());
  });

  it("names campaign and endless rooms", () => {
    expect(levelName(1)).toBe("Ruang Belajar 1");
    expect(levelName(20)).toBe("Ruang Jam 20");
    expect(levelName(21)).toBe("Ruang Belajar 21");
    expect(levelName(101)).toBe("Endless Room 101");
  });

  it("builds deterministic generated rooms", () => {
    const first = generateLayout(150, 12345);
    const second = generateLayout(150, 12345);
    expect(first).toEqual(second);
    expect(first.name).toBe("Endless Room 150");
    expect(first.endless).toBe(true);
    expect(validateLayout(first)).toBe(true);
  });

  it("keeps code equal to the order digits for every static room", () => {
    for (const envelope of escapeRoomCampaign.levels) {
      const level = envelope.data;
      const expected = level.order.map((carrier) => String(level.clues[carrier]?.digit)).join("");
      expect(level.code, envelope.id).toBe(expected);
      expect(level.carriers, envelope.id).toHaveLength(4);
      expect(new Set(level.carriers).size, envelope.id).toBe(4);
    }
  });
});

describe("escape-room session", () => {
  it("starts ready at the unlocked room and clamps selection", () => {
    const session = new EscapeRoomSession(memoryStorage());
    expect(session.phase).toBe("ready");
    expect(session.levelIndex).toBe(1);
    expect(session.level.name).toBe("Kamar Anak");
    session.stepLevel(-1);
    expect(session.levelIndex).toBe(1);
    session.stepLevel(1);
    expect(session.levelIndex).toBe(1);
  });

  it("plays the key -> desk -> painting -> keypad loop", () => {
    const session = new EscapeRoomSession(memoryStorage());
    session.start(1);
    expect(session.ap).toBe(3);

    const key = session.inspect("rug");
    expect(key?.kind).toBe("item");
    expect(session.items.key).toBe(true);
    expect(session.ap).toBe(2);

    const desk = session.useItem("key", "desk");
    expect(desk?.kind).toBe("unlock");
    expect(session.open.desk).toBe(true);
    expect(session.items.key).toBe(false);

    const painting = session.inspect("painting");
    expect(painting?.kind).toBe("clue");
    expect(session.orderKnown).toBe(true);

    const win = session.enterCode(session.level.code);
    expect(win?.kind).toBe("win");
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(0);
    expect(session.progressData.unlocked).toBe(2);
  });

  it("spends 2 AP on a wrong code and passes the turn at 0 AP", () => {
    const session = new EscapeRoomSession(memoryStorage());
    session.start(1);
    const wrong = session.level.code === "0000" ? "1111" : "0000";
    session.enterCode(wrong);
    expect(session.ap).toBe(1);
    session.enterCode(wrong);
    expect(session.turnsTaken).toBe(1);
    expect(session.ap).toBe(3);
  });

  it("ends after MAX_ROUNDS turns", () => {
    const session = new EscapeRoomSession(memoryStorage());
    session.start(1);
    for (let i = 0; i < MAX_ROUNDS; i += 1) session.endTurn();
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(-1);
    expect(session.round).toBe(MAX_ROUNDS);
  });

  it("denies the wrong item without consuming it", () => {
    const session = new EscapeRoomSession(memoryStorage());
    session.start(1);
    session.inspect("rug");
    const deny = session.useItem("key", "painting");
    expect(deny?.kind).toBe("deny");
    expect(session.items.key).toBe(true);
    expect(session.ap).toBe(1);
  });

  it("records best turns for clean wins and persists the campaign", () => {
    const storage = memoryStorage();
    const session = new EscapeRoomSession(storage);
    session.start(1);
    session.orderKnown = true;
    for (const carrier of session.level.carriers) session.known[carrier] = true;
    session.enterCode(session.level.code);

    expect(session.progressData.unlocked).toBe(2);
    expect(session.progressData.bestTurns).toBe(1);
    const reloaded = loadProgress(storage);
    expect(reloaded.unlocked).toBe(2);
    expect(reloaded.bestTurns).toBe(1);

    const next = new EscapeRoomSession(storage);
    expect(next.levelIndex).toBe(2);
  });

  it("unlocks progress on a cheated win but does not save a best score", () => {
    const session = new EscapeRoomSession(memoryStorage());
    session.start(1);
    session.applyCheat("clues");
    session.applyCheat("order");
    session.enterCode(session.level.code);
    expect(session.progressData.unlocked).toBe(2);
    expect(session.progressData.bestTurns).toBe(0);
  });

  it("advances the campaign after the instant win cheat", () => {
    const storage = memoryStorage();
    const session = new EscapeRoomSession(storage);
    session.start(1);
    session.applyCheat("win");
    expect(session.isWin).toBe(true);
    expect(session.progressData.unlocked).toBe(2);
    expect(session.progressData.bestTurns).toBe(0);
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(loadProgress(storage).unlocked).toBe(2);
  });

  it("wipes progress and starts over at room 1 on new game", () => {
    const storage = memoryStorage();
    const session = new EscapeRoomSession(storage);
    session.start(1);
    session.applyCheat("win");
    expect(session.progressData.unlocked).toBe(2);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.level.name).toBe("Kamar Anak");
    expect(session.phase).toBe("play");
    expect(session.ap).toBe(3);
    expect(session.turnsTaken).toBe(0);
    expect(session.progressData).toEqual({ schema: 3, unlocked: 1, bestLevel: 0, bestTurns: 0 });
    expect(loadProgress(storage).unlocked).toBe(1);
  });

  it("applies every cheat without breaking the session", () => {
    const session = new EscapeRoomSession(memoryStorage());
    session.start(1);
    expect(session.applyCheat("items")?.kind).toBe("item");
    expect(ITEM_IDS.every((item) => session.items[item])).toBe(true);
    expect(session.applyCheat("unlock")?.kind).toBe("unlock");
    expect(session.open.desk).toBe(true);
    expect(session.applyCheat("order")?.kind).toBe("clue");
    expect(session.orderKnown).toBe(true);
    expect(session.applyCheat("clues")?.kind).toBe("clue");
    expect(session.foundClueCount()).toBe(session.level.carriers.length);
    expect(session.applyCheat("ap")?.kind).toBe("info");
    expect(session.ap).toBe(9);
    expect(session.applyCheat("code")?.detail).toContain(session.level.code);
    expect(session.applyCheat("win")?.kind).toBe("win");
    expect(session.winner).toBe(0);
  });

  it("freezes the clock while paused", () => {
    let now = 1_000;
    const session = new EscapeRoomSession(memoryStorage(), () => now);
    session.start(1);
    now += 5_000;
    session.tick();
    expect(session.timeSec).toBe(5);
    session.pause(true);
    now += 10_000;
    session.tick();
    expect(session.timeSec).toBe(5);
    session.pause(false);
    now += 2_000;
    session.tick();
    expect(session.timeSec).toBe(7);
  });

  it("suggests the next step with hints", () => {
    const session = new EscapeRoomSession(memoryStorage());
    session.start(1);
    expect(session.hint()).toContain("kunci");
    session.inspect("rug");
    expect(session.hint()).toContain("meja");
    session.useItem("key", "desk");
    expect(session.hint().length).toBeGreaterThan(0);
  });

  it("has a winning path for every campaign room", () => {
    for (let index = 1; index <= 100; index += 1) {
      const level = levelConfig(index);
      expect(validateLevelData(level), `level ${index}`).toEqual([]);
      expect(solveLevel(level)?.actions, `level ${index}`).toBeLessThanOrEqual(MAX_ROUNDS * 3);
    }
  });
});
