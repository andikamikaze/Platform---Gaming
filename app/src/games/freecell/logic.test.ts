import { describe, expect, it } from "vitest";
import {
  canFoundation,
  canTableau,
  dealFromNumber,
  findHint,
  freshPlayer,
  isStuck,
  maxMovable,
  type Card,
  type FreeCellPlayer,
  type Suit,
} from "./logic";
import { FreeCellSession } from "./session";
import { solveDeal } from "./solver";

const card = (rank: number, suit: Suit): Card => ({ rank, suit });

const pairs = (cards: readonly Card[]): [number, number][] => cards.map((entry) => [entry.rank, entry.suit]);

function withMemoryStorage<T>(run: (store: Map<string, string>) => T): T {
  const store = new Map<string, string>();
  const stub = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
  const holder = globalThis as { localStorage?: Storage };
  const previous = holder.localStorage;
  holder.localStorage = stub as unknown as Storage;
  try {
    return run(store);
  } finally {
    if (previous === undefined) delete holder.localStorage;
    else holder.localStorage = previous;
  }
}

describe("freecell deal", () => {
  it("reproduces Microsoft FreeCell deal #1", () => {
    const deal = dealFromNumber(1);
    expect(deal.map(pairs)).toEqual([
      [[11, 2], [13, 2], [2, 0], [4, 3], [3, 0], [6, 2], [6, 0]],
      [[2, 2], [13, 3], [13, 0], [5, 3], [10, 2], [8, 0], [9, 3]],
      [[9, 1], [9, 0], [9, 2], [10, 0], [4, 0], [8, 2], [2, 1]],
      [[11, 3], [5, 0], [12, 2], [12, 1], [10, 1], [12, 0], [6, 1]],
      [[5, 2], [1, 2], [11, 0], [4, 1], [8, 1], [6, 3]],
      [[7, 1], [12, 3], [1, 0], [1, 3], [2, 3], [3, 2]],
      [[7, 3], [13, 1], [1, 1], [4, 2], [11, 1], [8, 3]],
      [[5, 1], [3, 1], [3, 3], [7, 0], [7, 2], [10, 3]],
    ]);
  });

  it("deals a complete 52-card deck into 8 columns", () => {
    const deal = dealFromNumber(32000);
    expect(deal).toHaveLength(8);
    const flat = deal.flat();
    expect(flat).toHaveLength(52);
    expect(new Set(flat.map((entry) => `${entry.rank}:${entry.suit}`)).size).toBe(52);
    expect(deal.map((col) => col.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
  });

  it("is deterministic per deal number and differs between deals", () => {
    expect(dealFromNumber(42)).toEqual(dealFromNumber(42));
    expect(dealFromNumber(42)).not.toEqual(dealFromNumber(43));
  });
});

describe("freecell rules", () => {
  it("builds tableau runs down in alternating colors", () => {
    expect(canTableau(card(5, 1), card(6, 0))).toBe(true); // red 5 on black 6
    expect(canTableau(card(5, 0), card(6, 1))).toBe(true); // black 5 on red 6
    expect(canTableau(card(5, 2), card(6, 3))).toBe(true); // red 5 on black 6
    expect(canTableau(card(5, 1), card(6, 2))).toBe(false); // both red
    expect(canTableau(card(4, 1), card(6, 0))).toBe(false); // wrong rank
    expect(canTableau(card(13, 0), null)).toBe(true); // any card on an empty column
  });

  it("builds foundations up by suit from the ace", () => {
    expect(canFoundation(card(1, 0), null)).toBe(true);
    expect(canFoundation(card(2, 0), null)).toBe(false);
    expect(canFoundation(card(2, 0), card(1, 0))).toBe(true);
    expect(canFoundation(card(2, 1), card(1, 0))).toBe(false);
    expect(canFoundation(card(3, 0), card(1, 0))).toBe(false);
  });

  it("limits supermoves by free cells and empty columns", () => {
    expect(maxMovable(0, 0)).toBe(1);
    expect(maxMovable(4, 0)).toBe(5);
    expect(maxMovable(4, 1)).toBe(10);
    expect(maxMovable(2, 2)).toBe(12);
  });

  it("starts with four empty cells, four foundations and no moves", () => {
    const player = freshPlayer(1);
    expect(player.free).toEqual([null, null, null, null]);
    expect(player.found).toEqual([null, null, null, null]);
    expect(player.moves).toBe(0);
    expect(player.cheated).toBe(false);
  });

  it("suggests a productive hint for a fresh deal", () => {
    const hint = findHint(freshPlayer(1));
    expect(hint).not.toBeNull();
    expect(hint?.from).toBeDefined();
    expect(hint?.to).toBeDefined();
  });

  it("detects a dead position and accepts a live one", () => {
    const dead: FreeCellPlayer = {
      cols: [
        [card(13, 0)],
        [card(13, 1)],
        [card(13, 2)],
        [card(13, 3)],
        [card(13, 0)],
        [card(13, 1)],
        [card(13, 2)],
        [card(13, 3)],
      ],
      free: [card(13, 0), card(13, 1), card(13, 2), card(13, 3)],
      found: [null, null, null, null],
      moves: 0,
      cheated: false,
      stuck: false,
    };
    expect(isStuck(dead)).toBe(true);
    expect(isStuck(freshPlayer(1))).toBe(false);
  });
});

describe("freecell solver", () => {
  it("proves Microsoft deals #1 and #2 are solvable", () => {
    expect(solveDeal(1).solved).toBe(true);
    expect(solveDeal(2).solved).toBe(true);
  }, 120_000);

  it("is deterministic", () => {
    expect(solveDeal(3)).toEqual(solveDeal(3));
  }, 120_000);
});

describe("freecell session", () => {
  it("keeps progress in the v2 namespace and advances after a win", () => {
    withMemoryStorage((store) => {
      const session = new FreeCellSession(1);
      expect(session.snapshot()).toMatchObject({ level: 1, deal: 1, phase: "play", moves: 0, home: 0, best: null });

      session.runInstantWin();
      expect(session.currentPhase).toBe("over");
      expect(session.currentWinner).toBe(0);
      expect(session.snapshot().home).toBe(52);
      // Cheated wins never record a best score.
      expect(session.bestForCurrentDeal()).toBeNull();

      const raw = JSON.parse(store.get("gamespace.v2.freecell") ?? "null") as {
        schema: number;
        unlocked: number;
        current: number;
      };
      expect(raw.schema).toBe(1);
      expect(raw.unlocked).toBe(2);
      expect(raw.current).toBe(2);
      for (const key of store.keys()) expect(key.startsWith("gamespace.v2.")).toBe(true);

      session.next();
      expect(session.snapshot()).toMatchObject({ level: 2, deal: 2, phase: "play", moves: 0 });
    });
  });

  it("applies a hint move and counts it", () => {
    const session = new FreeCellSession(1);
    const hint = session.hint();
    expect(hint).not.toBeNull();
    if (!hint) return;
    const feedback = session.tryMove(hint.from, hint.to);
    expect(feedback.ok, feedback.message).toBe(true);
    expect(session.snapshot().moves).toBe(1);
    session.restart();
    expect(session.snapshot().moves).toBe(0);
  });

  it("rejects illegal moves without mutating the board", () => {
    const session = new FreeCellSession(1);
    const before = session.snapshot();
    const feedback = session.tryMove({ zone: "col", col: 0, idx: 0 }, { zone: "found", fi: 0 });
    expect(feedback.ok).toBe(false);
    expect(session.snapshot()).toEqual(before);
  });
});
