// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POCKETS } from "./logic";
import { PoolSession } from "./session";

function seeded(seed = 7): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Runs the fixed-step sim until the shot resolves. */
function runShot(session: PoolSession, seconds = 25): void {
  const step = 1 / 60;
  for (let time = 0; time < seconds && session.state.phase === "shooting"; time += step) {
    session.advance(step);
  }
}

beforeEach(() => {
  localStorage.clear();
});

describe("pool session", () => {
  it("does not emit HUD or end events from the constructor", () => {
    const onHud = vi.fn();
    const onEnd = vi.fn();
    new PoolSession({ onHud, onEnd }, seeded());
    expect(onHud).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("loads a campaign level with its legacy limits", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 1);
    expect(session.state.balls[0]?.n).toBe(0);
    expect(session.state.balls).toHaveLength(4);
    expect(session.state.shotLimit).toBe(13);
    expect(session.state.foulLimit).toBe(4);
    expect(session.state.mode).toBe("solo");
    expect(session.canAim).toBe(true);
  });

  it("takes a shot, counts it, simulates and returns to aim", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 1);
    const cue = session.state.balls.find((ball) => ball.n === 0);
    const target = session.state.balls.find((ball) => ball.n === 1);
    if (!cue || !target) throw new Error("missing balls");
    const angle = Math.atan2(target.y - cue.y, target.x - cue.x);
    expect(session.shoot(Math.cos(angle), Math.sin(angle), 0.6, 0)).toBe(true);
    expect(session.state.shots[0]).toBe(1);
    expect(session.state.phase).toBe("shooting");
    runShot(session);
    expect(session.state.phase === "aim" || session.state.phase === "over").toBe(true);
  });

  it("rejects a second shot while the first is moving", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 1);
    expect(session.shoot(1, 0, 0.5, 0)).toBe(true);
    expect(session.shoot(0, 1, 0.5, 0)).toBe(false);
  });

  it("counts a scratch as a foul and respawns the cue ball", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 1);
    const cue = session.state.balls.find((ball) => ball.n === 0);
    const pocket = POCKETS[0];
    if (!cue || !pocket) throw new Error("missing cue or pocket");
    const angle = Math.atan2(pocket.y - cue.y, pocket.x - cue.x);
    expect(session.shoot(Math.cos(angle), Math.sin(angle), 0.5, 0)).toBe(true);
    runShot(session);
    expect(session.state.fouls[0]).toBe(1);
    expect(session.state.balls.some((ball) => ball.n === 0)).toBe(true);
  });

  it("loses the rack when the shot limit runs out", () => {
    const onEnd = vi.fn();
    const session = new PoolSession({ onEnd }, seeded());
    session.start("solo", 1);
    session.state.shotLimit = 1;
    expect(session.shoot(-1, 0, 0.1, 0)).toBe(true);
    runShot(session);
    expect(session.state.winner).toBe(-1);
    expect(session.state.phase).toBe("over");
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("pots a ball with the cheat and never saves a best level", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 1);
    const before = session.state.balls.filter((ball) => ball.n >= 1 && ball.n <= 7).length;
    expect(session.cheatPot()).toBe(true);
    expect(session.state.balls.filter((ball) => ball.n >= 1 && ball.n <= 7)).toHaveLength(before - 1);
    expect(session.bestLevel).toBe(0);
  });

  it("wins via cheat, unlocks the next level but keeps the best at 0", () => {
    const onEnd = vi.fn();
    const session = new PoolSession({ onEnd }, seeded());
    session.start("solo", 1);
    expect(session.cheatWin()).toBe(true);
    expect(session.state.winner).toBe(0);
    expect(session.state.phase).toBe("over");
    expect(session.unlocked).toBe(2);
    expect(session.bestLevel).toBe(0);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd.mock.calls[0]?.[0]).toMatchObject({ won: true, best: false, assisted: true });
  });

  it("clears the group and then the 8-ball with repeated pot cheats", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 1);
    // Level 1 has two solids, then the 8-ball.
    expect(session.cheatPot()).toBe(true);
    expect(session.cheatPot()).toBe(true);
    expect(session.cheatPot()).toBe(true);
    expect(session.state.winner).toBe(0);
    expect(session.state.balls.some((ball) => ball.n === 8)).toBe(false);
  });

  it("lets the bot take its turn when it moves first", () => {
    const session = new PoolSession({}, () => 0.9);
    session.start("bot", 1);
    expect(session.state.turn).toBe(1);
    expect(session.needsAi).toBe(true);
    expect(session.botShoot()).toBe(true);
    expect(session.state.shots[1]).toBe(1);
    runShot(session);
  });

  it("does not let the bot shoot out of turn", () => {
    const session = new PoolSession({}, () => 0.1);
    session.start("bot", 1);
    expect(session.state.turn).toBe(0);
    expect(session.needsAi).toBe(false);
    expect(session.botShoot()).toBe(false);
  });

  it("resets fouls with the cheat", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 1);
    session.state.fouls[0] = 2;
    session.resetFouls();
    expect(session.state.fouls[0]).toBe(0);
  });

  it("reloads progress from gamespace.v2 and ignores legacy keys", () => {
    localStorage.setItem(
      "gamespace.v2.pool",
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 4, seenHelp: true }),
    );
    localStorage.setItem("poolCampaignBest_v1", "99");
    localStorage.setItem("poolBestLevel", "99");
    const session = new PoolSession({}, seeded());
    expect(session.levelIndex).toBe(5);
    expect(session.bestLevel).toBe(4);
  });

  it("ignores stale progress with another schema", () => {
    localStorage.setItem("gamespace.v2.pool", JSON.stringify({ schema: 0, unlocked: 9, bestLevel: 9 }));
    const session = new PoolSession({}, seeded());
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
  });

  it("starts endless levels from the deterministic generator", () => {
    const session = new PoolSession({}, seeded());
    session.start("solo", 101);
    expect(session.endless).toBe(true);
    expect(session.state.generator).toBe(true);
    expect(session.state.balls.length).toBe(16);
    expect(session.state.levelName).toBe("L101 endless");
  });

  it("stays numerically stable on every campaign level", () => {
    const session = new PoolSession({}, seeded(11));
    for (let level = 1; level <= 110; level += 1) {
      session.start("solo", level);
      const cue = session.state.balls.find((ball) => ball.n === 0);
      const target =
        session.state.balls.find((ball) => ball.n !== 0 && ball.n !== 8) ??
        session.state.balls.find((ball) => ball.n !== 0);
      if (!cue || !target) continue;
      const angle = Math.atan2(target.y - cue.y, target.x - cue.x);
      expect(session.shoot(Math.cos(angle), Math.sin(angle), 0.8, 0), `level ${level}`).toBe(true);
      runShot(session);
      expect(
        session.state.phase === "aim" || session.state.phase === "over",
        `level ${level} phase`,
      ).toBe(true);
      for (const ball of session.state.balls) {
        expect(Number.isFinite(ball.x) && Number.isFinite(ball.y), `level ${level} ball ${ball.n}`).toBe(
          true,
        );
      }
    }
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.pool",
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 4, seenHelp: true }),
    );
    const session = new PoolSession({}, seeded());
    expect(session.levelIndex).toBe(5);
    expect(session.bestLevel).toBe(4);

    session.toggleCheat("guide");
    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.cheats.guide).toBe(false);
    expect(session.state.winner).toBeNull();

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.pool") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      seenHelp?: boolean;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.seenHelp).toBe(false);
  });
});
