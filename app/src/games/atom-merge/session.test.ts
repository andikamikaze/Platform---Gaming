import { describe, expect, it } from "vitest";
import { AtomMergeSession } from "./session";

function resolveDrop(session: AtomMergeSession, x: number): void {
  expect(session.dropAt(x)).toBe(true);
  for (let step = 0; step < 900 && session.resolving; step += 1) session.tick(1 / 60);
  expect(session.resolving).toBe(false);
}

describe("atom-merge session", () => {
  it("merges two dropped H atoms into He and scores the merge", () => {
    const session = new AtomMergeSession();
    session.start(1);
    resolveDrop(session, 260);
    resolveDrop(session, 260);
    expect(session.atoms.some((atom) => atom.el === 1)).toBe(true);
    expect(session.score).toBeGreaterThan(0);
    expect(session.bestEl).toBeGreaterThanOrEqual(1);
    expect(session.phase).toBe("won");
  });

  it("cycles the drop queue and honours the element override cheat", () => {
    const session = new AtomMergeSession();
    session.start(2);
    expect(session.currentEl).toBe(0);
    session.setOverride(4);
    expect(session.currentEl).toBe(4);
    expect(session.cheated).toBe(true);
    resolveDrop(session, 260);
    expect(session.override).toBeNull();
    expect(session.currentEl).toBe(0);
  });

  it("clears the arena and wins on demand through cheats", () => {
    const session = new AtomMergeSession();
    session.start(5);
    resolveDrop(session, 260);
    session.clearArena();
    expect(session.atoms).toHaveLength(0);
    session.winNow();
    expect(session.phase).toBe("won");
    expect(session.cheated).toBe(true);
  });

  it("does not accept drops while a resolution is in flight", () => {
    const session = new AtomMergeSession();
    session.start(1);
    expect(session.dropAt(260)).toBe(true);
    expect(session.dropAt(260)).toBe(false);
    for (let step = 0; step < 900 && session.resolving; step += 1) session.tick(1 / 60);
    expect(session.dropAt(260)).toBe(true);
  });

  it("moves from the last handcrafted level into the endless generator", () => {
    const session = new AtomMergeSession();
    session.start(100);
    expect(session.endless).toBe(false);
    session.next();
    expect(session.levelIndex).toBe(101);
    expect(session.endless).toBe(true);
  });
});
