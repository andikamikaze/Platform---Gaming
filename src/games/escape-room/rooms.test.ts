import { describe, expect, it } from "vitest";
import { levelConfig } from "./levels";
import { validatePuzzle } from "./puzzles";
import { ROOM_ART } from "./roomArt";
import { ROOM_THEMES, roomTheme } from "./rooms";
import { EscapeRoomSession, type StorageLike } from "./session";

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe("room themes", () => {
  it("covers all 100 campaign rooms with unique names", () => {
    expect(ROOM_THEMES).toHaveLength(100);
    const names = new Set<string>();
    for (const theme of ROOM_THEMES) {
      expect(theme.name.trim().length).toBeGreaterThan(0);
      names.add(theme.name);
    }
    expect(names.size).toBe(100);
    expect(roomTheme(1)?.name).toBe("Kamar Anak");
    expect(roomTheme(100)?.name).toBe("The Final Escape: Ruang Dimensi");
    expect(roomTheme(101)).toBeNull();
  });

  it("applies the document name to the level config", () => {
    expect(levelConfig(1).name).toBe("Kamar Anak");
    expect(levelConfig(50).name).toBe("Ruang Ilusi");
    expect(levelConfig(100).name).toBe("The Final Escape: Ruang Dimensi");
    expect(levelConfig(101).name).toBe("Endless Room 101");
  });

  it("uses every archetype across the campaign", () => {
    const kinds = new Set<string>();
    for (const theme of ROOM_THEMES) {
      for (const puzzle of Object.values(theme.puzzles ?? {})) kinds.add(puzzle.kind);
    }
    expect([...kinds].sort()).toEqual([
      "cipher",
      "code",
      "count",
      "grid",
      "logicSeat",
      "match",
      "memory",
      "mirror",
      "morse",
      "mosaic",
      "order",
      "timeline",
    ]);
    expect(ROOM_THEMES.every((theme) => Boolean(theme.puzzles))).toBe(true);
  });

  it("covers every required role for rooms with a layout", () => {
    for (const [index, theme] of ROOM_THEMES.entries()) {
      if (!theme.objects) continue;
      const level = levelConfig(index + 1);
      const roles = theme.objects
        .map((object) => object.role)
        .filter((role): role is NonNullable<typeof role> => Boolean(role));
      expect(new Set(roles).size, `level ${index + 1} role ganda`).toBe(roles.length);
      const required = new Set([
        ...level.carriers,
        ...level.containers,
        level.keySource,
        level.orderLoc,
        ...(level.poster ? (["poster"] as const) : []),
      ]);
      for (const role of required) {
        expect(roles, `level ${index + 1} role ${role}`).toContain(role);
      }
      for (const role of roles) {
        if (role === "vent" || role === "safe") {
          expect(level.containers, `level ${index + 1} wadah ${role}`).toContain(role);
        }
        if (role === "poster") expect(level.poster, `level ${index + 1} poster`).toBe(true);
      }
      for (const object of theme.objects) {
        expect(object.x, `level ${index + 1} x`).toBeGreaterThanOrEqual(0);
        expect(object.y, `level ${index + 1} y`).toBeGreaterThanOrEqual(0);
        expect(object.x + object.w, `level ${index + 1} kanan`).toBeLessThanOrEqual(720);
        expect(object.y + object.h, `level ${index + 1} bawah`).toBeLessThanOrEqual(440);
        expect(ROOM_ART[object.art], `art ${object.art}`).toBeTypeOf("function");
      }
    }
  });

  it("only attaches valid puzzles and clue text to real carriers", () => {
    for (const [index, theme] of ROOM_THEMES.entries()) {
      const level = levelConfig(index + 1);
      for (const [carrier, puzzle] of Object.entries(theme.puzzles ?? {})) {
        expect(level.carriers, `level ${index + 1} carrier ${carrier}`).toContain(carrier);
        expect(validatePuzzle(puzzle)).toEqual([]);
      }
      for (const carrier of Object.keys(theme.clueText ?? {})) {
        expect(level.carriers, `level ${index + 1} clue ${carrier}`).toContain(carrier);
      }
    }
  });
});

describe("bespoke puzzles in a session", () => {
  it("gates the clue until the puzzle is solved", () => {
    const session = new EscapeRoomSession(memoryStorage(), () => 0);
    session.start(1);

    const gated = session.inspect("books");
    expect(gated?.kind).toBe("puzzle");
    expect(session.known.books).toBeUndefined();

    const solved = session.solvePuzzle("books");
    expect(solved?.kind).toBe("clue");
    expect(session.known.books).toBe(true);
    expect(session.solvedPuzzles.books).toBe(true);

    const again = session.inspect("books");
    expect(again?.kind).toBe("clue");
  });

  it("keeps classic rooms puzzle-free", () => {
    const session = new EscapeRoomSession(memoryStorage(), () => 0);
    session.start(50);
    expect(session.puzzleFor("clock")).toBeNull();
    expect(session.inspect("clock")?.kind).not.toBe("puzzle");
  });
});
