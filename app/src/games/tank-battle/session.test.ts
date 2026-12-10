// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rng } from "./logic";
import { MAX_LEVEL, TankSession } from "./session";

const KEY = "gamespace.v2.tank-battle";

describe("tank-battle session", () => {
  beforeEach(() => localStorage.clear());

  it("never emits from the constructor", () => {
    const onHud = vi.fn();
    const onEnd = vi.fn();
    new TankSession({ onHud, onEnd }, { random: rng(3) });
    expect(onHud).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("persists level progress and best score after a win", () => {
    const onEnd = vi.fn();
    const session = new TankSession({ onEnd }, { random: rng(5) });
    const state = session.state;
    state.phase = "over";
    state.winner = 0;
    state.score = [420, 100];
    session.apply({ type: "end" }, 0);

    expect(onEnd).toHaveBeenCalledTimes(1);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      level: number;
      bestScore: number;
      wins: number;
    };
    expect(stored.level).toBe(2);
    expect(stored.bestScore).toBe(420);
    expect(stored.wins).toBe(1);

    const restored = new TankSession({}, { random: rng(6) });
    expect(restored.levelIndex).toBe(2);
    expect(restored.bestScore).toBe(420);
  });

  it("navigates levels within the campaign range", () => {
    const session = new TankSession({}, { random: rng(9) });
    expect(session.goTo(150)).toBe(true);
    expect(session.levelIndex).toBe(150);
    expect(session.endless).toBe(true);
    expect(session.goTo(0)).toBe(false);
    expect(session.goTo(MAX_LEVEL + 1)).toBe(false);
    session.previous();
    expect(session.levelIndex).toBe(149);
    session.restart();
    expect(session.levelIndex).toBe(149);
  });

  it("toggles cheats and hints without touching the reducer state", () => {
    const session = new TankSession({}, { random: rng(11) });
    expect(session.toggleCheat("god")).toBe(true);
    expect(session.cheats.god).toBe(true);
    expect(session.toggleHint()).toBe(true);
    expect(session.hintOn).toBe(true);
    expect(session.hintText().length).toBeGreaterThan(0);
  });
});
