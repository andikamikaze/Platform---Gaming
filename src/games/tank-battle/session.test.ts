// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IDLE_INPUT, TANK_TYPES, rng } from "./logic";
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
    state.time = 12.5;
    session.tick(16, IDLE_INPUT);

    const bonus = state.lives * 500 + state.base.hp * 1000;
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd.mock.calls[0]?.[0]).toMatchObject({ won: true, bonus });
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      level: number;
      bestScore: number;
      wins: number;
    };
    expect(stored.level).toBe(2);
    expect(stored.bestScore).toBe(420 + bonus);
    expect(stored.wins).toBe(1);

    const restored = new TankSession({}, { random: rng(6) });
    expect(restored.levelIndex).toBe(2);
    expect(restored.bestScore).toBe(420 + bonus);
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

  it("starts the player in the tank chosen in the menu", () => {
    const session = new TankSession({}, { random: rng(12), startTier: 4 });
    expect(session.state.tanks[0]?.kind).toBe(4);
    expect(session.state.tanks[0]?.maxHp).toBe(TANK_TYPES[4]?.hp);
    session.setStartTier(2);
    expect(session.state.tanks[0]?.kind).toBe(2);
    expect(session.state.tanks[0]?.maxHp).toBe(TANK_TYPES[2]?.hp);
    session.next();
    expect(session.state.tanks[0]?.kind).toBe(2);
  });

  it("toggles cheats and hints without touching the reducer state", () => {
    const session = new TankSession({}, { random: rng(11) });
    expect(session.toggleCheat("god")).toBe(true);
    expect(session.cheats.god).toBe(true);
    expect(session.toggleHint()).toBe(true);
    expect(session.hintOn).toBe(true);
    expect(session.hintText().length).toBeGreaterThan(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, level: 20, bestLevel: 20, bestScore: 900, wins: 5, losses: 1 }),
    );
    const session = new TankSession({}, { random: rng(7) });
    expect(session.levelIndex).toBe(20);
    expect(session.bestScore).toBe(900);
    expect(session.wins).toBe(5);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      bestScore?: number;
      wins?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.wins).toBe(0);
  });
});
