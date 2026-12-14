import { describe, expect, it } from "vitest";
import { summarizeLevels, type LevelAuditResult } from "./types";

function level(overrides: Partial<LevelAuditResult> = {}): LevelAuditResult {
  return {
    level: 1,
    menu: { status: "pass", detail: "standard" },
    logic: { status: "pass", detail: "" },
    ui: { status: "pass", detail: "" },
    gameplay: { status: "pass", detail: "" },
    win: { status: "pass", detail: "" },
    lose: { status: "pass", detail: "" },
    ...overrides,
  };
}

describe("summarizeLevels with the menu check", () => {
  it("fails the level when the main menu is missing", () => {
    expect(summarizeLevels([level({ menu: { status: "fail", detail: "none" } })])).toBe("fail");
  });

  it("stays partial when the menu check was skipped", () => {
    expect(summarizeLevels([level({ menu: { status: "skip", detail: "belum dijalankan" } })])).toBe(
      "partial",
    );
  });

  it("passes when every check including the menu passes", () => {
    expect(summarizeLevels([level()])).toBe("pass");
  });
});
