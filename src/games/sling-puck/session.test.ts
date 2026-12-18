// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PUCK_RADIUS, SPEED_CAP, gapTargets, lineClear } from "./logic";
import { SlingPuckSession } from "./session";

const KEY = "gamespace.v2.sling-puck";

function seeded(): () => number {
  let state = 7;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Fires any own puck that has a clear lane when the table is settled. */
function perfectShot(session: SlingPuckSession): boolean {
  if (session.phase !== "playing") return false;
  if (!session.pucks.every((puck) => puck.vx === 0 && puck.vy === 0)) return false;
  const targets = gapTargets(session.gap);
  for (const index of session.grabbable(0)) {
    const puck = session.pucks[index];
    if (!puck) continue;
    for (const target of targets) {
      if (!lineClear(puck.x, puck.y, target.x, target.y, session.bumpers, PUCK_RADIUS + 2)) continue;
      const distance = Math.hypot(target.x - puck.x, target.y - puck.y) || 1;
      return session.sling(
        index,
        ((target.x - puck.x) / distance) * SPEED_CAP,
        ((target.y - puck.y) / distance) * SPEED_CAP,
      );
    }
  }
  return false;
}

describe("sling-puck session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not emit HUD or round events from the constructor", () => {
    const onHud = vi.fn();
    const onRoundEnd = vi.fn();
    new SlingPuckSession({ onHud, onRoundEnd }, seeded());
    expect(onHud).not.toHaveBeenCalled();
    expect(onRoundEnd).not.toHaveBeenCalled();
  });

  it("slings only after the opening lock and only from the local half", () => {
    const session = new SlingPuckSession({}, seeded());
    session.cheats.freeze = true;
    session.advance(2, true);
    expect(session.sling(0, 0, -300)).toBe(true);
    expect(session.shots[0]).toBe(1);
    expect(session.sling(5, 0, -300)).toBe(false);
    expect(session.sling(0, 0, -10)).toBe(false);
  });

  it("clears the local side with the cheat and unlocks the next level", () => {
    const onRoundEnd = vi.fn();
    const session = new SlingPuckSession({ onRoundEnd }, seeded());
    const unlocked = session.unlocked;
    expect(session.cheatClear()).toBe(true);
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(0);
    expect(onRoundEnd).toHaveBeenCalledTimes(1);
    expect(onRoundEnd.mock.calls[0]?.[0]).toMatchObject({ won: true, assisted: true, best: false });
    expect(session.unlocked).toBe(Math.max(unlocked, session.levelIndex + 1));
  });

  it("stops advancing once the round is over", () => {
    const session = new SlingPuckSession({}, seeded());
    session.cheatClear();
    const elapsed = session.elapsed;
    session.advance(1);
    expect(session.elapsed).toBe(elapsed);
  });

  it("can clear level 1 with clear-lane shots while the AI is frozen", () => {
    const session = new SlingPuckSession({}, seeded());
    session.cheats.freeze = true;
    const step = 1 / 60;
    for (let time = 0; time < 180 && session.phase === "playing"; time += step) {
      session.advance(step);
      perfectShot(session);
    }
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(0);
  });

  it("lets the AI clear its half when the player does nothing", () => {
    const session = new SlingPuckSession({}, seeded());
    const step = 1 / 60;
    for (let time = 0; time < 180 && session.phase === "playing"; time += step) {
      session.advance(step);
    }
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestTime: 12.5, wins: 4, losses: 3 }),
    );
    const session = new SlingPuckSession({}, seeded());
    expect(session.levelIndex).toBe(5);
    expect(session.unlocked).toBe(5);
    expect(session.bestTime).toBe(12.5);
    expect(session.score).toEqual({ wins: 4, losses: 3 });

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestTime).toBeNull();
    expect(session.score).toEqual({ wins: 0, losses: 0 });
    expect(session.phase).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestTime?: number | null;
      wins?: number;
      losses?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestTime).toBeNull();
    expect(stored.wins).toBe(0);
    expect(stored.losses).toBe(0);
  });
});
