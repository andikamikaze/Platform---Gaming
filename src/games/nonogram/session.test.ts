import { describe, expect, it } from "vitest";
import { MAX_MISTAKES, NonogramSession } from "./session";

function firstCell(session: NonogramSession, wanted: 0 | 1): { x: number; y: number } {
  for (let y = 0; y < session.height; y += 1) {
    for (let x = 0; x < session.width; x += 1) {
      if ((session.solution[y]?.[x] === 1 ? 1 : 0) === wanted) return { x, y };
    }
  }
  throw new Error("cell not found");
}

describe("nonogram session", () => {
  it("fills correct cells, clears marks and never wins on a wrong fill", () => {
    const session = new NonogramSession();
    const good = firstCell(session, 1);
    expect(session.fill(good.x, good.y)).toBe("filled");
    expect(session.markAt(good.x, good.y)).toBe(1);
    expect(session.fill(good.x, good.y)).toBe("cleared");
    expect(session.markAt(good.x, good.y)).toBe(0);

    const bad = firstCell(session, 0);
    expect(session.fill(bad.x, bad.y)).toBe("wrong");
    expect(session.markAt(bad.x, bad.y)).toBe(2);
    expect(session.mistakes).toBe(1);
    expect(session.phase).toBe("playing");
  });

  it("ends the run after five wrong fills", () => {
    let losses = 0;
    const losing = new NonogramSession({ onLose: () => (losses += 1) });
    const empties: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < losing.height; y += 1) {
      for (let x = 0; x < losing.width; x += 1) if (losing.solution[y]?.[x] === 0) empties.push({ x, y });
    }
    expect(empties.length).toBeGreaterThanOrEqual(MAX_MISTAKES);
    for (const cell of empties.slice(0, MAX_MISTAKES)) losing.fill(cell.x, cell.y);
    expect(losing.mistakes).toBe(MAX_MISTAKES);
    expect(losing.phase).toBe("lost");
    expect(losses).toBe(1);

    // A lost board ignores further input.
    const next = firstCell(losing, 1);
    expect(losing.fill(next.x, next.y)).toBe("ignored");
  });

  it("wins when every picture cell is filled", () => {
    let wins = 0;
    const session = new NonogramSession({ onWin: () => (wins += 1) });
    for (let y = 0; y < session.height; y += 1) {
      for (let x = 0; x < session.width; x += 1) {
        if (session.solution[y]?.[x] === 1) session.fill(x, y);
      }
    }
    expect(session.phase).toBe("won");
    expect(wins).toBe(1);
  });

  it("pauses the clock without losing elapsed time", () => {
    const clock = { now: 1000 };
    const session = new NonogramSession({}, () => clock.now);
    const cell = firstCell(session, 1);

    session.fill(cell.x, cell.y);
    clock.now = 6000;
    session.tick();
    expect(session.timeSec).toBe(5);

    session.pause(true);
    clock.now = 20000;
    session.tick();
    expect(session.timeSec).toBe(5);

    session.pause(false);
    clock.now = 21000;
    session.tick();
    expect(session.timeSec).toBe(6);
  });

  it("reveals cells, completes rows and solves the picture as cheats", () => {
    const session = new NonogramSession();
    const revealed = session.revealCell();
    expect(revealed).not.toBeNull();
    if (revealed) expect(session.markAt(revealed.x, revealed.y)).toBe(1);
    expect(session.cheated).toBe(true);

    const fresh = new NonogramSession();
    const row = fresh.completeRow();
    expect(row).not.toBeNull();
    if (row !== null) {
      for (let x = 0; x < fresh.width; x += 1) {
        expect(fresh.markAt(x, row)).toBe(fresh.solution[row]?.[x] === 1 ? 1 : 2);
      }
    }

    const solved = new NonogramSession();
    solved.solvePicture();
    expect(solved.phase).toBe("won");
  });

  it("marks X in X mode instead of filling", () => {
    const session = new NonogramSession();
    const cell = firstCell(session, 1);
    expect(session.toggleXMode()).toBe(true);
    expect(session.act(cell.x, cell.y)).toBe("marked");
    expect(session.markAt(cell.x, cell.y)).toBe(2);
    expect(session.filledCount).toBe(0);
  });

  it("resets the clock and mistakes with cheats", () => {
    const clock = { now: 1000 };
    const session = new NonogramSession({}, () => clock.now);
    const bad = firstCell(session, 0);
    session.fill(bad.x, bad.y);
    clock.now = 11000;
    session.tick();
    expect(session.timeSec).toBe(10);

    session.clearMistakes();
    expect(session.mistakes).toBe(0);
    session.resetTime();
    expect(session.timeSec).toBe(0);
    expect(session.cheated).toBe(true);
  });
});
