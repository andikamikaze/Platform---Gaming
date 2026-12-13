import { describe, expect, it, vi } from "vitest";
import { createAuditLog, formatLogLine, MAX_LOG_LINES } from "./logger";

describe("audit logger", () => {
  it("formats scope and status", () => {
    expect(formatLogLine({ at: 0, scope: "ui", status: "pass", text: "canvas ok" })).toBe("[ui:pass] canvas ok");
    expect(formatLogLine({ at: 0, scope: "mount", text: "preview siap" })).toBe("[mount] preview siap");
  });

  it("streams lines and keeps only the newest ones", () => {
    const seen = vi.fn();
    const logger = createAuditLog(seen);
    for (let index = 0; index < MAX_LOG_LINES + 10; index += 1) logger.add("gameplay", `frame ${index}`);
    expect(seen).toHaveBeenCalledTimes(MAX_LOG_LINES + 10);
    expect(logger.lines).toHaveLength(MAX_LOG_LINES);
    expect(logger.lines[0]?.text).toBe("frame 10");
    expect(logger.lines.at(-1)?.text).toBe(`frame ${MAX_LOG_LINES + 9}`);
  });

  it("seeds from a previous log and can be cleared", () => {
    const logger = createAuditLog(undefined, [
      { at: 1, scope: "logic", status: "pass", text: "level 1" },
    ]);
    expect(logger.lines).toHaveLength(1);
    logger.clear();
    expect(logger.lines).toHaveLength(0);
  });
});
