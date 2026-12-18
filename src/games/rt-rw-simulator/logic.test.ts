import { describe, expect, it } from "vitest";
import { MESSAGES, applyOption, moveTile } from "./logic";
import { RtRwSession } from "./session";

describe("rt-rw-simulator logic", () => {
  it("clamps meters and cash", () => {
    const next = applyOption({ trust: 99, harmony: 0, security: 50, cash: 10 }, MESSAGES[0]!.options[2]!);
    expect(next.trust).toBe(100);
    expect(next.cash).toBe(10);
  });

  it("keeps the player inside the RW map", () => {
    expect(moveTile({ x: 0, y: 0 }, "left")).toEqual({ x: 0, y: 0 });
    expect(moveTile({ x: 14, y: 7 }, "down")).toEqual({ x: 14, y: 7 });
  });

  it("blocks a field reply until the location is visited, then completes the week", () => {
    const session = new RtRwSession();
    expect(session.chooseOption(MESSAGES[0]!.options[0]!)).toBe(true);
    const fieldMsg = session.message!;
    expect(fieldMsg.fieldRequired).toBe(true);
    expect(session.chooseOption(fieldMsg.options[0]!)).toBe(false);
    while (session.pos.x > fieldMsg.fieldTile!.x) session.move("left");
    while (session.pos.y > fieldMsg.fieldTile!.y) session.move("up");
    expect(session.visitedField).toBe(true);
    expect(session.chooseOption(fieldMsg.options[0]!)).toBe(true);
    while (!session.over) {
      const msg = session.message!;
      if (msg.fieldRequired && msg.fieldTile) {
        while (session.pos.x !== msg.fieldTile.x) session.move(session.pos.x < msg.fieldTile.x ? "right" : "left");
        while (session.pos.y !== msg.fieldTile.y) session.move(session.pos.y < msg.fieldTile.y ? "down" : "up");
      }
      expect(session.chooseOption(msg.options[0]!)).toBe(true);
    }
    expect(session.score).toBeGreaterThan(0);
    expect(session.bestScore).toBe(session.score);
    const cashAfterWeek = session.meters.cash;
    session.nextWeek();
    expect(session.week).toBe(2);
    expect(session.over).toBe(false);
    expect(session.messageIndex).toBe(0);
    expect(session.meters.cash).toBe(cashAfterWeek);
  });
});
