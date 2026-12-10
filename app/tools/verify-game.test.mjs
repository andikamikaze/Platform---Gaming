import { describe, expect, it } from "vitest";
import { computeStatus, mergeStatus, parseArgs } from "./verify-game.mjs";

describe("verify-game helpers", () => {
  it("parses the game id and flags", () => {
    expect(parseArgs(["water-sort", "--smoke"])).toEqual({
      id: "water-sort",
      smoke: true,
      skipTypecheck: false,
      write: true,
    });
    expect(parseArgs(["--skip-typecheck", "--no-write", "chess"])).toEqual({
      id: "chess",
      smoke: false,
      skipTypecheck: true,
      write: false,
    });
  });

  it("requires typecheck, tests and levels", () => {
    expect(computeStatus({ typecheck: true, tests: true, levels: true, smoke: null })).toBe("migrated");
    expect(computeStatus({ typecheck: true, tests: false, levels: true, smoke: null })).toBe("broken");
    expect(computeStatus({ typecheck: false, tests: true, levels: true, smoke: null })).toBe("broken");
    expect(computeStatus({ typecheck: true, tests: true, levels: false, smoke: null })).toBe("broken");
  });

  it("only requires smoke when it was requested and could run", () => {
    expect(computeStatus({ typecheck: true, tests: true, levels: true, smoke: false }, true)).toBe("broken");
    expect(computeStatus({ typecheck: true, tests: true, levels: true, smoke: null }, false)).toBe("migrated");
  });

  it("merges statuses without dropping other games", () => {
    expect(mergeStatus({ "water-sort": { status: "migrated" } }, "chess", { status: "broken" })).toEqual({
      "water-sort": { status: "migrated" },
      chess: { status: "broken" },
    });
  });
});
