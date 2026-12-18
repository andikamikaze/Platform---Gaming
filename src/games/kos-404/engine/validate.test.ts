import { describe, expect, it } from "vitest";
import { CAMPAIGN } from "../content";
import type { LevelDef } from "./types";
import { validateLevel } from "./validate";

describe("kos-404 level validation", () => {
  for (const level of CAMPAIGN) {
    it(`level ${level.number} (${level.title}) is solvable`, () => {
      expect(validateLevel(level)).toEqual([]);
    });
  }

  it("reports an unreachable solution flag", () => {
    const base = CAMPAIGN[0] as LevelDef;
    const broken: LevelDef = {
      ...base,
      solution: { requires: [...base.solution.requires, "flag:tidak-ada"] },
    };
    expect(validateLevel(broken)).toContain('solution needs unreachable flag "flag:tidak-ada"');
  });

  it("reports a chat that references a missing contact", () => {
    const base = CAMPAIGN[0] as LevelDef;
    const broken: LevelDef = {
      ...base,
      apps: {
        ...base.apps,
        chat: [{ id: "x", name: "X", contactId: "hilang", messages: [] }],
      },
    };
    expect(validateLevel(broken).some((problem) => problem.includes("missing contact"))).toBe(true);
  });

  it("reports a locked file without a hint", () => {
    const base = CAMPAIGN[0] as LevelDef;
    const broken: LevelDef = {
      ...base,
      apps: {
        ...base.apps,
        files: [{ id: "f", name: "f.dat", kind: "system", code: { value: "1", hint: "" } }],
      },
    };
    expect(validateLevel(broken).some((problem) => problem.includes("locked without a hint"))).toBe(true);
  });
});
