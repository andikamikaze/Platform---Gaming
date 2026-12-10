import { describe, expect, it } from "vitest";
import { parseProgressFields, parseSchema } from "./schemas";

describe("audit session hints", () => {
  it("reads the schema constant", () => {
    expect(parseSchema('const STORAGE_KEY = "gamespace.v2.water-sort";\nconst SCHEMA = 1;')).toBe(1);
    expect(parseSchema('const PROGRESS_SCHEMA = 2;\nconst SAVE_KEY = "gamespace.v2.word-guess";')).toBe(2);
  });

  it("prefers the campaign schema over room or UI schemas", () => {
    const source = ['const ROOM_SCHEMA = 7;', 'const STORAGE_KEY = "gamespace.v2.example";', 'const SCHEMA = 3;'].join(
      "\n",
    );
    expect(parseSchema(source)).toBe(3);
  });

  it("returns undefined when no schema exists", () => {
    expect(parseSchema('const STORAGE_KEY = "gamespace.v2.plain";')).toBeUndefined();
  });

  it("collects resume progress fields and ignores score records", () => {
    const source = [
      "this.progress = loadProgress();",
      "this.levelIndex = clampLevel(this.progress.current);",
      "this.level = levelConfig(this.progress.unlocked);",
      "return this.progress.bestScore;",
      "this.progress.bestLevel = Math.max(this.progress.bestLevel, 3);",
    ].join("\n");
    expect(parseProgressFields(source)).toEqual(["current", "unlocked", "bestLevel"]);
  });

  it("reads nested save progress", () => {
    expect(parseProgressFields("this.levelNum = levelNum ?? this.save.progress.currentLevel ?? 1;")).toEqual([
      "currentLevel",
    ]);
  });
});
